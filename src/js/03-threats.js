// ============================================================ collision
function hurt(run) {
  if (run.invuln > 0 || run.dying > 0) return false;
  const p = run.player;
  if (!run.god) run.hearts--;
  run.invuln = INVULN_TIME;
  run.chain = 0;
  run.hitThisRound = true;
  run.shake = 14;
  run.hurtFlash = 1;
  sfx('hurt');
  muffleHit();
  burst(run, p.x, p.y, C.red, 18, 220, 0.6, 3);
  if (run.hearts <= 0) {
    run.dying = 1.1;
    run.shake = 22;
    burst(run, p.x, p.y, C.cream, 40, 320, 0.9, 3.5);
  }
  return true;
}

function touch(run, h, d, r) {
  if (d < r + CORE_R) return hurt(run);
  if (!h.grazed && d < r + GRAZE_R) { h.grazed = true; addGraze(run); }
  return false;
}

function wallRects(w) {
  const lo = w.p - w.th / 2, hi = w.p + w.th / 2;
  return w.segs.map(([a, b]) => (w.axis === 'h' ? [a, lo, b, hi] : [lo, a, hi, b]));
}

function wallDist(w, x, y) {
  let best = Infinity;
  for (const r of wallRects(w)) best = Math.min(best, rectDist(x, y, r[0], r[1], r[2], r[3]));
  return best;
}

// ============================================================ spawning
function spawnRailThrough(run, px, py, ang, wind) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const t = borderExit(px, py, -dx, -dy);
  const ox = px - dx * t, oy = py - dy * t;
  const len = borderExit(ox + dx, oy + dy, dx, dy) + 4;
  run.rails.push({ ox, oy, dx, dy, len, t: 0, wind, fire: 0.25, fired: false, grazed: false });
  addCaster(run, 'rail', ox, oy, ang, wind + 0.25);
  sfx('railCharge', { dur: wind, x: ox });
}

function spawnRail(run, cfg) {
  const p = run.player, wind = 0.9 / cfg.speed;
  if (Math.random() < cfg.pair) {
    const a1 = rand(0, TAU), a2 = a1 + (Math.random() < 0.5 ? 1 : -1) * rand(1.0, 2.1);
    spawnRailThrough(run, p.x, p.y, a1, wind);
    spawnRailThrough(run, p.x, p.y, a2, wind);
    return;
  }
  const aimed = Math.random() < 0.65;
  const px = aimed ? p.x : rand(60, W - 60), py = aimed ? p.y : rand(60, H - 60);
  spawnRailThrough(run, px, py, rand(0, TAU), wind);
}

function spawnLob(run, kind, cfg) {
  const p = run.player, e = edgePoint();
  const sx = e.x + e.nx * 22, sy = e.y + e.ny * 22;
  const near = Math.random() < 0.75;
  const lx = clamp(near ? p.x + rand(-70, 70) : rand(80, W - 80), 60, W - 60);
  const ly = clamp(near ? p.y + rand(-70, 70) : rand(80, H - 60), 60, H - 50);
  const flight = (kind === 'fire' ? 1.3 : 1.1) / Math.min(cfg.speed, 1.4);
  run.lobs.push({ kind, sx, sy, lx, ly, t: 0, flight, peak: kind === 'fire' ? 120 : 140, spin: rand(0, TAU) });
  addCaster(run, kind, e.x, e.y, Math.atan2(ly - e.y, lx - e.x), flight * 0.6);
  sfx('throw', { x: e.x });
}

function spawnDrone(run, cfg) {
  const e = edgePoint();
  run.drones.push({
    state: 'warn', t: 0, warn: 1.0, mx: e.x + e.nx * 30, my: e.y + e.ny * 30,
    x: e.x, y: e.y, ang: Math.atan2(e.ny, e.nx), speed: (120 + run.round * 6) * Math.min(cfg.speed, 1.5),
    life: 10.5, r: 11, grazed: false, dead: false, roll: 0,
  });
  addCaster(run, 'drone', e.x, e.y, Math.atan2(e.ny, e.nx), 1.1);
  sfx('droneWarn', { x: e.x });
}

function wallGaps(len) {
  const two = Math.random() < 0.45, gw = two ? 125 : 150;
  const gaps = two
    ? [rand(gw / 2 + 24, len / 2 - 40), rand(len / 2 + 40, len - gw / 2 - 24)]
    : [rand(gw / 2 + 24, len - gw / 2 - 24)];
  const segs = [];
  let cursor = 0;
  for (const c of [...gaps].sort((a, b) => a - b)) {
    if (c - gw / 2 > cursor) segs.push([cursor, c - gw / 2]);
    cursor = c + gw / 2;
  }
  if (cursor < len) segs.push([cursor, len]);
  return { gaps, gw, segs };
}

function spawnWall(run, cfg) {
  const axis = Math.random() < 0.5 ? 'h' : 'v';
  const len = axis === 'h' ? W : H, extent = axis === 'h' ? H : W;
  const { gaps, gw, segs } = wallGaps(len);
  const dir = Math.random() < 0.5 ? 1 : -1, th = 20;
  const w = {
    axis, dir, th, gaps, gw, segs, len, extent, t: 0, warn: 1.0, grazed: false,
    p: dir > 0 ? -th / 2 : extent + th / 2, speed: (axis === 'h' ? 150 : 185) * Math.min(cfg.speed, 1.4),
  };
  run.walls.push(w);
  run.wallCool = 6;
  const widest = segs.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
  const mid = (widest[0] + widest[1]) / 2, edge = dir > 0 ? 0 : extent;
  const [cx, cy] = axis === 'h' ? [mid, edge] : [edge, mid];
  sfx('wallWarn', { x: cx });
  addCaster(run, 'wall', cx, cy, axis === 'h' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI), w.warn + 0.4);
}

function spawnBlades(run, cfg) {
  const p = run.player, e = edgePoint();
  const x = e.x + e.nx * 46, y = e.y + e.ny * 46;
  const wind = 0.85 / Math.min(cfg.speed, 1.4);
  run.blades.push({ x, y, ang: Math.atan2(p.y - y, p.x - x), t: 0, wind, n: 5, fired: 0, next: 0, gap: 0.13, done: false });
  addCaster(run, 'knives', e.x, e.y, Math.atan2(p.y - e.y, p.x - e.x), wind + 0.7);
  sfx('knivesCharge', { x: e.x });
}

function spawnShard(run) {
  const p = run.player;
  for (let i = 0; i < 12; i++) {
    const x = rand(60, W - 60), y = rand(110, H - 60);
    if (dist(x, y, p.x, p.y) > 110 || i === 11) {
      run.shards.push({ x, y, t: 0, life: 5.5, spin: rand(0, TAU) });
      return;
    }
  }
}

function canSpawn(run, kind) {
  if (kind === 'drone') return run.drones.length < (run.round >= 5 ? 3 : 2);
  if (kind === 'wall') return run.walls.length === 0 && run.wallCool <= 0;
  if (kind === 'fire') return run.fires.length + run.lobs.filter((l) => l.kind === 'fire').length < 2;
  if (kind === 'knives') return run.blades.length === 0;
  return true;
}

function pickKind(run, cfg) {
  const opts = Object.entries(cfg.kinds).filter(([k]) => canSpawn(run, k));
  let roll = Math.random() * opts.reduce((s, o) => s + o[1], 0);
  for (const [k, w] of opts) { roll -= w; if (roll <= 0) return k; }
  return 'rail';
}

const SPAWN = { rail: spawnRail, frag: (r, c) => spawnLob(r, 'frag', c), fire: (r, c) => spawnLob(r, 'fire', c), drone: spawnDrone, wall: spawnWall, knives: spawnBlades };

function spawnWave(run, cfg) {
  const n = Math.random() < cfg.dbl ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const kind = pickKind(run, cfg);
    SPAWN[kind](run, cfg);
    addFeed(run, { kind });
  }
}

function shoot(run, x, y, ang, speed, r = 5, kind = 'orb', color = C.red) {
  if (run.bullets.length > 420) return;
  run.bullets.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, ang, r, kind, color, grazed: false, dead: false });
}

// ============================================================ landing & kills
function landLob(run, l, cfg) {
  if (l.kind === 'frag') {
    const n = run.round >= 5 ? 18 : 14, off = rand(0, TAU), sp = 135 * Math.min(cfg.speed, 1.4);
    for (let i = 0; i < n; i++) shoot(run, l.lx, l.ly, off + (i / n) * TAU, sp, 5, 'shrap', FX.raze);
    addDecal(run, { kind: 'burn', x: l.lx, y: l.ly, r: 40 });
    addDecal(run, { kind: 'blast', x: l.lx, y: l.ly, r: 60, life: 0.35, max: 0.35 });
    burst(run, l.lx, l.ly, FX.raze, 18, 240, 0.5, 3);
    burst(run, l.lx, l.ly, FX.white, 8, 160, 0.35, 2.5);
    run.shake = Math.max(run.shake, 6);
    sfx('blast', { x: l.lx });
  } else {
    const tongues = Array.from({ length: 28 }, () => ({ a: rand(0, TAU), r: Math.sqrt(Math.random()) * 0.92, ph: rand(0, TAU), s: rand(0.6, 1.2) }));
    run.fires.push({ x: l.lx, y: l.ly, t: 0, grow: 1.2, burn: 4, fade: 1, maxR: 78, grazed: false, tongues, scorched: false });
    burst(run, l.lx, l.ly, FX.flame[1], 16, 170, 0.5, 3);
    run.shake = Math.max(run.shake, 4);
    sfx('ignite', { x: l.lx });
  }
}

const fireR = (f) => (f.t < f.grow ? f.maxR * (1 - Math.pow(1 - f.t / f.grow, 2)) : f.maxR);
const fireActive = (f) => f.t < f.grow + f.burn;

function killDrone(run, d, cause) {
  d.dead = true;
  sfx('droneDown', { x: d.x });
  burst(run, d.x, d.y, FX.raze, 22, 280, 0.8, 3.2);
  burst(run, d.x, d.y, FX.white, 12, 180, 0.5, 2.5);
  addDecal(run, { kind: 'burn', x: d.x, y: d.y, r: 26 });
  run.shake = Math.max(run.shake, 8);
  const pts = POINTS.bot * multiplier(run);
  addScore(run, pts);
  addPop(run, d.x, d.y - 14, `Boom Bot down +${pts}`, C.amber, 20);
  run.baits++;
  addFeed(run, { kind: 'bait', killer: cause, pts });
}

// ============================================================ updates
function updateRails(run, dt) {
  const p = run.player;
  for (const r of run.rails) {
    r.t += dt;
    if (r.t >= r.wind && !r.fired) {
      r.fired = true;
      run.shake = Math.max(run.shake, 6);
      sfx('railFire', { x: r.ox });
      burst(run, r.ox + r.dx * 8, r.oy + r.dy * 8, FX.fury, 14, 240, 0.4, 3);
      burst(run, r.ox + r.dx * r.len, r.oy + r.dy * r.len, FX.fury, 10, 200, 0.4, 2.5);
      addDecal(run, { kind: 'scorch', x: r.ox, y: r.oy, dx: r.dx, dy: r.dy, len: r.len, life: 1.6, max: 1.6 });
    }
    if (r.t < r.wind || r.t >= r.wind + r.fire) continue;
    touch(run, r, rayDist(p.x, p.y, r.ox, r.oy, r.dx, r.dy), 10);
    for (const d of run.drones) {
      if (d.state === 'live' && !d.dead && rayDist(d.x, d.y, r.ox, r.oy, r.dx, r.dy) < 10 + d.r) killDrone(run, d, 'rail');
    }
  }
  run.rails = run.rails.filter((r) => r.t < r.wind + r.fire);
}

function updateLobs(run, dt, cfg) {
  for (const l of run.lobs) {
    l.t += dt;
    if (l.t >= l.flight && !l.dead) { l.dead = true; landLob(run, l, cfg); }
  }
  run.lobs = run.lobs.filter((l) => !l.dead);
}

function updateFires(run, dt) {
  const p = run.player;
  for (const f of run.fires) {
    f.t += dt;
    if (!fireActive(f)) {
      if (!f.scorched) { f.scorched = true; addDecal(run, { kind: 'burn', x: f.x, y: f.y, r: f.maxR, life: 3, max: 3 }); }
      continue;
    }
    const r = fireR(f);
    if (Math.random() < 0.6) { const a = rand(0, TAU), k = Math.sqrt(Math.random()) * r; ember(run, f.x + Math.cos(a) * k, f.y + Math.sin(a) * k, pick(FX.flame), 50); }
    touch(run, f, dist(p.x, p.y, f.x, f.y), r - 6);
    for (const d of run.drones) {
      if (d.state === 'live' && !d.dead && dist(d.x, d.y, f.x, f.y) < r + d.r * 0.5) killDrone(run, d, 'fire');
    }
  }
  run.fires = run.fires.filter((f) => f.t < f.grow + f.burn + f.fade);
}

function updateWalls(run, dt) {
  const p = run.player;
  for (const w of run.walls) {
    w.t += dt;
    if (w.t < w.warn) continue;
    w.p += w.dir * w.speed * dt;
    touch(run, w, wallDist(w, p.x, p.y), 0);
    for (const d of run.drones) {
      if (d.state === 'live' && !d.dead && wallDist(w, d.x, d.y) < d.r) killDrone(run, d, 'wall');
    }
    if (Math.random() < 0.7) {
      const [a, b] = pick(w.segs), along = rand(a, b), lead = w.p + w.dir * w.th / 2;
      const [x, y] = w.axis === 'h' ? [along, lead] : [lead, along];
      run.parts.push({ x, y, vx: w.axis === 'v' ? w.dir * rand(40, 120) : rand(-20, 20), vy: w.axis === 'h' ? w.dir * rand(40, 120) : rand(-20, 20), life: rand(0.3, 0.6), max: 0.6, color: FX.foam, size: rand(1.5, 3), rise: 0 });
    }
  }
  run.walls = run.walls.filter((w) => (w.dir > 0 ? w.p < w.extent + w.th : w.p > -w.th));
}

function updateDrones(run, dt) {
  const p = run.player, turn = 1.7;
  for (const d of run.drones) {
    if (d.dead) continue;
    d.t += dt;
    if (d.state === 'warn') {
      if (d.t >= d.warn) { d.state = 'live'; d.t = 0; d.ang = Math.atan2(p.y - d.y, p.x - d.x); }
      continue;
    }
    d.life -= dt;
    if (d.life <= 0) { d.dead = true; burst(run, d.x, d.y, C.cream, 10, 120, 0.5, 2.5); continue; }
    const want = Math.atan2(p.y - d.y, p.x - d.x);
    d.ang += clamp(angDiff(d.ang, want), -turn * dt, turn * dt);
    const sp = d.speed * Math.min(1, 0.3 + d.t / 0.8);
    d.x += Math.cos(d.ang) * sp * dt;
    d.y += Math.sin(d.ang) * sp * dt;
    d.roll += sp * dt * 0.25;
    if (touch(run, d, dist(p.x, p.y, d.x, d.y), d.r)) {
      d.dead = true;
      sfx('blast', { x: d.x });
      burst(run, d.x, d.y, FX.raze, 18, 240, 0.6, 3);
    }
  }
  run.drones = run.drones.filter((d) => !d.dead);
}

function bladePos(k, i) {
  const off = (i - (k.n - 1) / 2) * 18, px = -Math.sin(k.ang), py = Math.cos(k.ang);
  return { x: k.x + px * off, y: k.y + py * off };
}

function updateBlades(run, dt) {
  const p = run.player;
  for (const k of run.blades) {
    k.t += dt;
    if (k.t < k.wind) { k.ang += angDiff(k.ang, Math.atan2(p.y - k.y, p.x - k.x)) * Math.min(1, dt * 8); continue; }
    k.next -= dt;
    if (k.next > 0) continue;
    const b = bladePos(k, k.fired);
    shoot(run, b.x, b.y, Math.atan2(p.y - b.y, p.x - b.x), 540, 4, 'knife');
    sfx('knife', { x: b.x });
    burst(run, b.x, b.y, FX.white, 4, 90, 0.3, 2);
    k.fired++;
    k.next = k.gap;
    if (k.fired >= k.n) k.done = true;
  }
  run.blades = run.blades.filter((k) => !k.done);
}

function updateBullets(run, dt) {
  const p = run.player;
  for (const b of run.bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30) { b.dead = true; continue; }
    if (touch(run, b, dist(p.x, p.y, b.x, b.y), b.r)) b.dead = true;
  }
  run.bullets = run.bullets.filter((b) => !b.dead);
}

function updateShards(run, dt) {
  const p = run.player;
  for (const s of run.shards) {
    s.t += dt;
    if (dist(p.x, p.y, s.x, s.y) < 24) {
      s.dead = true;
      const pts = POINTS.orb * multiplier(run);
      addScore(run, pts);
      sfx('orb', { x: s.x });
      addPop(run, s.x, s.y - 12, `+${pts}`, C.amber, 20);
      burst(run, s.x, s.y, C.amber, 16, 180, 0.5, 2.8);
    }
  }
  run.shards = run.shards.filter((s) => !s.dead && s.t < s.life);
}
