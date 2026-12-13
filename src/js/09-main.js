// ============================================================ render & resize
const SCREENS = { title: drawTitle, name: drawNameEntry, over: drawOver };
const leaderboardLink = document.getElementById('leaderboard-link');

function hotSpot() {
  if (!ptr.hover) return false;
  if (inRect(ptr, MUTE_BTN)) return true;
  if (game.screen === 'title') return inRect(ptr, PLAY_BTN) || ROSTER.some((_, i) => inRect(ptr, slotRect(i)));
  if (game.screen === 'name') return NAME_KEYS.some((k) => inRect(ptr, k)) || inRect(ptr, START_BTN) || inRect(ptr, BACK_BTN);
  return inRect(ptr, AGAIN_BTN);
}

function setCursor() {
  const c = game.screen === 'play' ? 'none' : hotSpot() ? 'pointer' : 'default';
  if (canvas.style.cursor !== c) canvas.style.cursor = c;
}

function render() {
  const s = canvas.width / W;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (game.screen === 'play') drawRun(game.run);
  else SCREENS[game.screen]();
  updateLeaderboardLink();
  setCursor();
}

function updateLeaderboardLink() {
  const visible = location.protocol !== 'file:' && (game.screen === 'title' || game.screen === 'over');
  leaderboardLink.hidden = !visible;
  if (!visible) return;
  const rect = canvas.getBoundingClientRect();
  leaderboardLink.style.left = `${rect.left + rect.width * (16 / W)}px`;
  leaderboardLink.style.top = `${rect.top + rect.height * (16 / H)}px`;
}

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  const cw = Math.max(1, Math.floor(W * scale)), ch = Math.max(1, Math.floor(H * scale));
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
