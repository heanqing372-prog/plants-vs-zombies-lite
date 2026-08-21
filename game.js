/* ============================================================
   植物大战僵尸 · 精简版（试水一关）
   纯 Canvas + JS，素材为 assets/ 下程序化生成的 PNG
   ============================================================ */
'use strict';

// ---------- 基础常量 ----------
const W = 1000, H = 600;
const TOPBAR = 64;
const LAWN_X = 220, LAWN_W = W - LAWN_X;       // 220 ~ 1000
const ROWS = 5, COLS = 9;
const COLW = LAWN_W / COLS, ROWH = (H - TOPBAR) / ROWS;
const LOSE_X = 175;                            // 僵尸进入房屋判定线

// ---------- 植物配置 ----------
const PLANTS = {
  sunflower: { key: 'sunflower', name: '向日葵', cost: 50,  cd: 5,  hp: 300, imgs: ['sunflower_0', 'sunflower_1'], produce: 12 },
  peashooter:{ key: 'peashooter', name: '豌豆射手', cost: 100, cd: 5,  hp: 300, imgs: ['peashooter_0', 'peashooter_1'], rate: 1.4 },
  snowpea:   { key: 'snowpea', name: '寒冰射手', cost: 175, cd: 7.5, hp: 300, imgs: ['snowpea_0', 'snowpea_1'], rate: 1.4 },
  wallnut:   { key: 'wallnut', name: '坚果墙', cost: 50,  cd: 20, hp: 2400, imgs: ['wallnut', 'wallnut'] },
};
const CARD_ORDER = ['sunflower', 'peashooter', 'snowpea', 'wallnut'];

const ZOMBIE_TYPES = {
  normal: { hp: 200, speed: 14, imgs: ['zombie_0', 'zombie_1'], cone: false },
  cone:   { hp: 400, speed: 11, imgs: ['zombie_cone_0', 'zombie_cone_1'], cone: true },
};

// ---------- 渲染引用 ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const startScreen = $('startScreen'), endScreen = $('endScreen'), pauseScreen = $('pauseScreen');

// ---------- 素材加载 ----------
const SPRITE_NAMES = ['sunflower_0','sunflower_1','peashooter_0','peashooter_1',
  'snowpea_0','snowpea_1','wallnut','zombie_0','zombie_1','zombie_cone_0','zombie_cone_1','sun'];
const sprites = {};
let assetsReady = false;

function loadAssets() {
  return Promise.all(SPRITE_NAMES.map(name => new Promise(res => {
    const img = new Image();
    img.onload = () => { sprites[name] = img; res(); };
    img.onerror = () => { sprites[name] = null; console.warn('素材加载失败: ' + name); res(); };
    img.src = 'assets/' + name + '.png';
  })));
}

// ---------- 音频（WebAudio 合成小音效） ----------
let AC = null, muted = false;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function beep(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'square';
  const t0 = ac.currentTime;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 30), t0 + dur);
  g.gain.setValueAtTime(vol || 0.1, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(ac.destination);
  o.start(t0); o.stop(t0 + dur);
}
const sfx = {
  shoot: () => beep(700, 0.07, 'square', 0.045, 350),
  plant: () => { beep(160, 0.1, 'triangle', 0.12); setTimeout(() => beep(220, 0.08, 'triangle', 0.1), 60); },
  sun:   () => { beep(1046, 0.09, 'sine', 0.1); setTimeout(() => beep(1568, 0.14, 'sine', 0.08), 70); },
  hit:   () => beep(140, 0.05, 'sawtooth', 0.05),
  die:   () => beep(280, 0.25, 'sawtooth', 0.06, 70),
  eat:   () => beep(90, 0.12, 'square', 0.06, 60),
  win:   () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'triangle', 0.1), i * 150)),
  lose:  () => [392, 311, 233, 155].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'sawtooth', 0.08), i * 200)),
};

// ---------- 游戏状态 ----------
let state = 'menu';            // menu | playing | paused | won | lost
let sun = 150;
let time = 0;                  // 关卡内时间
let selected = -1;             // 选中的卡牌下标
let cd = {};                   // 每张卡的冷却剩余
let grid = [];                 // grid[row][col] = plant 或 null
let suns = [];                 // 可收集阳光
let projectiles = [];
let zombies = [];
let particles = [];
let waveEvents = [];
let spawnDone = false;
let skySunTimer = 5;
let mouse = { x: -999, y: -999 };
let lastTs = 0, pausedAt = 0;
let kills = 0, plantedCount = 0;

const WAVE_MARK = [45, 88, 9999];
function waveOf(t) { return t < WAVE_MARK[0] ? 1 : t < WAVE_MARK[1] ? 2 : 3; }
const TOTAL_WAVES = 3;

function buildWaves() {
  const ev = [];
  let t = 4;
  for (let i = 0; i < 4; i++) { ev.push({ t, type: 'normal' }); t += 8 + Math.random() * 3.5; }
  t = 46;
  for (let i = 0; i < 6; i++) { ev.push({ t, type: Math.random() < 0.35 ? 'cone' : 'normal' }); t += 5 + Math.random() * 2.5; }
  t = 90;
  for (let i = 0; i < 8; i++) { ev.push({ t, type: Math.random() < 0.5 ? 'cone' : 'normal' }); t += 3.2 + Math.random() * 1.8; }
  return ev.sort((a, b) => a.t - b.t);
}

function resetGame() {
  sun = 150; time = 0; selected = -1;
  cd = {}; CARD_ORDER.forEach(k => cd[k] = 0);
  grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  suns = []; projectiles = []; zombies = []; particles = [];
  waveEvents = buildWaves(); spawnDone = false;
  skySunTimer = 5; kills = 0; plantedCount = 0;
}

// ---------- 坐标工具 ----------
const cellX = c => LAWN_X + c * COLW + COLW / 2;
const cellY = r => TOPBAR + r * ROWH + ROWH / 2;
function cellAt(mx, my) {
  const c = Math.floor((mx - LAWN_X) / COLW);
  const r = Math.floor((my - TOPBAR) / ROWH);
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
  return { c, r };
}

// ---------- 实体生成 ----------
function spawnZombie(type) {
  const row = Math.floor(Math.random() * ROWS);
  const zt = ZOMBIE_TYPES[type];
  zombies.push({
    type, row,
    x: W + 60,
    y: cellY(row) + 42,
    hp: zt.hp, maxHp: zt.hp,
    speed: zt.speed, slowUntil: 0,
    eating: null, anim: Math.random() * 2, eatAnim: 0,
    cone: zt.cone,
  });
}
function spawnSun(x, y, targetY) {
  suns.push({ x, y, vy: 55, targetY, ttl: 9, fade: 0, value: 25, fromSky: targetY === undefined });
  if (targetY === undefined) {
    const s = suns[suns.length - 1];
    s.targetY = TOPBAR + 40 + Math.floor(Math.random() * ROWS) * ROWH + Math.random() * 40;
  }
}
function addParticles(x, y, color, n, spd) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = spd * (0.4 + Math.random() * 0.8);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0.5 + Math.random() * 0.3, max: 0.8, size: 2 + Math.random() * 3, color });
  }
}

// ---------- 更新逻辑 ----------
function update(dt) {
  time += dt;

  // 刷怪
  while (waveEvents.length && time >= waveEvents[0].t) {
    spawnZombie(waveEvents[0].type);
    waveEvents.shift();
  }
  if (!waveEvents.length) spawnDone = true;

  // 天上掉阳光
  skySunTimer -= dt;
  if (skySunTimer <= 0) {
    skySunTimer = 6 + Math.random() * 3;
    spawnSun(LAWN_X + 40 + Math.random() * (LAWN_W - 80), TOPBAR - 10);
  }

  // 阳光下落/存活
  for (const s of suns) {
    if (s.y < s.targetY) s.y += s.vy * dt;
    else s.ttl -= dt;
  }
  suns = suns.filter(s => s.ttl > -1);

  // 植物：生产/射击
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = grid[r][c]; if (!p) continue;
      const conf = PLANTS[p.type];
      p.timer -= dt;
      if (conf.produce) {
        if (p.timer <= 0) {
          p.timer = conf.produce;
          spawnSun(p.x + (Math.random() * 30 - 15), p.y - 60, p.y - 5);
        }
      } else if (conf.rate) {
        if (p.timer <= 0) {
          const hasTarget = zombies.some(z => z.row === r && z.x > p.x - 24);
          if (hasTarget) {
            p.timer = conf.rate;
            projectiles.push({
              x: p.x + 36, y: p.y - 30, row: r, speed: 320,
              dmg: 20, slow: p.type === 'snowpea', dead: false,
            });
            p.anim = 0; p.recoil = 0.22;
            sfx.shoot();
          } else {
            p.timer = 0.1;
          }
        }
      }
      if (p.anim !== undefined && conf.rate) { p.recoil = Math.max(0, (p.recoil || 0) - dt); }
      if (conf.produce && p.anim !== undefined) { p.anim = (p.anim + dt) % 2; }
    }
  }

  // 豌豆
  for (const pea of projectiles) {
    pea.x += pea.speed * dt;
    if (pea.x > W + 40) { pea.dead = true; continue; }
    for (const z of zombies) {
      if (z.row !== pea.row || z.hp <= 0) continue;
      if (Math.abs(pea.x - z.x) < 22 && Math.abs(pea.y - (z.y - 40)) < 34) {
        z.hp -= pea.dmg;
        z.slowUntil = time + 4;
        addParticles(pea.x, pea.y, pea.slow ? '#bfefff' : '#7bc850', 4, 70);
        pea.dead = true;
        sfx.hit();
        break;
      }
    }
  }
  projectiles = projectiles.filter(p => !p.dead);

  // 僵尸
  for (const z of zombies) {
    if (z.hp <= 0) continue;
    z.anim += dt * (z.eating ? 2 : 5);
    // 吃植物
    if (z.eating) {
      z.eating.hp -= 90 * dt;
      z.eatAnim += dt;
      if (z.eatAnim > 0.45) { z.eatAnim = 0; sfx.eat(); }
      if (z.eating.hp <= 0) {
        const p = z.eating;
        grid[p.row][p.col] = null;
        addParticles(p.x, p.y - 20, '#7bc850', 10, 90);
        z.eating = null;
      }
      continue;
    }
    // 找植物吃
    for (let c = 0; c < COLS; c++) {
      const p = grid[z.row][c]; if (!p) continue;
      if (z.x - 24 <= p.x + 22) { z.eating = p; z.eatAnim = 0; break; }
    }
    if (z.eating) continue;
    // 移动
    const slow = z.slowUntil > time ? 0.45 : 1;
    z.x -= z.speed * slow * dt;
    if (z.x <= LOSE_X) { state = 'lost'; sfx.lose(); }
  }
  zombies = zombies.filter(z => {
    if (z.hp <= 0) { kills++; sfx.die(); addParticles(z.x, z.y - 60, '#9ab86a', 14, 110); return false; }
    return true;
  });

  // 胜利判定
  if (spawnDone && zombies.length === 0 && state === 'playing') {
    state = 'won'; sfx.win();
  }

  // 粒子
  for (const pt of particles) { pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 300 * dt; }
  particles = particles.filter(p => p.life > 0);

  // 卡牌冷却
  for (const k of CARD_ORDER) cd[k] = Math.max(0, cd[k] - dt);
}

// ---------- 输入 ----------
function onCanvasClick(e) {
  audio(); // 用户手势解锁音频
  const { mx, my } = toCanvas(e);
  if (state !== 'playing') return;

  // 点阳光
  for (let i = suns.length - 1; i >= 0; i--) {
    const s = suns[i];
    const dx = mx - s.x, dy = my - s.y;
    if (dx * dx + dy * dy < 28 * 28) {
      sun += s.value;
      addParticles(s.x, s.y, '#ffe14d', 8, 90);
      suns.splice(i, 1);
      sfx.sun();
      return;
    }
  }

  // 点卡牌
  if (my < TOPBAR + 8 && mx >= 110 && mx < 110 + CARD_ORDER.length * 92) {
    const idx = Math.floor((mx - 110) / 92);
    if (idx >= 0 && idx < CARD_ORDER.length) selectCard(idx);
    return;
  }

  // 种植物
  if (selected >= 0 && state === 'playing') {
    const cell = cellAt(mx, my);
    const key = CARD_ORDER[selected];
    const conf = PLANTS[key];
    if (cell && !grid[cell.r][cell.c] && sun >= conf.cost && cd[key] <= 0) {
      sun -= conf.cost;
      cd[key] = conf.cd;
      const p = {
        type: key, col: cell.c, row: cell.r,
        x: cellX(cell.c), y: cellY(cell.r),
        hp: conf.hp, maxHp: conf.hp,
        timer: conf.produce ? 8 : 1.2, anim: 0, recoil: 0,
      };
      grid[cell.r][cell.c] = p;
      plantedCount++;
      addParticles(p.x, p.y - 10, '#a8e063', 6, 60);
      sfx.plant();
    }
  }
}
function selectCard(idx) {
  selected = selected === idx ? -1 : idx;
}

function toCanvas(e) {
  const rect = canvas.getBoundingClientRect();
  return { mx: (e.clientX - rect.left) * (W / rect.width), my: (e.clientY - rect.top) * (H / rect.height) };
}

canvas.addEventListener('mousemove', e => { const { mx, my } = toCanvas(e); mouse.x = mx; mouse.y = my; });
canvas.addEventListener('click', onCanvasClick);
canvas.addEventListener('contextmenu', e => { e.preventDefault(); selected = -1; });

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k >= '1' && k <= '4') { const i = +k - 1; if (i < CARD_ORDER.length) selectCard(i); }
  else if (k === 'escape') selected = -1;
  else if (k === 'p') togglePause();
  else if (k === 'm') toggleMute();
  else if (k === 'r' && (state === 'won' || state === 'lost')) startGame();
});

function togglePause() {
  if (state === 'playing') { state = 'paused'; pauseScreen.classList.remove('hidden'); }
  else if (state === 'paused') { state = 'playing'; pauseScreen.classList.add('hidden'); }
}
function toggleMute() {
  muted = !muted;
  $('btnMute').textContent = muted ? '🔇' : '🔊';
}

// ---------- 绘制 ----------
function draw() {
  ctx.clearRect(0, 0, W, H);
  drawTopBar();

  drawLawn();
  drawHouse();
  drawSuns();
  drawPlants();
  drawProjectiles();
  drawZombies();
  drawParticles();
  if (selected >= 0 && state === 'playing') drawGhost();
}

function drawTopBar() {
  // 顶栏背景
  ctx.fillStyle = '#3d2a18';
  ctx.fillRect(0, 0, W, TOPBAR);

  // 阳光计数
  if (sprites.sun) ctx.drawImage(sprites.sun, 10, 8, 48, 48);
  ctx.fillStyle = '#ffe9b8';
  ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(Math.floor(sun), 66, TOPBAR / 2 + 1);

  // 卡牌
  CARD_ORDER.forEach((key, i) => {
    const x = 110 + i * 92;
    drawCard(x, key, i === selected);
  });

  // 波次信息
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd93b';
  ctx.font = 'bold 17px "Microsoft YaHei", sans-serif';
  const wv = state === 'playing' || state === 'paused' ? waveOf(time) : 1;
  ctx.fillText(`第 ${wv} / ${TOTAL_WAVES} 波`, W - 12, 20);
  ctx.fillStyle = '#e8dcb0';
  ctx.font = '13px "Microsoft YaHei", sans-serif';
  const remain = zombies.length + waveEvents.length;
  ctx.fillText(spawnDone && remain === 0 ? '全部消灭！' : `剩余僵尸 ${remain}`, W - 12, 42);
  // 波次进度
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.fillRect(W - 180, 50, 168, 6);
  ctx.fillStyle = '#ffd93b';
  ctx.fillRect(W - 180, 50, 168 * Math.min(1, time / 140), 6);
  ctx.textAlign = 'left';
}

function drawCard(x, key, isSel) {
  const conf = PLANTS[key];
  const w = 86, h = 58;
  const y = 3;
  ctx.fillStyle = isSel ? '#a57c45' : '#7a5b39';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = isSel ? '#e8b84a' : '#3a2a18';
  ctx.strokeStyle = isSel ? '#ffd93b' : '#3a2a18';
  ctx.lineWidth = isSel ? 3 : 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

  // 图标
  const img = sprites[conf.imgs[0]];
  if (img) ctx.drawImage(img, x + (w - 40) / 2, y + 3, 40, 44);

  // 名字
  ctx.fillStyle = '#f7ecd0';
  ctx.font = '12px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(conf.name, x + w / 2, y + h - 17);

  // 价格
  ctx.fillStyle = '#2c2c2c';
  ctx.beginPath(); ctx.arc(x + 10, y + h - 10, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd93b';
  ctx.beginPath(); ctx.arc(x + 10, y + h - 10, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
  ctx.fillText(conf.cost, x + 21, y + h - 6);

  // 冷却遮罩
  const c = cd[key], total = conf.cd;
  if (c > 0) {
    ctx.fillStyle = 'rgba(20,12,4,.6)';
    ctx.fillRect(x + 2, y + 2, w - 4, (h - 4) * Math.min(1, c / total));
    const sec = Math.ceil(c);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(sec, x + w / 2, y + h / 2 + 4);
  }
  // 阳光不足置灰
  if (sun < conf.cost) {
    ctx.fillStyle = 'rgba(30,20,8,.5)';
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(conf.cost, x + w / 2, y + h / 2 + 4);
  }
  ctx.textAlign = 'left';
}

function drawLawn() {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? '#8bc34a' : '#9ccc65';
      ctx.fillRect(LAWN_X + c * COLW, TOPBAR + r * ROWH, COLW + 1, ROWH + 1);
    }
  }
  // 右侧暗区（出生点）
  const grd = ctx.createLinearGradient(LAWN_W + LAWN_X - 60, 0, W, 0);
  grd.addColorStop(0, 'rgba(0,0,0,0)');
  grd.addColorStop(1, 'rgba(40,25,10,.5)');
  ctx.fillStyle = grd;
  ctx.fillRect(LAWN_X + LAWN_W - 60, TOPBAR, 60, H - TOPBAR);
}

function drawHouse() {
  // 墙体
  ctx.fillStyle = '#efe9d8';
  ctx.fillRect(0, TOPBAR, LAWN_X, H - TOPBAR);
  // 屋顶
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(-5, TOPBAR + 4);
  ctx.lineTo(LAWN_X / 2, TOPBAR - 30);
  ctx.lineTo(LAWN_X + 5, TOPBAR + 4);
  ctx.closePath(); ctx.fill();
  // 窗户
  ctx.fillStyle = '#7f8c8d';
  ctx.fillRect(40, TOPBAR + 60, 60, 56);
  ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 4;
  ctx.strokeRect(40, TOPBAR + 60, 60, 56);
  ctx.beginPath(); ctx.moveTo(70, TOPBAR + 60); ctx.lineTo(70, TOPBAR + 116); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(40, TOPBAR + 88); ctx.lineTo(100, TOPBAR + 88); ctx.stroke();
  // 门
  ctx.fillStyle = '#6d4c2f';
  ctx.fillRect(140, TOPBAR + 260, 72, 240);
  ctx.fillStyle = '#8b693f';
  ctx.fillRect(148, TOPBAR + 268, 56, 232);
  ctx.fillStyle = '#c8a24a';
  ctx.beginPath(); ctx.arc(192, TOPBAR + 390, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5d4037';
  ctx.font = '13px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🏠 房子', LAWN_X / 2, TOPBAR + 160);
  ctx.textAlign = 'left';
}

function drawSuns() {
  const t = performance.now() / 1000;
  for (const s of suns) {
    const pulse = 1 + Math.sin(t * 4 + s.x) * 0.05;
    const sz = 52 * pulse;
    if (sprites.sun) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.sin(t * 1.5 + s.y) * 0.15);
      ctx.globalAlpha = s.ttl < 1 ? s.ttl : 1;
      ctx.drawImage(sprites.sun, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
  }
}

function drawPlants() {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = grid[r][c]; if (!p) continue;
      const conf = PLANTS[p.type];
      let frame = 0;
      if (conf.produce) frame = Math.floor(p.anim) % 2;
      else if (conf.rate) frame = (p.recoil || 0) > 0 ? 1 : 0;
      const img = sprites[conf.imgs[frame]] || sprites[conf.imgs[0]];
      if (img) {
        const iw = 78, ih = 84;
        ctx.drawImage(img, p.x - iw / 2, p.y - ih + 14, iw, ih);
      } else {
        ctx.fillStyle = '#4caf50'; ctx.beginPath(); ctx.arc(p.x, p.y - 20, 26, 0, Math.PI * 2); ctx.fill();
      }
      // 受损状态（血条）
      if (p.hp < p.maxHp) {
        const w = 44, ratio = Math.max(0, p.hp / p.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,.5)';
        ctx.fillRect(p.x - w / 2, p.y - 96, w, 5);
        ctx.fillStyle = ratio > 0.5 ? '#5cb85c' : ratio > 0.25 ? '#f0ad4e' : '#d9534f';
        ctx.fillRect(p.x - w / 2, p.y - 96, w * ratio, 5);
      }
    }
  }
}

function drawProjectiles() {
  for (const pea of projectiles) {
    ctx.beginPath();
    ctx.fillStyle = pea.slow ? '#aee6f2' : '#66bb3a';
    ctx.arc(pea.x, pea.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pea.slow ? '#eafcff' : '#c9f2a0';
    ctx.beginPath(); ctx.arc(pea.x - 1.5, pea.y - 1.5, 2.2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawZombies() {
  for (const z of zombies) {
    const t = ZOMBIE_TYPES[z.type];
    const frame = Math.floor(z.anim) % 2;
    const img = sprites[t.imgs[frame]];
    // 冰冻效果：蓝调
    ctx.save();
    if (z.slowUntil > time) { ctx.globalAlpha = 0.9; ctx.filter = 'hue-rotate(160deg) saturate(0.7)'; }
    if (img) {
      const iw = 92, ih = 112;
      ctx.drawImage(img, z.x - iw / 2, z.y - ih, iw, ih);
    } else {
      ctx.fillStyle = '#8fa86b';
      ctx.fillRect(z.x - 25, z.y - 80, 50, 80);
      ctx.fillStyle = '#5c6b4a';
      ctx.beginPath(); ctx.arc(z.x, z.y - 90, 20, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // 血条
    if (z.hp < z.maxHp) {
      const w = 44, ratio = Math.max(0, z.hp / z.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(z.x - w / 2, z.y - 120, w, 5);
      ctx.fillStyle = '#d9534f';
      ctx.fillRect(z.x - w / 2, z.y - 120, w * ratio, 5);
    }
  }
}

function drawParticles() {
  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGhost() {
  const key = CARD_ORDER[selected];
  const conf = PLANTS[key];
  const cell = cellAt(mouse.x, mouse.y);
  if (!cell) return;
  const img = sprites[conf.imgs[0]];
  const px = cellX(cell.c), py = cellY(cell.r);
  const ok = !grid[cell.r][cell.c] && sun >= conf.cost && cd[key] <= 0;
  ctx.globalAlpha = 0.55;
  if (img) ctx.drawImage(img, px - 39, py - 70, 78, 84);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = ok ? 'rgba(140,220,90,.9)' : 'rgba(230,80,60,.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(LAWN_X + cell.c * COLW + 2, TOPBAR + cell.r * ROWH + 2, COLW - 4, ROWH - 4);
}

// ---------- 主循环 ----------
function loop(ts) {
  if (!lastTs) lastTs = ts;
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (state === 'playing') update(dt);
  draw();
  requestAnimationFrame(loop);
}

// ---------- 界面控制 ----------
function showScreen(el, show) { el.classList.toggle('hidden', !show); }

function startGame() {
  resetGame();
  state = 'playing';
  showScreen(startScreen, false);
  showScreen(endScreen, false);
  showScreen(pauseScreen, false);
  $('btnPause').textContent = '⏸ 暂停';
}

function toMenu() {
  state = 'menu';
  showScreen(startScreen, true);
  showScreen(endScreen, false);
  showScreen(pauseScreen, false);
}

$('btnStart').addEventListener('click', () => { audio(); startGame(); });
$('btnRestart').addEventListener('click', () => { audio(); startGame(); });
$('btnMenu').addEventListener('click', toMenu);
$('btnResume').addEventListener('click', togglePause);
$('btnPause').addEventListener('click', togglePause);
$('btnMute').addEventListener('click', toggleMute);

// ---------- 初始化 ----------
loadAssets().then(() => {
  assetsReady = true;
  resetGame();
  requestAnimationFrame(loop);
});

// 结束时显示结算界面
setInterval(() => {
  if (state === 'won' && endScreen.classList.contains('hidden')) {
    $('endTitle').textContent = '🎉 你赢了！';
    $('endDesc').textContent = `三波僵尸全部消灭！击杀 ${kills} 只 · 种植 ${plantedCount} 株`;
    showScreen(endScreen, true);
  } else if (state === 'lost' && endScreen.classList.contains('hidden')) {
    $('endTitle').textContent = '🧟 僵尸吃掉了你的脑子…';
    $('endDesc').textContent = `坚持了 ${Math.floor(time)} 秒 · 击杀 ${kills} 只僵尸`;
    showScreen(endScreen, true);
  }
}, 300);
