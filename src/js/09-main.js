// ============================================================ render & resize
const SCREENS = { title: drawTitle, name: drawNameEntry, over: drawOver };
const leaderboardLink = document.getElementById('leaderboard-link');
const view = { scale: 1, x: 0, y: 0, dpr: 1 };

function hotSpot() {
  if (!ptr.hover) return false;
  if (inRect(ptr, MUTE_BTN)) return true;
  if (game.screen === 'title') return inRect(ptr, PLAY_BTN) || ROSTER.some((_, i) => inRect(ptr, slotRect(i)));
  if (game.screen === 'name') return NAME_KEYS.some((k) => inRect(ptr, k)) || inRect(ptr, START_BTN) || inRect(ptr, BACK_BTN);
  return inRect(ptr, AGAIN_BTN);
}

function setCursor() {
  const c = game.screen === 'play' ? (game.paused ? 'default' : 'none') : !game.attract && hotSpot() ? 'pointer' : 'default';
  if (canvas.style.cursor !== c) canvas.style.cursor = c;
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d151d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const s = view.scale * view.dpr;
  ctx.setTransform(s, 0, 0, s, view.x * view.dpr, view.y * view.dpr);
  if (game.screen === 'play') drawRun(game.run);
  else if (attractOn()) drawAttract();
  else SCREENS[game.screen]();
  updateLeaderboardLink();
  setCursor();
}

function updateLeaderboardLink() {
  const visible = location.protocol !== 'file:' && !game.attract && (game.screen === 'title' || game.screen === 'over');
  leaderboardLink.hidden = !visible;
  if (!visible) return;
  leaderboardLink.style.left = '16px';
  leaderboardLink.style.top = '16px';
}

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const cw = Math.max(1, window.innerWidth), ch = Math.max(1, window.innerHeight);
  const oldW = W, oldH = H;
  if (game.screen === 'play' || attractOn()) {
    const scale = Math.min(cw, ch) / 600;
    W = cw / scale; H = ch / scale;
    view.scale = scale; view.x = 0; view.y = 0;
    const active = game.attract?.run || game.run;
    if (active) {
      const p = active.player;
      p.x = p.px = clamp(p.x / oldW * W, 8, W - 8);
      p.y = p.py = clamp(p.y / oldH * H, 8, H - 8);
    }
  } else {
    view.tall = ch / cw >= 1.42;
    W = 960; H = view.tall ? 1000 : 600;
    layoutMenu(view.tall);
    const portrait = ch > cw;
    view.scale = Math.min(cw / (view.tall ? 540 : portrait ? 720 : W), ch / H);
    view.x = (cw - W * view.scale) / 2;
    view.y = (ch - H * view.scale) / 2;
    MUTE_BTN.x = view.tall ? 666 : portrait ? 798 : 898;
  }
  view.dpr = dpr;
  canvas.style.width = cw + 'px';
  canvas.style.height = ch + 'px';
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  floor.dirty = true;
}

// ============================================================ boot
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
resize();
Promise.all([`400 20px ${DISPLAY}`, `500 20px ${BODY}`, `700 20px ${BODY}`].map((f) => document.fonts.load(f))).catch(() => {});
if (DEBUG.autoplay) { game.name = 'Test'; startRun(); }
requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
window.__dbg = { game, update, STEP, startRun, audio, SYNTH, SPAWN, roundCfg };
