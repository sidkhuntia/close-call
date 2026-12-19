// ============================================================ attract mode
// After ATTRACT_IDLE seconds idle on the title, a silent bot plays a throwaway run behind a "your turn" invitation.
// The demo never touches scores (see finishRun) and any input only wakes it: the waking event is swallowed.
const ATTRACT_IDLE = 20;
const ATTRACT_FADE = 0.6;
const ATTRACT_RUN_MAX = 45;
const WAKE_MOVE = 3;
const DEMO_START_ROUNDS = [1, 3, 2, 4];
const DEMO_SPEED = 340;
const DEMO_LOOK = [0, 0.12, 0.24, 0.36, 0.5, 0.65, 0.8];

// True only while the demo is on screen; sfx and the hit muffle check this so the demo is silent.
function attractOn() { return !!game.attract && game.screen === 'title'; }

function createDemoRun(n) {
  const run = createRun();
  run.demo = true;
  run.name = 'DEMO';
  const p = run.player;
  p.x = p.px = W / 2;
  p.y = p.py = H / 2;
  enterRound(run, DEMO_START_ROUNDS[n % DEMO_START_ROUNDS.length]);
  return run;
}

function startAttract() {
  game.attract = { run: null, n: 0, t: 0, replan: 0, goal: null, vx: 0, vy: 0 };
  resize();
  game.attract.run = createDemoRun(0);
}

function stopAttract() {
  game.attract = null;
  resize();
  game.idle = 0;
}

// Input hook: ends the demo and reports whether there was one, so the caller can drop the event.
function wakeAttract() {
  if (!game.attract) return false;
  stopAttract();
  return true;
}

function restartDemo() {
  const a = game.attract;
  if (!a) return;
  a.n++;
  a.run = createDemoRun(a.n);
  a.goal = null;
  a.vx = a.vy = 0;
}

function updateAttract(dt) {
  const a = game.attract;
  if (!a) {
    game.idle += dt;
    if (game.idle >= ATTRACT_IDLE) startAttract();
    return;
  }
  a.t += dt;
  if (a.run.t > ATTRACT_RUN_MAX && a.run.dying <= 0) return restartDemo();
  if (a.run.dying <= 0) steerDemo(a, dt);
  updateRun(a.run, dt);
}

// ---- the bot: pick the safest reachable spot a few times a second, then glide toward it
const fireRadius = (maxR, grow, t) => (t < grow ? maxR * (1 - Math.pow(1 - t / grow, 2)) : maxR);

function demoDanger(run, x, y, t) {
  let c = 0;
  for (const r of run.rails) {
    const rt = r.t + t, d = rayDist(x, y, r.ox, r.oy, r.dx, r.dy);
    if (rt >= r.wind - 0.05 && rt < r.wind + r.fire + 0.05) c += d < 27 ? 200 : d < 44 ? 10 : 0;
    else if (rt < r.wind && d < 30) c += 5;
  }
  for (const b of run.bullets) {
    if (dist(x, y, b.x + b.vx * t, b.y + b.vy * t) < b.r + CORE_R + 9) c += 200;
  }
  for (const l of run.lobs) {
    const since = t - (l.flight - l.t), d = dist(x, y, l.lx, l.ly);
    if (l.kind === 'fire') { if (since > -0.1 && d < fireRadius(78, 1.2, Math.max(0, since)) + 12) c += 200; }
    else if (since > -0.05) {
      if (d < 42) c += since < 0.5 ? 200 : 30;
      else if (Math.abs(d - 140 * since) < 14) c += 6;
    }
  }
  for (const f of run.fires) {
    const ft = f.t + t;
    if (ft < f.grow + f.burn && dist(x, y, f.x, f.y) < fireRadius(f.maxR, f.grow, ft) + CORE_R + 4) c += 200;
  }
  for (const w of run.walls) {
    const moved = Math.max(0, w.t + t - w.warn) - Math.max(0, w.t - w.warn);
    const pos = w.p + w.dir * w.speed * moved;
    const coord = w.axis === 'h' ? y : x, along = w.axis === 'h' ? x : y;
    const gap = Math.abs(coord - pos) - w.th / 2;
    if (gap < 40 && w.segs.some(([a, b]) => along > a - 10 && along < b + 10)) c += gap < 12 ? 200 : 8;
  }
  for (const d of run.drones) {
    if (d.dead || d.state !== 'live') continue;
    const travel = d.speed * Math.min(1, 0.3 + d.t / 0.8) * t;
    const dd = dist(x, y, d.x + Math.cos(d.ang) * travel, d.y + Math.sin(d.ang) * travel);
    c += dd < d.r + CORE_R + 14 ? 200 : dd < 90 ? (90 - dd) / 15 : 0;
  }
  return c;
}

function demoCost(run, goal, prev) {
  const p = run.player, d = dist(p.x, p.y, goal.x, goal.y);
  let cost = 0;
  for (const t of DEMO_LOOK) {
    const k = d > 0 ? Math.min(d, DEMO_SPEED * t) / d : 0;
    cost += demoDanger(run, p.x + (goal.x - p.x) * k, p.y + (goal.y - p.y) * k, t);
  }
  const edge = Math.min(goal.x, W - goal.x, goal.y, H - goal.y);
  if (edge < 60) cost += (60 - edge) * 0.35;
  cost += d * 0.02 + dist(goal.x, goal.y, W / 2, H / 2) * 0.01;
  if (goal.shard) cost -= 25;
  if (prev && dist(goal.x, goal.y, prev.x, prev.y) < 24) cost -= 3;
  return cost;
}

function planDemo(run, prev) {
  const p = run.player, goals = [{ x: p.x, y: p.y }, { x: W / 2, y: H / 2 }];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU;
    for (const r of [60, 130, 230]) goals.push({ x: clamp(p.x + Math.cos(a) * r, 14, W - 14), y: clamp(p.y + Math.sin(a) * r, 14, H - 14) });
  }
  for (const s of run.shards) goals.push({ x: s.x, y: s.y, shard: true });
  let best = goals[0], bestCost = Infinity;
  for (const g of goals) {
    const cost = demoCost(run, g, prev);
    if (cost < bestCost) { best = g; bestCost = cost; }
  }
  return best;
}

function steerDemo(a, dt) {
  const run = a.run, p = run.player;
  if ((a.replan -= dt) <= 0 || !a.goal) { a.goal = planDemo(run, a.goal); a.replan = 0.05; }
  const d = dist(p.x, p.y, a.goal.x, a.goal.y);
  const want = d > 1 ? Math.min(DEMO_SPEED, d * 8) : 0;
  a.vx = lerp(a.vx, d > 0 ? ((a.goal.x - p.x) / d) * want : 0, 0.3);
  a.vy = lerp(a.vy, d > 0 ? ((a.goal.y - p.y) / d) * want : 0, 0.3);
  p.x = clamp(p.x + a.vx * dt, 8, W - 8);
  p.y = clamp(p.y + a.vy * dt, 8, H - 8);
}

// ---- drawing
function drawAttract() {
  const a = game.attract;
  drawRun(a.run);
  const fade = REDUCED ? 1 : ease(a.t / ATTRACT_FADE);
  if (fade < 1) { ctx.fillStyle = `rgba(13,21,29,${1 - fade})`; ctx.fillRect(0, 0, W, H); }
  drawInvite(fade);
}

function drawInvite(fade) {
  const tall = H > W;
  const base = H - (tall ? 130 : 28);
  const g = ctx.createLinearGradient(0, base - 215, 0, base);
  g.addColorStop(0, 'rgba(7,12,17,0)');
  g.addColorStop(0.62, 'rgba(7,12,17,.83)');
  g.addColorStop(1, 'rgba(7,12,17,.96)');
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.fillStyle = g;
  ctx.fillRect(0, base - 215, W, H - base + 215);
  const leader = game.scores[0];
  const challenge = leader ? 'BEAT ' + fmt(leader.score) + ' POINTS' : 'THREE LIVES. HOW LONG CAN YOU LAST?';
  dtxt(challenge, W / 2, base - 134, tall ? 25 : 21, C.cream, 'center');
  const lift = REDUCED ? 0 : Math.sin(game.t * 3) * 3;
  ctx.fillStyle = C.red;
  cutRect(W / 2 - 160, base - 116 + lift, 320, 76, 14); ctx.fill();
  dtxt('YOUR TURN', W / 2, base - 58 + lift, 50, '#fff', 'center');
  txt(FINE_POINTER ? 'Move, click or press any key to jump in' : 'Tap anywhere to jump in', W / 2, base - 7, tall ? 24 : 18, C.cream, 'center', 500);
  ctx.restore();
}
