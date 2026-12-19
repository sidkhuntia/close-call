// ============================================================ player
function updatePlayer(run, dt) {
  const p = run.player;
  const vx = (p.x - p.px) / dt, vy = (p.y - p.py) / dt;
  p.px = p.x; p.py = p.y;
  p.speed = lerp(p.speed, Math.hypot(vx, vy), 0.5);
  if (Math.hypot(vx, vy) > 30) p.a += angDiff(p.a, Math.atan2(vy, vx)) * 0.5;
  if (p.speed > 300 && Math.floor(run.t * 60) % 2 === 0) run.ghosts.push({ x: p.x, y: p.y, life: 0.16 });
  run.invuln = Math.max(0, run.invuln - dt);
}

// ============================================================ director
function updateDirector(run, dt) {
  const cfg = roundCfg(run.round);
  run.wallCool -= dt;
  run.roundT += dt;
  run.spawnT -= dt;
  if (run.spawnT <= 0) {
    spawnWave(run, cfg);
    run.spawnT = lerp(cfg.int[0], cfg.int[1], Math.min(1, run.roundT / cfg.dur));
  }
  if (run.roundT >= cfg.dur) clearRound(run);
  run.shardT -= dt;
  if (run.shardT <= 0) {
    if (run.shards.length < 2) spawnShard(run);
    run.shardT = rand(3.5, 5);
  }
}

// ============================================================ loop
function updateRun(run, dt) {
  run.t += dt;
  run.flash = Math.max(0, run.flash - dt * 3);
  run.hurtFlash = Math.max(0, run.hurtFlash - dt * 2.5);
  run.shake = Math.max(0, run.shake - dt * 30);
  updateFx(run, dt);
  if (run.dying > 0) { run.dying -= dt; if (run.dying <= 0) finishRun(run); return; }
  if (run.hearts === 1) {
    run.beatT = (run.beatT || 0) - dt;
    if (run.beatT <= 0) { sfx('heartbeat'); run.beatT = 0.85; }
  } else run.beatT = 0;
  const cfg = roundCfg(run.round);
  updatePlayer(run, dt);
  updateCombo(run, dt);
  updateDirector(run, dt);
  updateRails(run, dt);
  updateLobs(run, dt, cfg);
  updateFires(run, dt);
  updateWalls(run, dt);
  updateDrones(run, dt);
  updateBlades(run, dt);
  updateBullets(run, dt);
  updateShards(run, dt);
  addScore(run, POINTS.second * dt);
}

// Last three seconds before the over screen returns to the title: one rising tick per second.
function overCountdown() {
  const left = Math.ceil(15 - game.idle);
  if (left > 3 || left < 1) { if (left > 3) game.tickLeft = 0; return; }
  if (left === game.tickLeft) return;
  game.tickLeft = left;
  sfx('tick', { n: left });
}

function update(dt) {
  game.t += dt;
  if (game.screen === 'play') {
    if (!game.paused) updateRun(game.run, dt);
    else if ((game.pausedT += dt) >= PAUSE_LIMIT) {
      const run = game.run;
      clearPause();
      finishRun(run);
    }
  }
  else if (game.screen === 'over') {
    game.overT += dt;
    game.idle += dt;
    overCountdown();
    if (game.idle >= 15) toTitle();
  } else if (game.screen === 'name') {
    game.idle += dt;
    if (game.idle >= 30) toTitle();
  } else if (game.screen === 'title') updateAttract(dt);
}

let last = 0, acc = 0;
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  acc += dt;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  render();
  requestAnimationFrame(frame);
}
