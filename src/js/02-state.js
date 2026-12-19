// ============================================================ input
const ptr = { x: W / 2, y: H / 2, hover: false, touch: false };
const FINE_POINTER = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
const RESUME_RADIUS = 24;
const PAUSE_LIMIT = 30;
const TOUCH_GAIN = 1;
let drag = null;

function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left - view.x) / view.scale, y: (e.clientY - r.top - view.y) / view.scale };
}

function steer(p) {
  const run = game.run;
  if (game.screen !== 'play' || !run || run.dying || game.paused) return;
  run.player.x = clamp(p.x, 8, W - 8);
  run.player.y = clamp(p.y, 8, H - 8);
}

function nudge(dx, dy) {
  const run = game.run;
  if (game.screen !== 'play' || !run || run.dying || game.paused) return;
  run.player.x = clamp(run.player.x + dx * TOUCH_GAIN, 8, W - 8);
  run.player.y = clamp(run.player.y + dy * TOUCH_GAIN, 8, H - 8);
}

const isTouch = (e) => !!e && (e.pointerType === 'touch' || e.pointerType === 'pen');

// ---- pause: mouse steering is absolute, so a mouse only resumes by returning to the token
function pauseGame() {
  const run = game.run;
  if (game.screen !== 'play' || !run || run.dying > 0 || game.paused) return;
  game.paused = true;
  game.pausedT = 0;
  drag = null;
  setWorldAudioPaused(true);
  sfx('pause');
}

function clearPause() {
  if (!game.paused) return;
  game.paused = false;
  game.pausedT = 0;
  setWorldAudioPaused(false);
}

function resumeGame() {
  if (!game.paused) return;
  clearPause();
  sfx('resume');
}

function nearToken(p) {
  const run = game.run;
  return !!run && dist(p.x, p.y, run.player.x, run.player.y) <= RESUME_RADIUS;
}

function onPointerMove(p) {
  ptr.x = p.x; ptr.y = p.y; ptr.hover = true;
  game.idle = 0;
  if (game.paused) {
    if (!ptr.touch && nearToken(p)) { resumeGame(); steer(p); }
    return;
  }
  steer(p);
}

function onPress(p) {
  if (inRect(p, MUTE_BTN) && game.screen !== 'play') return toggleMute();
  if (game.screen === 'title') pressTitle(p);
  else if (game.screen === 'name') pressName(p);
  else if (game.screen === 'over' && game.overT > 0.7 && inRect(p, AGAIN_BTN)) startRun();
}

function pressTitle(p) {
  ROSTER.forEach((_, i) => { if (inRect(p, slotRect(i))) selectAgent(i); });
  if (inRect(p, PLAY_BTN)) openNameEntry();
}

function pressName(p) {
  const key = NAME_KEYS.find((k) => inRect(p, k));
  if (key) typeKey(key.label);
  else if (inRect(p, START_BTN)) confirmName();
  else if (inRect(p, BACK_BTN)) toTitle();
  if (game.screen === 'name') focusName();
}

const nameInput = document.getElementById('name-input');
nameInput.addEventListener('input', () => { setDraft(nameInput.value); sfx('click'); });

function setDraft(value) {
  game.draft = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, NAME_MAX);
  nameInput.value = game.draft;
  game.idle = 0;
}

function focusName() {
  nameInput.value = game.draft;
  // Keep the on-screen keys visible when a touch opened the menu.
  if (!ptr.touch) nameInput.focus({ preventScroll: true });
}

function typeKey(label) {
  setDraft(label === 'Del' ? game.draft.slice(0, -1) : game.draft + label);
  sfx('click');
}

const ONCE_KEYS = ['Enter', ' ', 'Escape', 'p', 'm'];

const MODIFIER_KEYS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn', 'OS'];

function onKey(e) {
  const key = e.key;
  if (game.attract) {
    if (!MODIFIER_KEYS.includes(key)) wakeAttract();
    return;
  }
  const lower = typeof key === 'string' ? key.toLowerCase() : key;
  if (game.screen === 'name') {
    game.idle = 0;
    const typing = document.activeElement === nameInput;
    if (e.repeat && (key === 'Enter' || key === 'Escape')) { e.preventDefault(); return; }
    if (key === 'Enter') confirmName();
    else if (key === 'Escape') toTitle();
    else if (!typing && /^[a-z0-9]$/i.test(key)) { typeKey(key); focusName(); }
    else if (!typing && key === 'Backspace') { typeKey('Del'); focusName(); }
    else return;
    e.preventDefault();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const arrow = key === 'ArrowLeft' || key === 'ArrowRight';
  if (!arrow && !ONCE_KEYS.includes(key) && !ONCE_KEYS.includes(lower)) return;
  const tag = document.activeElement && document.activeElement.tagName;
  if ((key === 'Enter' || key === ' ') && (tag === 'A' || tag === 'BUTTON')) return;
  e.preventDefault();
  if (e.repeat && !arrow) return;
  game.idle = 0;
  if (lower === 'm') return toggleMute();
  if (game.screen === 'title') {
    if (arrow) selectAgent((game.selected + (key === 'ArrowRight' ? 1 : ROSTER.length - 1)) % ROSTER.length);
    else if (key === 'Enter' || key === ' ') openNameEntry();
  } else if (game.screen === 'play') {
    if (key !== 'Escape' && lower !== 'p') return;
    if (!game.paused) pauseGame();
    else if (ptr.touch || (ptr.hover && nearToken(ptr))) resumeGame();
  } else if (game.screen === 'over') {
    if ((key === 'Enter' || key === ' ') && game.overT > 0.7) startRun();
    else if (key === 'Escape') toTitle();
  }
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  ptr.touch = isTouch(e);
  unlockAudio();
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointers */ }
  const woke = wakeAttract();
  const p = toLogical(e);
  if (woke) { Object.assign(ptr, p, { hover: true }); return; }
  if (game.screen === 'play' && game.paused) {
    if (isTouch(e)) resumeGame();
    else onPointerMove(p);
    return;
  }
  if (isTouch(e) && game.screen === 'play') {
    if (!drag) drag = { id: e.pointerId, x: p.x, y: p.y };
    game.idle = 0;
    return;
  }
  onPointerMove(p);
  onPress(p);
});
canvas.addEventListener('pointermove', (e) => {
  e.preventDefault();
  ptr.touch = isTouch(e);
  if (game.attract) {
    const q = toLogical(e);
    if (isTouch(e) || !ptr.hover || dist(q.x, q.y, ptr.x, ptr.y) > WAKE_MOVE) {
      wakeAttract();
      Object.assign(ptr, toLogical(e), { hover: true });
    }
    return;
  }
  const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  if (isTouch(e) && game.screen === 'play') {
    if (game.paused) return;
    if (!e.buttons || (drag && drag.id !== e.pointerId)) return;
    game.idle = 0;
    const p = toLogical(e);
    if (!drag) { drag = { id: e.pointerId, x: p.x, y: p.y }; return; }
    for (const s of events.length ? events : [e]) {
      const q = toLogical(s);
      nudge(q.x - drag.x, q.y - drag.y);
      drag.x = q.x; drag.y = q.y;
    }
    return;
  }
  onPointerMove(toLogical(events.length ? events[events.length - 1] : e));
});
const endDrag = (e) => { if (drag && drag.id === e.pointerId) drag = null; };
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, endDrag);
canvas.addEventListener('pointerleave', (e) => {
  ptr.hover = false;
  if (!isTouch(e)) pauseGame();
});
window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => { unlockAudio(); onKey(e); });

// ============================================================ state
const SCORE_KEY = 'closecall.scores.v3';
const game = {
  screen: 'title', selected: 0, name: '', draft: '',
  run: null, over: null, scores: loadScores(), t: 0, idle: 0, overT: 0, paused: false, pausedT: 0,
  attract: null, tickLeft: 0,
};

const ROUNDS = [
  { dur: 14, kinds: { rail: 1 }, int: [2.3, 1.5], dbl: 0, pair: 0, speed: 1 },
  { dur: 15, kinds: { rail: 3, frag: 2 }, int: [2.0, 1.3], dbl: 0, pair: 0, speed: 1 },
  { dur: 15, kinds: { rail: 3, frag: 2, drone: 2 }, int: [1.9, 1.2], dbl: 0.35, pair: 0.3, speed: 1.05 },
  { dur: 15, kinds: { rail: 3, frag: 2, drone: 2, wall: 1.6 }, int: [1.8, 1.1], dbl: 0.35, pair: 0.35, speed: 1.1 },
  { dur: 16, kinds: { rail: 3, frag: 2, drone: 2, wall: 1.3, fire: 2, knives: 1.6 }, int: [1.2, 0.8], dbl: 0.5, pair: 0.45, speed: 1.25 },
];

function roundCfg(n) {
  if (n <= ROUNDS.length) return ROUNDS[n - 1];
  const k = n - ROUNDS.length, base = ROUNDS[ROUNDS.length - 1];
  return {
    dur: 16, kinds: base.kinds,
    int: [Math.max(0.5, 1.2 - 0.1 * k), Math.max(0.38, 0.8 - 0.07 * k)],
    dbl: Math.min(0.85, 0.5 + 0.07 * k), pair: Math.min(0.7, 0.45 + 0.05 * k), speed: Math.min(2, 1.25 + 0.09 * k),
  };
}

function selectAgent(i) {
  if (i === game.selected) return;
  game.selected = i;
  sfx('pick');
}

function openNameEntry() {
  game.attract = null;
  game.screen = 'name';
  game.draft = '';
  game.idle = 0;
  focusName();
  sfx('click');
}

function confirmName() {
  if (!game.draft) return;
  game.name = game.draft;
  startRun();
}

function createRun() {
  const run = {
    agent: ROSTER[game.selected], name: game.name || 'Player',
    t: 0, round: 1, roundT: 0, spawnT: 1.2, wallCool: 3, shardT: 3,
    score: 0, chain: 0, comboT: 0, bestCombo: 1, grazes: 0, baits: 0, lastGraze: -1, hitThisRound: false,
    hearts: 3, invuln: 1, god: DEBUG.god, banner: null,
    player: { x: W / 2, y: H / 2, px: W / 2, py: H / 2, a: -Math.PI / 2, speed: 0 },
    rails: [], lobs: [], fires: [], bullets: [], drones: [], walls: [], blades: [], shards: [],
    parts: [], pops: [], decals: [], casters: [], feed: [], ghosts: [],
    shake: 0, flash: 0, hurtFlash: 0, dying: 0,
  };
  const p = run.player;
  p.x = p.px = clamp(ptr.x, 8, W - 8);
  p.y = p.py = clamp(ptr.y, 8, H - 8);
  enterRound(run, DEBUG.round);
  return run;
}

function startRun() {
  game.attract = null;
  nameInput.blur();
  clearPause();
  game.screen = 'play';
  resize();
  ptr.x = W / 2; ptr.y = H / 2;
  drag = null;
  game.over = null;
  game.idle = 0;
  game.run = createRun();
  steer(ptr);
  sfx('start');
}

function toTitle() {
  game.attract = null;
  nameInput.blur();
  clearPause();
  drag = null;
  game.run = null;
  game.over = null;
  game.screen = 'title';
  resize();
  game.idle = 0;
}

function enterRound(run, n) {
  run.round = n;
  run.roundT = 0;
  run.hitThisRound = false;
  run.spawnT = 1.4;
}

function finishRun(run) {
  if (run.demo) return restartDemo();
  const entry = { score: Math.floor(run.score), name: run.name, agent: run.agent.name, date: new Date().toISOString().slice(0, 10) };
  const { place, row, best } = submitScore(entry);
  if (document.querySelector('meta[name="close-call-booth"]')?.content === 'true' && entry.score > 0) {
    try {
      fetch('/api/scores', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: entry.name, score: entry.score }),
      }).catch(() => {});
    } catch (e) { /* booth server unavailable */ }
  }
  game.over = {
    entry, place, row, best, rank: rankFor(entry.score), round: run.round,
    bestCombo: run.bestCombo, time: run.t, grazes: run.grazes, baits: run.baits,
  };
  game.screen = 'over';
  drag = null;
  resize();
  game.overT = 0;
  game.idle = 0;
  game.tickLeft = 0;
  sfx('defeat');
  if (best && place === 0) sfx('highScore');
  else if (best && place > 0) sfx('topFive');
}

// ============================================================ scoring
const RANK_TOP = 4000;
const POINTS = { second: 2, graze: 5, orb: 20, bot: 50, round: 50, flawless: 100 };

function bestPerName(list) {
  const seen = new Set();
  return list.slice().sort((a, b) => b.score - a.score)
    .filter((s) => { const k = String(s.name).toLowerCase(); return !seen.has(k) && seen.add(k); });
}

function loadScores() {
  try {
    const list = JSON.parse(localStorage.getItem(SCORE_KEY) || '[]');
    return Array.isArray(list) ? bestPerName(list.filter((s) => s && typeof s.score === 'number')).slice(0, 5) : [];
  } catch (e) { return []; }
}

function submitScore(entry) {
  const key = String(entry.name).toLowerCase();
  const old = game.scores.find((s) => String(s.name).toLowerCase() === key);
  if (entry.score <= 0) return { place: -1, row: old || null, best: false };
  if (old && old.score >= entry.score) return { place: game.scores.indexOf(old), row: old, best: false };
  game.scores = bestPerName(game.scores.concat(entry)).slice(0, 5);
  const place = game.scores.indexOf(entry);
  try { localStorage.setItem(SCORE_KEY, JSON.stringify(game.scores)); } catch (e) { /* storage unavailable */ }
  return { place, row: place < 0 ? null : entry, best: true };
}

function rankFor(score) {
  const i = Math.floor(Math.pow(clamp(score / RANK_TOP, 0, 1), 0.6) * (RANKS.length - 1));
  return RANKS[i];
}

const multiplier = (run) => Math.min(5, 1 + Math.floor(run.chain / 2));

function addScore(run, n) { run.score += n; }

function addPop(run, x, y, text, color, size = 16) {
  run.pops.push({ x: clamp(x, 60, W - 60), y: clamp(y, 30, H - 20), text, color, size, life: 1.1, max: 1.1 });
}

function addGraze(run) {
  run.chain++;
  run.comboT = 2.2;
  run.grazes++;
  const m = multiplier(run);
  if (m >= 3 && m > run.bestCombo) sfx('combo', { m });
  run.bestCombo = Math.max(run.bestCombo, m);
  if (run.t - run.lastGraze < 0.07) return;
  run.lastGraze = run.t;
  addScore(run, POINTS.graze * m);
  sfx('graze', { m, x: run.player.x, rate: 1 + (m - 1) * 0.06 });
  addPop(run, run.player.x, run.player.y - 28, m > 1 ? `close! x${m}` : 'close!', C.amber);
}

function updateCombo(run, dt) {
  if (run.chain <= 0) return;
  run.comboT -= dt;
  if (run.comboT > 0) return;
  if (multiplier(run) >= 3) sfx('comboLost');
  run.chain = 0;
}

function clearRound(run) {
  const p = run.player;
  addScore(run, POINTS.round);
  addPop(run, p.x, p.y - 46, `+${POINTS.round}`, C.teal, 20);
  let medal = null;
  if (!run.hitThisRound) {
    addScore(run, POINTS.flawless);
    addPop(run, p.x, p.y - 72, `+${POINTS.flawless}`, C.amber, 20);
    run.banner = { text: 'Flawless', color: C.amber, t: 0, max: 1.3 };
    medal = 'flawless';
  } else if (run.hearts === 1) {
    run.banner = { text: 'Clutch', color: C.teal, t: 0, max: 1.3 };
    medal = 'clutch';
  }
  run.flash = 1;
  sfx('round');
  if (medal) sfx(medal);
  enterRound(run, run.round + 1);
}

// ============================================================ effects
function burst(run, x, y, color, n, speed, life = 0.6, size = 3) {
  for (let i = 0; i < n && run.parts.length < 800; i++) {
    const a = rand(0, TAU), v = rand(0.3, 1) * speed;
    run.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.5, 1) * life, max: life, color, size: rand(size * 0.6, size * 1.4), rise: 0 });
  }
}

function ember(run, x, y, color, rise = 40) {
  if (run.parts.length > 800) return;
  run.parts.push({ x, y, vx: rand(-12, 12), vy: -rand(rise * 0.5, rise), life: rand(0.5, 1), max: 1, color, size: rand(1.2, 2.6), rise });
}

function addDecal(run, d) {
  run.decals.push({ life: 4, max: 4, seed: rand(0, TAU), ...d });
  if (run.decals.length > 40) run.decals.shift();
}

function addCaster(run, kind, x, y, aim, hold) {
  const n = edgeNormal(x, y);
  run.casters.push({ kind, x, y, nx: n.nx, ny: n.ny, aim, t: 0, hold });
}

function addFeed(run, row) {
  run.feed.unshift({ t: 0, life: 3.2, ...row });
  if (run.feed.length > 4) run.feed.pop();
}

function updateFx(run, dt) {
  for (const p of run.parts) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (!p.rise) { p.vx *= 0.97; p.vy *= 0.97; }
    p.life -= dt;
  }
  run.parts = run.parts.filter((p) => p.life > 0);
  for (const p of run.pops) { p.y -= 32 * dt; p.life -= dt; }
  run.pops = run.pops.filter((p) => p.life > 0);
  for (const d of run.decals) d.life -= dt;
  run.decals = run.decals.filter((d) => d.life > 0);
  for (const c of run.casters) c.t += dt;
  run.casters = run.casters.filter((c) => c.t < c.hold + 0.35);
  for (const f of run.feed) f.t += dt;
  run.feed = run.feed.filter((f) => f.t < f.life);
  for (const g of run.ghosts) g.life -= dt;
  run.ghosts = run.ghosts.filter((g) => g.life > 0);
  if (run.banner && (run.banner.t += dt) > run.banner.max) run.banner = null;
}
