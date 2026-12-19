import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { createServer } from './serve.mjs';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
let dataDir;
let dataFile;
let server;
let baseUrl;
const now = new Date(2026, 11, 13, 23, 30);
const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');

async function runGeneratedGame(booth, initialScores) {
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'generated game script should exist');
  const storage = new Map(initialScores ? [['closecall.scores.v3', initialScores]] : []);
  const requests = [];
  const canvas = { style: {}, getContext: () => ({}), addEventListener() {} };
  const nameInput = { addEventListener() {}, blur() {} };
  const window = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    devicePixelRatio: 1,
    innerWidth: 960,
    innerHeight: 600,
  };
  const document = {
    getElementById: (id) => id === 'game' ? canvas : nameInput,
    createElement: () => ({ getContext: () => ({}) }),
    querySelector: () => ({ content: booth ? 'true' : 'false' }),
    fonts: { load: () => Promise.resolve() },
    addEventListener() {},
    hidden: false,
  };
  const context = {
    window,
    document,
    location: { search: '?autoplay' },
    localStorage: {
      getItem: (key) => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
    },
    URLSearchParams,
    fetch: (url, options) => { requests.push({ url, options }); return Promise.resolve({ ok: true }); },
    requestAnimationFrame() {},
    matchMedia: () => ({ matches: false }),
    Image: class { set src(value) { this.source = value; } },
  };
  runInNewContext(script, context);
  return { game: window.__dbg.game, startRun: window.__dbg.startRun, update: window.__dbg.update, storage, requests };
}

async function runLeaderboard(booth, initialScores) {
  const html = await readFile(join(ROOT, 'leaderboard.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'generated leaderboard script should exist');
  const storage = new Map();
  if (initialScores !== undefined) storage.set('closecall.scores.v3', initialScores);
  const requests = [];
  const listeners = new Map();
  const intervals = [];
  const makeElement = () => ({
    children: [],
    append(...children) { this.children.push(...children); },
  });
  const list = makeElement();
  list.replaceChildren = (fragment) => { list.children = fragment.children; };
  const dateLabel = { textContent: '' };
  const statusLabel = { textContent: '' };
  const document = {
    getElementById: (id) => ({ scores: list, date: dateLabel, status: statusLabel })[id],
    querySelector: () => ({ content: booth ? 'true' : 'false' }),
    createElement: makeElement,
    createDocumentFragment: makeElement,
  };
  const window = {
    addEventListener: (type, callback) => listeners.set(type, callback),
    setInterval: (callback, delay) => intervals.push({ callback, delay }),
  };
  runInNewContext(script, {
    document,
    window,
    localStorage: { getItem: (key) => storage.get(key) || null },
    fetch: (...args) => { requests.push(args); return Promise.resolve({ ok: true, json: async () => ({ date: today, scores: [] }) }); },
  });
  return {
    storage,
    requests,
    intervals,
    statusLabel,
    dateLabel,
    list,
    displayedNames: () => list.children.map((row) => row.children[1].textContent),
    onStorage: listeners.get('storage'),
  };
}

function finishDebugRun(game, update, name, score) {
  game.run.name = name;
  game.run.score = score;
  game.run.dying = 0.001;
  update(0.01);
}

async function startServer() {
  server = createServer({ dataFile, now: () => new Date(now) });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

async function stopServer() {
  if (!server?.listening) return;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  server = null;
}

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'close-call-serve-test-'));
  dataFile = join(dataDir, 'scores.json');
  await startServer();
});

afterEach(async () => {
  await stopServer();
  await rm(dataDir, { recursive: true, force: true });
});

test('keeps standalone scoring local and booth posting disabled', async () => {
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  const leaderboard = await readFile(join(ROOT, 'leaderboard.html'), 'utf8');
  assert.match(html, /name="close-call-booth" content="false"/);
  assert.doesNotMatch(html, /name="close-call-booth" content="true"/);
  assert.match(html, /localStorage\.setItem\(SCORE_KEY, JSON\.stringify\(game\.scores\)\)/);
  assert.match(html, /href="\/leaderboard\.html" target="_blank"/);
  assert.match(leaderboard, /name="close-call-booth" content="false"/);
  assert.match(leaderboard, /data:font\/woff2;base64,/);
});

test('public leaderboard reads this browser’s all-time top five and follows storage changes', async () => {
  const saved = [
    { name: 'ALPHA', score: 100, date: '2021-01-01' },
    { name: 'BRAVO', score: 900, date: '2021-01-02' },
    { name: 'CHARLIE', score: 400, date: '2021-01-03' },
    { name: 'DELTA', score: 300, date: '2021-01-04' },
    { name: 'ECHO', score: 200, date: '2021-01-05' },
    { name: 'FOXTROT', score: 500, date: '2021-01-06' },
  ];
  const page = await runLeaderboard(false, JSON.stringify(saved));
  assert.equal(page.list.className, '');
  assert.deepEqual(page.displayedNames(), ['BRAVO', 'FOXTROT', 'CHARLIE', 'DELTA', 'ECHO']);
  assert.match(page.dateLabel.textContent, /all-time/);
  assert.equal(page.requests.length, 0);
  assert.equal(page.intervals.length, 0);

  page.storage.set('closecall.scores.v3', JSON.stringify([{ name: 'GOLF', score: 1000 }]));
  page.onStorage({ key: 'closecall.scores.v3' });
  assert.equal(page.list.className, 'is-sparse');
  assert.match(page.list.children[1].className, /open/);
  assert.deepEqual(page.displayedNames(), ['GOLF', '—', '—', '—', '—']);

  page.storage.clear();
  page.onStorage({ key: null });
  assert.equal(page.list.className, 'is-empty');
  assert.deepEqual(page.displayedNames(), ['—', '—', '—', '—', '—']);
});

test('public leaderboard handles malformed local scores without requesting the booth API', async () => {
  const page = await runLeaderboard(false, '{not json');
  assert.deepEqual(page.displayedNames(), ['—', '—', '—', '—', '—']);
  assert.equal(page.list.className, 'is-unknown');
  assert.doesNotMatch(page.list.children[0].className, /open/);
  assert.match(page.statusLabel.textContent, /Could not read/);
  assert.equal(page.requests.length, 0);
});

test('booth leaderboard polls the booth API and schedules automatic refreshes', async () => {
  const page = await runLeaderboard(true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(page.requests.length, 1);
  assert.equal(page.requests[0][0], '/api/scores');
  assert.equal(page.requests[0][1].cache, 'no-store');
  assert.deepEqual(page.intervals.map(({ delay }) => delay), [3000]);
});

test('completes two standalone runs into localStorage without posting', async () => {
  const { game, startRun, update, storage, requests } = await runGeneratedGame(false);
  finishDebugRun(game, update, 'ALPHA', 321);
  startRun();
  finishDebugRun(game, update, 'BRAVO', 456);

  assert.deepEqual(JSON.parse(storage.get('closecall.scores.v3')).map(({ name, score }) => ({ name, score })), [
    { name: 'BRAVO', score: 456 },
    { name: 'ALPHA', score: 321 },
  ]);
  assert.equal(requests.length, 0);
});

test('posts each completed booth run once after local scoring', async () => {
  const { game, startRun, update, storage, requests } = await runGeneratedGame(true);
  finishDebugRun(game, update, 'ALPHA', 321);
  startRun();
  finishDebugRun(game, update, 'BRAVO', 456);

  assert.equal(requests.length, 2);
  assert.deepEqual(requests.map(({ url, options }) => [url, JSON.parse(options.body)]), [
    ['/api/scores', { name: 'ALPHA', score: 321 }],
    ['/api/scores', { name: 'BRAVO', score: 456 }],
  ]);
  assert.equal(JSON.parse(storage.get('closecall.scores.v3')).length, 2);
});

test('serves the booth game, scoreboard, and local font assets', async () => {
  const game = await fetch(`${baseUrl}/`);
  assert.equal(game.status, 200);
  assert.match(await game.text(), /name="close-call-booth" content="true"/);

  const leaderboard = await fetch(`${baseUrl}/leaderboard.html`);
  assert.equal(leaderboard.status, 200);
  const leaderboardHtml = await leaderboard.text();
  assert.match(leaderboardHtml, /name="close-call-booth" content="true"/);
  assert.match(leaderboardHtml, /Today's top five|High <span>/);

  const font = await fetch(`${baseUrl}/assets/fonts/anton.woff2`);
  assert.equal(font.status, 200);
  assert.match(font.headers.get('content-type'), /font\/woff2/);
});

test('shows each of two consecutive score submissions on the second-screen endpoint', async () => {
  for (const [name, score] of [['FIRST', 120], ['SECOND', 250]]) {
    const posted = await fetch(`${baseUrl}/api/scores`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, score }),
    });
    assert.equal(posted.status, 201);

    const leaderboard = await fetch(`${baseUrl}/api/scores`);
    const result = await leaderboard.json();
    assert.deepEqual(result.scores.map((entry) => entry.name), name === 'FIRST' ? ['FIRST'] : ['SECOND', 'FIRST']);
    assert.equal(result.date, today);
  }
});

test('validates posts and returns today’s top five in score order', async () => {
  await assert.rejects(readFile(dataFile));
  await writeFile(dataFile, JSON.stringify([{ name: 'YESTERDAY', score: 900, date: '2026-12-12' }]));
  for (const payload of [
    { name: 'lowercase', score: 100 },
    { name: 'VALID', score: 0 },
    { name: 'VALID', score: 1.5 },
    { name: 'TOO_LONG_NAME_123', score: 10 },
    { name: 'VALID', score: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    const response = await fetch(`${baseUrl}/api/scores`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    });
    assert.equal(response.status, 400, JSON.stringify(payload));
  }

  for (const [name, score] of [['ALPHA', 120], ['BRAVO', 400], ['CHARLIE', 250], ['DELTA', 75], ['ECHO', 300], ['FOXTROT', 50]]) {
    const response = await fetch(`${baseUrl}/api/scores`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, score, date: '1900-01-01' }),
    });
    assert.equal(response.status, 201);
  }

  const response = await fetch(`${baseUrl}/api/scores`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    date: today,
    scores: [
      { name: 'BRAVO', score: 400, date: today },
      { name: 'ECHO', score: 300, date: today },
      { name: 'CHARLIE', score: 250, date: today },
      { name: 'ALPHA', score: 120, date: today },
      { name: 'DELTA', score: 75, date: today },
    ],
  });
  assert.equal(JSON.parse(await readFile(dataFile, 'utf8')).length, 7);
});

test('keeps one row per name holding that name\u2019s best score', async () => {
  const { game, startRun, update, storage } = await runGeneratedGame(false);
  const saved = () => JSON.parse(storage.get('closecall.scores.v3')).map(({ name, score }) => ({ name, score }));
  finishDebugRun(game, update, 'REYNA', 171);
  startRun();
  finishDebugRun(game, update, 'REYNA', 1176);
  assert.deepEqual(saved(), [{ name: 'REYNA', score: 1176 }]);
  assert.equal(game.over.best, true);
  assert.equal(game.over.place, 0);
  startRun();
  finishDebugRun(game, update, 'REYNA', 500);
  assert.deepEqual(saved(), [{ name: 'REYNA', score: 1176 }]);
  assert.equal(game.scores.length, 1);
  assert.equal(game.over.best, false);
  assert.equal(game.over.row, game.scores[0]);
});

test('collapses duplicate names saved by an older version on load', async () => {
  const { game } = await runGeneratedGame(false, JSON.stringify([
    { name: 'REYNA', score: 1176 }, { name: 'SAGE', score: 600 }, { name: 'REYNA', score: 171 },
  ]));
  assert.deepEqual(JSON.parse(JSON.stringify(game.scores.map(({ name, score }) => ({ name, score })))), [
    { name: 'REYNA', score: 1176 }, { name: 'SAGE', score: 600 },
  ]);
});

test('public leaderboard collapses duplicate names to their best score', async () => {
  const page = await runLeaderboard(false, JSON.stringify([
    { name: 'REYNA', score: 171 }, { name: 'SAGE', score: 600 }, { name: 'REYNA', score: 1176 },
  ]));
  assert.deepEqual(page.displayedNames(), ['REYNA', 'SAGE', '—', '—', '—']);
});

test('booth endpoint returns one row per name with its best score', async () => {
  for (const [name, score] of [['REYNA', 171], ['SAGE', 600], ['REYNA', 1176], ['REYNA', 300]]) {
    await fetch(`${baseUrl}/api/scores`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, score }),
    });
  }
  const { scores } = await (await fetch(`${baseUrl}/api/scores`)).json();
  assert.deepEqual(scores.map(({ name, score }) => ({ name, score })), [
    { name: 'REYNA', score: 1176 }, { name: 'SAGE', score: 600 },
  ]);
  assert.equal(JSON.parse(await readFile(dataFile, 'utf8')).length, 4);
});

test('preserves scores across a server restart and filters earlier dates', async () => {
  const post = await fetch(`${baseUrl}/api/scores`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'PERSIST', score: 700 }),
  });
  assert.equal(post.status, 201);
  await stopServer();
  await startServer();

  const response = await fetch(`${baseUrl}/api/scores`);
  assert.deepEqual(await response.json(), {
    date: today,
    scores: [{ name: 'PERSIST', score: 700, date: today }],
  });
});

test('rejects malformed requests and unknown routes', async () => {
  const malformed = await fetch(`${baseUrl}/api/scores`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
  });
  assert.equal(malformed.status, 400);

  const unknown = await fetch(`${baseUrl}/missing`);
  assert.equal(unknown.status, 404);
});