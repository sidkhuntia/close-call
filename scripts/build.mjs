// Builds the single-file game: index.html with every asset and font inlined.
// Usage: node scripts/build.mjs
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { webp: 'image/webp', png: 'image/png', woff2: 'font/woff2', mp3: 'audio/mpeg' };

const dataUri = (path) => `data:${MIME[path.split('.').pop()]};base64,${readFileSync(join(ROOT, path)).toString('base64')}`;

function inline(value) {
  if (typeof value === 'string') return value.startsWith('assets/') ? dataUri(value) : value;
  if (Array.isArray(value)) return value.map(inline);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, inline(v)]));
  return value;
}

const FONTS = [['Anton', 400, 'anton'], ['Barlow', 500, 'barlow-500'], ['Barlow', 700, 'barlow-700']];
const fontCss = FONTS.map(([family, weight, file]) =>
  `  @font-face { font-family: '${family}'; font-weight: ${weight}; font-style: normal; font-display: block; src: url(${dataUri(`assets/fonts/${file}.woff2`)}) format('woff2'); }`,
).join('\n');

const manifest = inline(JSON.parse(readFileSync(join(ROOT, 'assets/manifest.json'), 'utf8')));
const sfxDir = join(ROOT, 'assets/sfx');
manifest.sfx = existsSync(sfxDir)
  ? Object.fromEntries(readdirSync(sfxDir).filter((f) => f.endsWith('.mp3')).map((f) => [f.slice(0, -4), dataUri(`assets/sfx/${f}`)]))
  : {};
const jsDir = join(ROOT, 'src/js');
const script = readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort().map((f) => readFileSync(join(jsDir, f), 'utf8')).join('\n');

const html = readFileSync(join(ROOT, 'src/template.html'), 'utf8')
  .replace('/*@FONTS@*/', () => fontCss)
  .replace('/*@MANIFEST@*/', () => JSON.stringify(manifest))
  .replace('/*@SCRIPT@*/', () => script);
const leaderboardHtml = readFileSync(join(ROOT, 'src/leaderboard.html'), 'utf8')
  .replace('/assets/fonts/anton.woff2', () => dataUri('assets/fonts/anton.woff2'))
  .replace('/assets/fonts/barlow-500.woff2', () => dataUri('assets/fonts/barlow-500.woff2'))
  .replace('/assets/fonts/barlow-700.woff2', () => dataUri('assets/fonts/barlow-700.woff2'));

writeFileSync(join(ROOT, 'index.html'), html);
writeFileSync(join(ROOT, 'leaderboard.html'), leaderboardHtml);
console.log(`index.html: ${(html.length / 1024 / 1024).toFixed(2)} MB`);
console.log(`leaderboard.html: ${(leaderboardHtml.length / 1024).toFixed(0)} KB`);
