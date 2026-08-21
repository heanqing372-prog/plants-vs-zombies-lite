# Plants vs. Zombies Lite 🌻🧟

A simplified, single-level **Plants vs. Zombies** clone built with **pure HTML5 Canvas + vanilla JavaScript** — no frameworks, no build step. All 12 game sprites are **procedurally generated** by a PowerShell script (see `gen_sprites.ps1`), so the repo ships zero copyrighted assets.

![gameplay preview](preview.png)

## ✨ Features

- **One complete level**: 3 waves / 18 zombies, normal + cone (路障) zombies
- **4 plants**: Sunflower (produces sun), Peashooter, Snow Pea (slows zombies), Wall-nut (tank)
- **Sun economy**: collect falling sun + sunflower production, plant costs & card cooldowns
- **Polish**: HP bars, particles, planting ghost, win/lose/pause overlays
- **WebAudio sound effects** — synthesized in-browser, zero audio assets
- **Keyboard shortcuts**: `1-4` select card, `Esc` cancel, `P` pause, `M` mute
- **Headless smoke test** (`test_smoke.cjs`): runs the full game logic in Node with DOM stubs, verifies win path (18/18 kills), lose path, sun lifetime, and rendering across all states

## 🎮 How to Run

No server needed — just open `index.html` in any modern browser:

```bash
# option 1: double-click index.html
# option 2: serve locally
python -m http.server 8000   # then open http://localhost:8000
```

## 🕹️ Controls

| Action | Input |
|---|---|
| Select plant card | Click card, or keys `1`–`4` |
| Plant | Click a lawn cell (needs enough sun) |
| Cancel selection | `Esc` / right-click |
| Collect sun | Click it |
| Pause / Mute | `P` / `M` |

## 📁 Project Structure

```
pvz-demo/
├── index.html          # page + overlays
├── style.css           # UI styles
├── game.js             # all game logic (~600 lines, vanilla JS)
├── assets/             # 12 procedurally generated PNG sprites
├── gen_sprites.ps1     # sprite generator (System.Drawing, MIT-friendly)
├── make_preview.ps1    # regenerates the README preview image
└── test_smoke.cjs      # headless smoke test (Node, DOM stubs)
```

## 🧪 Testing

```bash
node test_smoke.cjs
```

Runs: full-defense win path, zombie-breaches-house lose path, sun spawn/lifetime, and `draw()` across all 5 game states.

## 🧠 Design Notes

- Game balance verified by automated simulation: a sparse defense loses (undefended lanes get overrun), a full defense wins 18/18 — difficulty is tunable via constants at the top of `game.js`.
- Sprites are drawn with `System.Drawing` (rounded cartoon style, transparent PNG) and can be regenerated or recolored by editing `gen_sprites.ps1`.

## 📜 License

MIT — see [LICENSE](LICENSE).

---

**中文简介**：一个用原生 HTML5 Canvas + JavaScript 实现的植物大战僵尸精简版（单关卡、三波）。所有素材由脚本程序化生成（无版权素材），包含向日葵/豌豆射手/寒冰射手/坚果墙四种植物与普通/路障两种僵尸，支持阳光经济、冷却、血条、粒子特效与 WebAudio 音效，附带 Node 无头冒烟测试（验证通关与失败路径）。
