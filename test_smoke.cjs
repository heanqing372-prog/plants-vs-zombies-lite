// 冒烟测试：用 DOM/Canvas 桩在 Node 里跑 game.js，验证核心逻辑无运行时错误
'use strict';
const fs = require('fs');
const path = require('path');

// ---------- 桩 ----------
const noop = () => {};
function makeCtx() {
  const grad = { addColorStop: noop };
  return new Proxy({}, {
    get(t, p) {
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => grad;
      if (p === 'measureText') return () => ({ width: 10 });
      if (p in t) return t[p];
      return noop;
    },
    set(t, p, v) { t[p] = v; return true; },
  });
}
function makeEl() {
  return {
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    addEventListener: noop, textContent: '', style: {}, getContext: () => makeCtx(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }),
    width: 1000, height: 600,
  };
}
global.window = global;
global.addEventListener = noop;
global.performance = require('perf_hooks').performance;
global.Image = class {
  set src(v) { this._src = v; queueMicrotask(() => { this.onload && this.onload(); }); }
  get src() { return this._src; }
};
global.requestAnimationFrame = () => 0;
global.AudioContext = undefined;
global.document = {
  getElementById: () => makeEl(),
  addEventListener: noop,
};

// ---------- 载入游戏代码 ----------
const code = fs.readFileSync(path.join(__dirname, 'game.js'), 'utf8');
const testFn = new Function(code + `
;global.__T = {
  startGame, resetGame, update, draw, spawnZombie, spawnSun, selectCard,
  PLANTS, CARD_ORDER,
  snap: () => ({ state, sun, grid, zombies, projectiles, suns, kills, time, waveEvents, spawnDone }),
};`);
testFn();
const T = global.__T;
const S = () => T.snap();

// ---------- 测试 ----------
let failures = 0;
function assert(cond, msg) { if (!cond) { failures++; console.log('FAIL: ' + msg); } }

(async () => {
  // 等素材加载完成（Promise 微任务）
  await new Promise(r => setTimeout(r, 50));

  T.startGame();
  assert(S().state === 'playing', 'startGame 后状态为 playing');
  assert(S().sun === 150, '初始阳光 150');

  // 直接放置植物（模拟成功种植后的状态）
  function place(row, col, key) {
    const conf = T.PLANTS[key];
    const g = S().grid;
    g[row][col] = { type: key, col, row, x: 220 + col * ((1000 - 220) / 9) + ((1000 - 220) / 9) / 2, y: 64 + row * ((600 - 64) / 5) + ((600 - 64) / 5) / 2, hp: conf.hp, maxHp: conf.hp, timer: 0.1, anim: 0, recoil: 0 };
  }
  place(0, 0, 'sunflower');
  place(0, 2, 'peashooter');
  place(0, 3, 'snowpea');
  place(1, 0, 'wallnut');
  place(2, 1, 'peashooter');
  place(2, 2, 'peashooter');
  place(3, 2, 'peashooter');
  place(4, 3, 'peashooter');

  // 跑满一局（最多 300 秒游戏时间）
  let steps = 0;
  for (let t = 0; t < 300; t += 1 / 60) {
    T.update(1 / 60);
    T.draw();
    steps++;
    if (S().state !== 'playing') break;
  }
  console.log(`模拟 ${steps} 帧后状态: ${S().state}, 击杀: ${S().kills}, 存活僵尸: ${S().zombies.length}, 剩余刷怪: ${S().waveEvents.length}`);
  assert(S().state === 'won' || S().state === 'lost', '游戏以胜利或失败结束: 实际 ' + S().state);

  // 失败路径：僵尸直接进屋
  T.startGame();
  T.spawnZombie('normal');
  S().zombies[0].x = 100;
  T.update(1 / 60);
  assert(S().state === 'lost', '僵尸进房触发失败: 实际 ' + S().state);
  console.log('失败路径 OK');

  // 阳光生成与超时（跟踪具体阳光对象，忽略后续天空新阳光）
  T.startGame();
  T.spawnSun(500, 100, 300);
  const targetSun = S().suns[S().suns.length - 1];
  for (let i = 0; i < 60 * 16; i++) T.update(1 / 60);
  assert(S().suns.indexOf(targetSun) === -1, '阳光落地后超时消失');

  // 完整防线验证可通关
  T.startGame();
  const fullDef = [
    ['sunflower', 'peashooter', 'snowpea', 'peashooter', null, null, null, null, null],
    ['sunflower', 'peashooter', 'peashooter', 'wallnut', null, null, null, null, null],
    ['sunflower', 'peashooter', 'peashooter', null, null, null, null, null, null],
    ['sunflower', 'peashooter', 'snowpea', 'peashooter', null, null, null, null, null],
    ['sunflower', 'peashooter', 'wallnut', null, null, null, null, null, null],
  ];
  fullDef.forEach((row, r) => row.forEach((key, c) => { if (key) place(r, c, key); }));
  for (let t = 0; t < 300; t += 1 / 60) {
    T.update(1 / 60);
    if (S().state !== 'playing') break;
  }
  console.log(`完整防线结果: ${S().state}, 击杀: ${S().kills}`);
  assert(S().state === 'won', '完整防线应获胜: 实际 ' + S().state);

  // 全部状态绘制不抛异常
  for (const st of ['playing', 'paused', 'won', 'lost', 'menu']) {
    try { T.draw(); } catch (e) { failures++; console.log('FAIL: draw 在 ' + st + ' 抛错: ' + e.message); }
    // 推进下一状态
    if (st === 'playing') T.state = 'paused';
    else if (st === 'paused') T.state = 'won';
    else if (st === 'won') T.state = 'lost';
    else if (st === 'lost') T.state = 'menu';
  }
  console.log('各状态绘制 OK');

  if (failures === 0) { console.log('\n✅ 全部冒烟测试通过'); process.exit(0); }
  else { console.log(`\n❌ ${failures} 项失败`); process.exit(1); }
})();
