// Loads the game straight from src/js (no build) into a node:vm context with just enough DOM, canvas and
// Web Audio fakes to drive update(), input handlers and render(). The game runs unwrapped, so its top-level
// const/let bindings stay reachable through ev().
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const STEP = 1 / 60;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Any canvas call is accepted; measureText and gradients return usable values.
function makeCtx(drawn = []) {
  const handler = {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'fillText') return (s) => { drawn.push(String(s)); };
      if (prop === 'measureText') return (s) => ({ width: String(s).length * 10 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set(target, prop, value) { target[prop] = value; return true; },
  };
  return new Proxy({}, handler);
}

function makeParam() {
  const p = { value: 0, calls: 0 };
  for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime']) {
    p[m] = () => { p.calls++; return p; };
  }
  return p;
}

function makeNode(extra = {}) {
  const node = { connect: (next) => next, start() {}, stop() {}, ...extra };
  return node;
}

export function makeAudioContext() {
  const stats = { oscillators: 0, sources: 0 };
  class FakeAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.destination = makeNode();
      this.stats = stats;
      FakeAudioContext.last = this;
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    decodeAudioData() { return Promise.reject(new Error('no files in tests')); }
    createDynamicsCompressor() { return makeNode({ threshold: makeParam(), ratio: makeParam() }); }
    createGain() { return makeNode({ gain: makeParam() }); }
    createBiquadFilter() { return makeNode({ frequency: makeParam(), Q: makeParam(), type: '' }); }
    createStereoPanner() { return makeNode({ pan: makeParam() }); }
    createOscillator() { stats.oscillators++; return makeNode({ frequency: makeParam(), type: '' }); }
    createBufferSource() { stats.sources++; return makeNode({ playbackRate: makeParam(), loop: false }); }
    createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  }
  return { FakeAudioContext, stats };
}

export function loadGame({ booth = false, scores, seed = 1, fine = true, protocol = 'http:' } = {}) {
  const dir = join(ROOT, 'src/js');
  const files = readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
  const manifest = JSON.parse(readFileSync(join(ROOT, 'assets/manifest.json'), 'utf8'));
  manifest.sfx = {};
  const source = `'use strict';\nconst MANIFEST = ${JSON.stringify(manifest)};\n${files.map((f) => readFileSync(join(dir, f), 'utf8')).join('\n')}`;

  const storage = new Map(scores !== undefined ? [['closecall.scores.v3', scores]] : []);
  const requests = [];
  const drawn = [];
  const listeners = { window: {}, canvas: {}, document: {}, nameInput: {} };
  const on = (bucket) => (type, fn) => { (listeners[bucket][type] = listeners[bucket][type] || []).push(fn); };
  const { FakeAudioContext, stats } = makeAudioContext();

  const canvas = {
    style: {}, width: 960, height: 600,
    getContext: () => makeCtx(drawn),
    addEventListener: on('canvas'),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }),
    setPointerCapture() {},
  };
  const nameInput = { value: '', addEventListener: on('nameInput'), blur() {}, focus() {} };
  const leaderboardLink = { hidden: true, style: {} };
  const document = {
    getElementById: (id) => ({ game: canvas, 'name-input': nameInput, 'leaderboard-link': leaderboardLink })[id],
    createElement: () => ({ width: 0, height: 0, getContext: () => makeCtx() }),
    querySelector: () => ({ content: booth ? 'true' : 'false' }),
    fonts: { load: () => Promise.resolve() },
    addEventListener: on('document'),
    activeElement: null,
    hidden: false,
  };
  const window = {
    matchMedia: (q) => ({ matches: /pointer: fine/.test(q) ? fine : false }),
    addEventListener: on('window'),
    devicePixelRatio: 1, innerWidth: 960, innerHeight: 600,
    AudioContext: FakeAudioContext,
  };
  const context = createContext({
    window, document,
    location: { search: '', protocol },
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, v) },
    URLSearchParams,
    fetch: (url, options) => { requests.push({ url, options }); return Promise.resolve({ ok: true }); },
    requestAnimationFrame() {},
    matchMedia: window.matchMedia,
    Image: class { set src(v) { this.source = v; } },
  });
  const rng = mulberry32(seed);
  context.__rng = rng;
  runInContext('Math.random = __rng;', context);
  runInContext(source, context, { filename: 'game-src.js' });

  const ev = (code) => runInContext(code, context);
  const fire = (bucket, type, event) => { for (const fn of listeners[bucket][type] || []) fn(event); };
  const pointer = (type, x, y, { kind = 'mouse', buttons = 0 } = {}) => ({
    clientX: x, clientY: y, pointerId: 1, pointerType: kind, buttons, preventDefault() {},
  });
  const api = {
    context, ev, drawn, storage, requests, stats, leaderboardLink, window, stepSeconds: STEP,
    get game() { return ev('game'); },
    tick(seconds) { for (let i = 0, n = Math.round(seconds / STEP); i < n; i++) context.update(STEP); },
    move(x, y, opts) { fire('canvas', 'pointermove', pointer('pointermove', x, y, opts)); },
    down(x, y, opts) { fire('canvas', 'pointerdown', pointer('pointerdown', x, y, { buttons: 1, ...opts })); },
    key(key, extra = {}) { fire('window', 'keydown', { key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {}, ...extra }); },
    unlock() { context.unlockAudio(); },
    // Record every synth cue by name (no mp3 buffers are decoded in tests, so cues always take the synth path).
    spyCues() {
      ev(`globalThis.__cues = []; for (const k of Object.keys(SYNTH)) { const f = SYNTH[k]; SYNTH[k] = (o) => { __cues.push({ name: k, o }); return f(o); }; }`);
      return context.__cues;
    },
  };
  return api;
}
