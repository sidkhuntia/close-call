// Regression tests for title attract mode and the countdown / achievement / high-score cues.
// They load src/js directly (see attract-harness.mjs), so they need no build.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadGame } from './attract-harness.mjs';

const PLAY_CENTER = [480, 366];   // PLAY_BTN {x:360,y:336,w:240,h:60}
const SLOT_1 = [(960 - (8 * 66 - 10)) / 2 + 66 + 28, 234];
const MUTE_CENTER = [920, 40];
const SCORES_KEY = 'closecall.scores.v3';

const toAttract = (g) => { g.tick(20.05); assert.ok(g.game.attract, 'demo should be running'); return g.game.attract; };
// vm-realm arrays fail deepStrictEqual against host arrays, so copy results out with Array.from.
const names = (cues) => Array.from(cues, (c) => c.name);

test('starts only after 20 s idle on the title, still on the title screen', () => {
  const g = loadGame();
  g.tick(19.9);
  assert.equal(g.game.attract, null);
  g.tick(0.3);
  assert.ok(g.game.attract);
  assert.equal(g.game.screen, 'title');
  assert.equal(g.game.attract.run.demo, true);
  assert.equal(g.game.run, null, 'the demo must not occupy the real run slot');
});

test('does not start on the name, play or over screens', () => {
  const g = loadGame();
  g.ev('openNameEntry()');
  g.tick(29);
  assert.equal(g.game.screen, 'name');
  assert.equal(g.game.attract, null);

  const p = loadGame();
  p.ev("game.name = 'AAA'; startRun(); game.run.god = true;");
  p.tick(30);
  assert.equal(p.game.screen, 'play');
  assert.equal(p.game.attract, null);
});

test('mouse moves, hovers and keys on the title keep it from starting', () => {
  const g = loadGame();
  g.tick(15);
  g.move(100, 100);
  g.tick(15);
  assert.equal(g.game.attract, null, 'movement resets the idle timer');
  g.key('ArrowRight');
  g.tick(19);
  assert.equal(g.game.attract, null, 'a key press resets the idle timer');
});

test('plays a real simulated run: threats spawn, bot moves, round clock advances', () => {
  const g = loadGame({ seed: 3 });
  const a = toAttract(g);
  const start = { x: a.run.player.x, y: a.run.player.y };
  let threats = 0, travelled = 0;
  for (let i = 0; i < 60 * 12; i++) {
    g.tick(g.stepSeconds);
    const r = g.game.attract.run;
    threats = Math.max(threats, r.rails.length + r.lobs.length + r.fires.length + r.bullets.length + r.drones.length + r.walls.length);
    travelled = Math.max(travelled, Math.hypot(r.player.x - start.x, r.player.y - start.y));
  }
  assert.ok(g.game.attract.run.t > 11.5);
  assert.ok(threats > 0, 'enemy abilities should appear');
  assert.ok(travelled > 40, 'the bot should steer');
});

test('the bot survives and stays on the board across several seeds', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const g = loadGame({ seed });
    const a = toAttract(g);
    for (let i = 0; i < 60 * 40; i++) {
      g.tick(g.stepSeconds);
      const p = g.game.attract.run.player;
      assert.ok(p.x >= 8 && p.x <= 952 && p.y >= 8 && p.y <= 592, `seed ${seed}: bot left the board`);
    }
    assert.equal(a.n, 0, `seed ${seed}: bot died within 40 s`);
  }
});

test('demo is silent: no synth voices and no hit muffle, even through hits and deaths', () => {
  const g = loadGame({ seed: 5 });
  g.unlock();
  const audio = g.ev('audio');
  const before = { ...g.stats };
  const muffleCalls = audio.muffle.frequency.calls + audio.fx.gain.calls;
  const a = toAttract(g);
  g.tick(25);
  // Force a hit and then a death so hurt / defeat paths run inside the demo.
  a.run.invuln = 0;
  g.ev('hurt(game.attract.run)');
  g.ev('game.attract.run.hearts = 1; game.attract.run.invuln = 0; hurt(game.attract.run)');
  g.tick(3);
  assert.deepEqual(g.stats, before, 'no oscillators or buffer sources while the demo runs');
  assert.equal(audio.muffle.frequency.calls + audio.fx.gain.calls, muffleCalls, 'hit muffle must not touch the mix');
  // The same fake context does make sound once the demo is gone, so the check above is meaningful.
  g.key('x');
  g.ev("sfx('click')");
  assert.ok(g.stats.oscillators > before.oscillators);
});

test('demo scores are never saved, posted, or shown on the game-over screen', () => {
  for (const booth of [false, true]) {
    const seeded = JSON.stringify([{ score: 900, name: 'ZED', agent: 'Sage', date: '2026-12-01' }]);
    const g = loadGame({ booth, scores: seeded, seed: 7 });
    const a = toAttract(g);
    const first = a.run;
    g.tick(8);
    g.ev('game.attract.run.score = 99999');
    g.ev('game.attract.run.hearts = 1; game.attract.run.invuln = 0; hurt(game.attract.run)');
    g.tick(3);
    assert.notEqual(g.game.attract.run, first, 'a fresh demo run replaces the one that died');
    assert.equal(g.game.attract.n, 1);
    g.ev('finishRun(game.attract.run)');
    assert.equal(g.storage.get(SCORES_KEY), seeded, 'stored scores untouched');
    assert.equal(g.requests.length, 0, 'nothing posted to the booth');
    assert.deepEqual(Array.from(g.game.scores, (s) => s.name), ['ZED']);
    assert.equal(g.game.screen, 'title');
    assert.equal(g.game.over, null);
  }
});

test('demo run is also capped at 45 s so it keeps rotating start rounds', () => {
  const g = loadGame({ seed: 2 });
  const a = toAttract(g);
  const rounds = new Set([a.run.round]);
  g.ev('game.attract.run.god = true');
  g.tick(46);
  assert.equal(g.game.attract.n, 1);
  rounds.add(g.game.attract.run.round);
  assert.ok(rounds.size > 1);
});

test('any mouse movement wakes it without moving the selected agent or opening anything', () => {
  const g = loadGame();
  toAttract(g);
  g.move(10, 10);
  assert.equal(g.game.attract, null);
  assert.equal(g.game.idle, 0);
  assert.equal(g.game.screen, 'title');
  assert.equal(g.game.selected, 0);
});

test('a jitter under 3 px does not wake it, a real move does', () => {
  const g = loadGame();
  g.move(300, 300);
  toAttract(g);
  g.move(301, 301);
  assert.ok(g.game.attract, 'sub-threshold jitter is ignored');
  g.move(310, 300);
  assert.equal(g.game.attract, null);
});

test('a click or tap wakes it and is swallowed: Play, agent slot and mute do nothing', () => {
  for (const [label, point, kind] of [['Play', PLAY_CENTER, 'mouse'], ['agent', SLOT_1, 'mouse'], ['mute', MUTE_CENTER, 'mouse'], ['touch Play', PLAY_CENTER, 'touch']]) {
    const g = loadGame();
    g.unlock();
    toAttract(g);
    g.down(...point, { kind });
    assert.equal(g.game.attract, null, `${label}: wakes`);
    assert.equal(g.game.screen, 'title', `${label}: did not open name entry`);
    assert.equal(g.game.selected, 0, `${label}: agent not changed`);
    assert.equal(g.ev('audio.muted'), false, `${label}: mute not toggled`);
    assert.equal(g.game.idle, 0);
  }
});

test('a touch drag wakes it', () => {
  const g = loadGame();
  toAttract(g);
  g.move(400, 300, { kind: 'touch', buttons: 1 });
  assert.equal(g.game.attract, null);
  assert.equal(g.game.screen, 'title');
});

test('a key wakes it and is swallowed: Enter, arrows and M do nothing, modifiers do not wake', () => {
  for (const key of ['Enter', ' ', 'ArrowRight', 'ArrowLeft', 'm', 'Escape', 'a']) {
    const g = loadGame();
    toAttract(g);
    g.key(key);
    assert.equal(g.game.attract, null, `${key}: wakes`);
    assert.equal(g.game.screen, 'title', `${key}: stays on title`);
    assert.equal(g.game.selected, 0, `${key}: agent not changed`);
    assert.equal(g.ev('audio.muted'), false, `${key}: mute not toggled`);
    assert.equal(g.game.draft, '', `${key}: nothing typed`);
  }
  const g = loadGame();
  toAttract(g);
  g.key('Shift');
  assert.ok(g.game.attract, 'a lone modifier does not wake');
});

test('after waking, controls work again and the 20 s timer restarts', () => {
  const g = loadGame();
  toAttract(g);
  g.key('Enter');
  assert.equal(g.game.screen, 'title');
  g.tick(19.9);
  assert.equal(g.game.attract, null);
  g.key('Enter');
  assert.equal(g.game.screen, 'name', 'second Enter opens name entry');

  const h = loadGame();
  toAttract(h);
  h.move(50, 50);
  h.tick(19.9);
  assert.equal(h.game.attract, null);
  h.tick(0.3);
  assert.ok(h.game.attract, 'demo returns after another 20 s idle');
  assert.equal(h.game.attract.n, 0, 'and starts a fresh run');
});

test('starting a real run clears any demo state and plays normally with sound', () => {
  const g = loadGame();
  g.unlock();
  toAttract(g);
  g.ev("game.name = 'REAL'; startRun()");
  assert.equal(g.game.attract, null);
  assert.equal(g.game.screen, 'play');
  assert.equal(g.game.run.demo, undefined);
  const before = g.stats.oscillators;
  g.ev("sfx('orb')");
  assert.ok(g.stats.oscillators > before, 'sound is live in a real run');
});

test('real runs still save and post once', () => {
  const g = loadGame({ booth: true, seed: 4 });
  g.ev("game.name = 'REAL'; startRun(); game.run.score = 321; game.run.hearts = 1; game.run.invuln = 0; hurt(game.run)");
  g.tick(2);
  assert.equal(g.game.screen, 'over');
  assert.equal(JSON.parse(g.storage.get(SCORES_KEY))[0].score, 321);
  assert.equal(g.requests.length, 1);
});

test('render draws the demo with the invitation, hides the leaderboard link, and uses the default cursor', () => {
  const g = loadGame();
  g.ev('render()');
  assert.equal(g.leaderboardLink.hidden, false, 'link shows on the idle title');
  toAttract(g);
  g.tick(0.3);
  g.ev('render()');
  assert.equal(g.leaderboardLink.hidden, true);
  g.tick(1);
  g.ev('render()');
  assert.equal(g.ev('canvas.style.cursor'), 'default');
  g.move(500, 400);
  g.ev('render()');
  assert.equal(g.leaderboardLink.hidden, false, 'link returns after waking');
});

test('invitation copy follows the input device and disappears on wake', () => {
  for (const [fine, hint] of [[true, 'Move, click or press any key to jump in'], [false, 'Tap anywhere to jump in']]) {
    const g = loadGame({ fine });
    toAttract(g);
    g.tick(1);
    g.drawn.length = 0;
    g.ev('render()');
    assert.ok(g.drawn.includes('YOUR TURN'), 'headline drawn');
    assert.ok(g.drawn.includes(hint), `hint drawn: ${hint}`);
    g.key('a');
    g.drawn.length = 0;
    g.ev('render()');
    assert.equal(g.drawn.includes('YOUR TURN'), false, 'invitation gone after waking');
  }
});

// ---- sound design
const SOUND_CUES = [['tick', { n: 3 }], ['tick', { n: 2 }], ['tick', { n: 1 }], ['go', {}], ['flawless', {}], ['clutch', {}], ['combo', { m: 3 }], ['combo', { m: 5 }], ['highScore', {}], ['topFive', {}]];

test('every new cue is a real synth voice routed to the dry bus', () => {
  for (const [name, opts] of SOUND_CUES) {
    const g = loadGame();
    g.unlock();
    const before = g.stats.oscillators;
    g.ev(`sfx(${JSON.stringify(name)}, ${JSON.stringify(opts)})`);
    assert.ok(g.stats.oscillators > before, `${name} makes sound`);
    assert.equal(g.ev(`DRY.has(${JSON.stringify(name)})`), true, `${name} is on the UI bus`);
  }
});

test('countdown ticks rise a whole step each second', () => {
  const g = loadGame();
  g.unlock();
  g.ev('globalThis.__f = []; { const orig = tone; tone = (f, d, o) => { __f.push(f); return orig(f, d, o); }; }');
  const pitch = [3, 2, 1].map((n) => {
    g.context.__f.length = 0;
    g.ev(`sfx('tick', { n: ${n} })`);
    return g.context.__f[0];
  });
  assert.ok(pitch[0] < pitch[1] && pitch[1] < pitch[2], `ticks climb: ${pitch}`);
  assert.ok(Math.abs(pitch[1] / pitch[0] - 1.122) < 0.01);
});

test('the over-screen countdown ticks 3, 2, 1 once each and re-arms after input', () => {
  const g = loadGame();
  const cues = g.spyCues();
  g.ev("game.name = 'AAA'; startRun(); game.run.score = 100; game.run.hearts = 1; game.run.invuln = 0; hurt(game.run)");
  g.tick(2);
  assert.equal(g.game.screen, 'over');
  cues.length = 0;
  g.ev('game.idle = 0');
  g.unlock();
  g.tick(11.9);
  assert.deepEqual(names(cues).filter((n) => n === 'tick'), []);
  g.tick(0.2);
  g.tick(3);
  assert.deepEqual(Array.from(cues.filter((c) => c.name === 'tick'), (c) => c.o.n), [3, 2, 1]);
  assert.equal(g.game.screen, 'title');
});

test('round clears sound by quality: flawless, clutch, or the plain round cue', () => {
  const g = loadGame();
  g.unlock();
  const cues = g.spyCues();
  g.ev("game.name = 'AAA'; startRun();");
  cues.length = 0;
  g.ev('game.run.hitThisRound = false; clearRound(game.run)');
  assert.deepEqual(names(cues), ['round', 'flawless']);
  cues.length = 0;
  g.ev('game.run.hitThisRound = true; game.run.hearts = 1; clearRound(game.run)');
  assert.deepEqual(names(cues), ['round', 'clutch']);
  cues.length = 0;
  g.ev('game.run.hitThisRound = true; game.run.hearts = 3; clearRound(game.run)');
  assert.deepEqual(names(cues), ['round']);
});

test('multiplier milestones chime once when a new best combo of x3+ is reached', () => {
  const g = loadGame();
  g.unlock();
  const cues = g.spyCues();
  g.ev("game.name = 'AAA'; startRun(); game.run.chain = 1;");
  g.ev('addGraze(game.run)');
  assert.equal(names(cues).includes('combo'), false, 'x2 is not a milestone');
  g.ev('game.run.chain = 3; game.run.lastGraze = -1; addGraze(game.run)');
  assert.equal(cues.filter((c) => c.name === 'combo').length, 1);
  assert.equal(cues.find((c) => c.name === 'combo').o.m, 3);
  g.ev('game.run.lastGraze = -1; addGraze(game.run)');
  assert.equal(cues.filter((c) => c.name === 'combo').length, 1, 'same multiplier again stays quiet');
});

test('score fanfares: high score, top five, and silence for a lower personal score', () => {
  const finish = (scores, name, score) => {
    const g = loadGame(scores ? { scores: JSON.stringify(scores) } : {});
    g.unlock();
    const cues = g.spyCues();
    g.ev(`game.name = ${JSON.stringify(name)}; startRun(); game.run.score = ${score}; game.run.hearts = 1; game.run.invuln = 0; hurt(game.run)`);
    g.tick(2);
    return names(cues).filter((n) => n === 'defeat' || n === 'highScore' || n === 'topFive');
  };
  const row = (name, score) => ({ name, score, agent: 'Sage', date: '2026-12-01' });
  assert.deepEqual(finish(null, 'NEW', 500), ['defeat', 'highScore']);
  assert.deepEqual(finish([row('ZED', 900), row('AMY', 800)], 'NEW', 500), ['defeat', 'topFive']);
  assert.deepEqual(finish([row('ZED', 900)], 'ZED', 400), ['defeat'], 'below own best');
  assert.deepEqual(finish(null, 'NEW', 0), ['defeat'], 'zero is not a score');
  assert.deepEqual(finish([row('A', 9), row('B', 8), row('C', 7), row('D', 6), row('E', 5)].map((r) => ({ ...r, score: r.score * 1000 })), 'NEW', 400), ['defeat'], 'off the board');
});

test('fanfares start after the ~1 s defeat cue has mostly played', () => {
  for (const cue of ['highScore', 'topFive']) {
    const g = loadGame();
    g.unlock();
    g.ev('globalThis.__d = []; { const t = tone, n = noise; tone = (f, d, o = {}) => { __d.push(o.delay || 0); return t(f, d, o); }; noise = (d, o = {}) => { __d.push(o.delay || 0); return n(d, o); }; }');
    g.ev(`sfx('${cue}')`);
    assert.ok(g.context.__d.length >= 4, `${cue} layers several voices`);
    assert.ok(Math.min(...g.context.__d) >= 0.8, `${cue} waits for the defeat cue`);
    assert.ok(Math.max(...g.context.__d) < 2, `${cue} does not trail on`);
  }
});

test('portrait demo fills the viewport and returns to working two-row controls', () => {
  const g = loadGame({ fine: false });
  g.ev('window.innerWidth = 390; window.innerHeight = 844; resize(); render()');
  assert.ok(g.drawn.includes('SET THE FIRST SCORE'));
  g.game.scores = [{ name: 'ACE', score: 250, agent: 'Reyna' }];
  toAttract(g);
  g.ev('render()');
  assert.ok(g.drawn.includes('BEAT 250 POINTS'));
  assert.ok(Math.abs(g.ev('W / H') - 390 / 844) < 0.001);
  const tap = (x, y) => g.down(x, y, { kind: 'touch' });
  tap(195, 555);
  assert.equal(g.game.screen, 'title');
  tap(72, 397);
  assert.equal(g.game.selected, 4);
  tap(195, 555);
  assert.equal(g.game.screen, 'name');
  tap(54, 274);
  assert.equal(g.game.draft, 'A');
  tap(195, 596);
  assert.equal(g.game.draft, '');
  g.ev('window.innerWidth = 960; window.innerHeight = 600; resize()');
  tap(210, 255);
  assert.equal(g.game.draft, 'A');
  tap(480, 495);
  assert.equal(g.game.screen, 'play');
});
