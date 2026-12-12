// Downloads Valorant API art into assets/ as resized WebP, plus assets/manifest.json.
// Usage: node scripts/fetch-assets.mjs   (needs ImageMagick `magick` on PATH)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets');
const TMP = join(tmpdir(), 'closecall-assets');
const API = 'https://valorant-api.com/v1';

const ROSTER = ['Reyna', 'Phoenix', 'Sage', 'Omen', 'Killjoy', 'Neon', 'Clove', 'Yoru'];
const CASTERS = {
  rail: ['Sova', "Hunter's Fury"],
  frag: ['Raze', 'Blast Pack'],
  drone: ['Raze', 'Boom Bot'],
  wall: ['Harbor', 'High Tide'],
  fire: ['Brimstone', 'Incendiary'],
  knives: ['Jett', 'Blade Storm'],
};

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const byName = (list, name) => list.find((x) => slug(x.displayName) === slug(name));

async function json(path) {
  const res = await fetch(`${API}/${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()).data;
}

async function save(url, name, resize, quality = 82) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const src = join(TMP, name + '.src');
  writeFileSync(src, Buffer.from(await res.arrayBuffer()));
  const file = `${name}.webp`;
  execFileSync('magick', [src, '-resize', resize, '-strip', '-quality', String(quality), '-define', 'webp:alpha-quality=90', join(OUT, file)]);
  return `assets/${file}`;
}

const hex = (c) => '#' + String(c || '').slice(0, 6);

async function rosterAgent(a) {
  const s = slug(a.displayName);
  return {
    name: a.displayName,
    role: a.role?.displayName || 'Agent',
    colors: (a.backgroundGradientColors || []).map(hex),
    icon: await save(a.displayIcon, `agent-${s}-icon`, '160x160'),
    token: await save(a.minimapPortrait, `agent-${s}-token`, '64x64'),
  };
}

async function caster(agents, kind, [agentName, abilityName]) {
  const a = byName(agents, agentName);
  const ab = a.abilities.find((x) => slug(x.displayName) === slug(abilityName));
  const s = slug(a.displayName);
  return {
    kind,
    agent: a.displayName,
    ability: ab.displayName,
    token: await save(a.minimapPortrait, `agent-${s}-token`, '64x64'),
    feed: await save(a.killfeedPortrait, `agent-${s}-feed`, '128x64'),
    icon: await save(ab.displayIcon, `ability-${slug(ab.displayName)}`, '96x96'),
  };
}

async function ranks() {
  const sets = await json('competitivetiers');
  const tiers = sets[sets.length - 1].tiers.filter((t) => t.largeIcon && t.tier >= 3);
  const out = [];
  for (const t of tiers) {
    out.push({ tier: t.tier, name: t.tierName, color: hex(t.color), icon: await save(t.largeIcon, `rank-${t.tier}`, '128x128') });
  }
  return out;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  for (const f of readdirSync(OUT)) if (f.endsWith('.webp')) rmSync(join(OUT, f));
  mkdirSync(TMP, { recursive: true });
  const agents = await json('agents?isPlayableCharacter=true');
  const manifest = { roster: [], casters: {}, ranks: [] };
  for (const name of ROSTER) manifest.roster.push(await rosterAgent(byName(agents, name)));
  for (const [kind, pair] of Object.entries(CASTERS)) manifest.casters[kind] = await caster(agents, kind, pair);
  manifest.ranks = await ranks();
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  rmSync(TMP, { recursive: true, force: true });
  console.log(`saved ${manifest.roster.length} agents, ${Object.keys(manifest.casters).length} casters, ${manifest.ranks.length} ranks`);
}

main().catch((e) => { console.error(e); process.exit(1); });
