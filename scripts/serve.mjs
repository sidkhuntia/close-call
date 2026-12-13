import { randomUUID } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_DATA_FILE = join(ROOT, '.close-call-scores.json');
const BODY_LIMIT = 1024;
const BOOTH_MARKER = '<meta name="close-call-booth" content="false">';
const BOOTH_ENABLED_MARKER = '<meta name="close-call-booth" content="true">';
const NAME_PATTERN = /^[A-Z0-9]{1,12}$/;
const FONT_FILES = new Map([
  ['/assets/fonts/anton.woff2', 'font/woff2'],
  ['/assets/fonts/barlow-500.woff2', 'font/woff2'],
  ['/assets/fonts/barlow-700.woff2', 'font/woff2'],
]);

function localDate(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function jsonResponse(response, status, value) {
  response.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

function errorWithStatus(status, message) {
  return Object.assign(new Error(message), { status });
}

async function readJson(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > BODY_LIMIT) throw errorWithStatus(413, 'Request body is too large');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw errorWithStatus(400, 'Request body must be valid JSON');
  }
}

async function readScores(dataFile) {
  let content;
  try {
    content = await readFile(dataFile, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const scores = JSON.parse(content);
  if (!Array.isArray(scores)) throw new Error('Score data must be an array');
  return scores.filter((entry) => entry
    && typeof entry.name === 'string'
    && NAME_PATTERN.test(entry.name)
    && Number.isSafeInteger(entry.score)
    && entry.score > 0
    && typeof entry.date === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(entry.date))
    .map(({ name, score, date }) => ({ name, score, date }));
}

async function writeScores(dataFile, scores) {
  await mkdir(dirname(dataFile), { recursive: true });
  const temporaryFile = `${dataFile}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryFile, `${JSON.stringify(scores, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    await rename(temporaryFile, dataFile);
  } finally {
    await unlink(temporaryFile).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}

function todayTopFive(scores, date) {
  return scores.filter((entry) => entry.date === date)
    .sort((a, b) => b.score - a.score)
    .filter((entry, i, all) => all.findIndex((other) => other.name.toLowerCase() === entry.name.toLowerCase()) === i)
    .slice(0, 5);
}

export function createServer({ dataFile = DEFAULT_DATA_FILE, now = () => new Date() } = {}) {
  let writeQueue = Promise.resolve();

  async function route(request, response) {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (request.method === 'GET' && url.pathname === '/') {
      const html = await readFile(join(ROOT, 'index.html'), 'utf8');
      if (!html.includes(BOOTH_MARKER)) throw new Error('Generated game is missing its booth marker. Run node scripts/build.mjs.');
      response.writeHead(200, { 'cache-control': 'no-store', 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff' });
      response.end(html.replace(BOOTH_MARKER, BOOTH_ENABLED_MARKER));
      return;
    }

    if (request.method === 'GET' && url.pathname === '/leaderboard.html') {
      const html = await readFile(join(ROOT, 'src/leaderboard.html'), 'utf8');
      if (!html.includes(BOOTH_MARKER)) throw new Error('Leaderboard is missing its booth marker.');
      response.writeHead(200, { 'cache-control': 'no-store', 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff' });
      response.end(html.replace(BOOTH_MARKER, BOOTH_ENABLED_MARKER));
      return;
    }

    if (request.method === 'GET' && FONT_FILES.has(url.pathname)) {
      const font = await readFile(join(ROOT, url.pathname.slice(1)));
      response.writeHead(200, { 'cache-control': 'public, max-age=86400', 'content-type': FONT_FILES.get(url.pathname), 'x-content-type-options': 'nosniff' });
      response.end(font);
      return;
    }

    if (url.pathname === '/api/scores' && request.method === 'GET') {
      await writeQueue;
      const date = localDate(now());
      const scores = todayTopFive(await readScores(dataFile), date);
      jsonResponse(response, 200, { date, scores });
      return;
    }

    if (url.pathname === '/api/scores' && request.method === 'POST') {
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
        jsonResponse(response, 415, { error: 'Content-Type must be application/json' });
        return;
      }
      const body = await readJson(request);
      if (!body || typeof body !== 'object' || Array.isArray(body)
        || typeof body.name !== 'string' || !NAME_PATTERN.test(body.name)
        || !Number.isSafeInteger(body.score) || body.score <= 0) {
        jsonResponse(response, 400, { error: 'Name must use 1–12 uppercase letters or digits and score must be a positive safe integer' });
        return;
      }

      const entry = { name: body.name, score: body.score, date: localDate(now()) };
      const write = writeQueue.then(async () => {
        const scores = await readScores(dataFile);
        scores.push(entry);
        await writeScores(dataFile, scores);
      });
      writeQueue = write.catch(() => {});
      await write;
      jsonResponse(response, 201, { score: entry });
      return;
    }

    jsonResponse(response, 404, { error: 'Not found' });
  }

  return createHttpServer((request, response) => {
    route(request, response).catch((error) => {
      if (response.destroyed) return;
      const status = error.status || 500;
      if (status === 500) console.error(error.message);
      jsonResponse(response, status, { error: status === 500 ? 'Internal server error' : error.message });
    });
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 4173);
  const server = createServer();
  server.once('error', (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log(`Close Call booth server: http://${host}:${server.address().port}/`);
    console.log(`Second screen: http://${host}:${server.address().port}/leaderboard.html`);
  });
}