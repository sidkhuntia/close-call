// ============================================================ constants
let W = 960, H = 600;
const STEP = 1 / 60, TAU = Math.PI * 2;
const CORE_R = 5, GRAZE_R = 22, INVULN_TIME = 1.2, NAME_MAX = 12;
const C = {
  red: '#ff4655', cream: '#ece8e1', teal: '#3ee6c1', amber: '#f5a524',
  slate: '#0f1923', ink: '#0a1119', mute: 'rgba(236,232,225,.62)', dim: 'rgba(236,232,225,.3)',
};
const FX = {
  hot: '#ff8a8f', white: '#fff3f0', flame: ['#ff4655', '#ff7b3d'],
  fury: '#8fdcff', furyGlow: '#2f7bff', tide: '#6fd8ff', foam: '#e6f8ff', raze: '#ff8a2a', razeHot: '#ffc27a',
};
const DISPLAY = '"Anton", Impact, "Arial Narrow", sans-serif';
const BODY = '"Barlow", system-ui, -apple-system, sans-serif';
const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);
const DEBUG = {
  round: Math.max(1, parseInt(params.get('round'), 10) || 1),
  god: params.has('god'),
  autoplay: params.has('autoplay'),
};

// ============================================================ helpers
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const angDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
const hexRgb = (h) => {
  const n = parseInt(h.replace('#', '').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgba = (h, a) => `rgba(${hexRgb(h).join(',')},${a})`;
const fmt = (n) => Math.floor(n).toLocaleString('en-US');
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const titleCase = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s);

function rectDist(px, py, x0, y0, x1, y1) {
  const dx = Math.max(x0 - px, 0, px - x1);
  const dy = Math.max(y0 - py, 0, py - y1);
  return Math.hypot(dx, dy);
}
function rayDist(px, py, ox, oy, dx, dy) {
  const s = (px - ox) * dx + (py - oy) * dy;
  if (s < 0) return Math.hypot(px - ox, py - oy);
  return Math.abs((px - ox) * dy - (py - oy) * dx);
}
function borderExit(x, y, dx, dy) {
  const tx = dx > 0 ? (W - x) / dx : dx < 0 ? -x / dx : Infinity;
  const ty = dy > 0 ? (H - y) / dy : dy < 0 ? -y / dy : Infinity;
  return Math.min(tx, ty);
}
function edgePoint(side = Math.floor(Math.random() * 4)) {
  if (side === 0) return { x: rand(90, W - 90), y: 0, nx: 0, ny: 1 };
  if (side === 1) return { x: W, y: rand(90, H - 90), nx: -1, ny: 0 };
  if (side === 2) return { x: rand(90, W - 90), y: H, nx: 0, ny: -1 };
  return { x: 0, y: rand(90, H - 90), nx: 1, ny: 0 };
}
function edgeNormal(x, y) {
  const d = [[x, 1, 0], [W - x, -1, 0], [y, 0, 1], [H - y, 0, -1]].sort((a, b) => a[0] - b[0])[0];
  return { nx: d[1], ny: d[2] };
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const floor = { canvas: document.createElement('canvas'), dirty: true };

// ============================================================ assets
const images = new Map();

function img(src) {
  if (!src) return null;
  if (!images.has(src)) {
    const i = new Image();
    i.src = src;
    images.set(src, i);
  }
  return images.get(src);
}
const ready = (i) => !!i && i.complete && i.naturalWidth > 0;

const ROSTER = MANIFEST.roster.map((a) => ({ name: a.name, role: a.role, icon: img(a.icon), token: img(a.token) }));
const CASTERS = Object.fromEntries(Object.entries(MANIFEST.casters).map(([kind, c]) => [kind, {
  agent: c.agent, ability: c.ability, token: img(c.token), feed: img(c.feed), icon: img(c.icon),
}]));
const RANKS = MANIFEST.ranks.map((r) => ({ name: titleCase(r.name), icon: img(r.icon) }));

// ============================================================ sprite cache
const sprites = new Map();

function sprite(key, size, draw) {
  let s = sprites.get(key);
  if (!s) {
    s = document.createElement('canvas');
    s.width = s.height = size * 2;
    const g = s.getContext('2d');
    g.scale(2, 2);
    draw(g, size);
    sprites.set(key, s);
  }
  return s;
}

function glowSprite(color, r) {
  return sprite(`glow${color}${r}`, r * 2, (g, size) => {
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, rgba(color, 0.9));
    gr.addColorStop(0.3, rgba(color, 0.4));
    gr.addColorStop(1, rgba(color, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
  });
}

const drawSprite = (s, x, y, size) => ctx.drawImage(s, x - size / 2, y - size / 2, size, size);
