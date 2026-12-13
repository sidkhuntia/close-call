// ============================================================ audio
// Cues play recorded files from assets/sfx/<cue>.<n>.mp3 (a random variant each time); cues without files use the synth.
const MUTE_KEY = 'closecall.muted';
const audio = { ctx: null, out: null, noise: null, buffers: {}, last: {}, muted: localStorage.getItem(MUTE_KEY) === '1' };
const FILE_VOL = { click: 0.35, pick: 0.4, graze: 0.5, knife: 0.45, orb: 0.6, knivesCharge: 0.5, start: 0.6, wallWarn: 0.7, ignite: 0.6 };
const THUMP = { railFire: 90, blast: 110, droneDown: 100 };
const SFX_GAP = { graze: 0.06, blast: 0.05, railCharge: 0.1, railFire: 0.05, pew: 0.07, knife: 0.04, throw: 0.08 };

function unlockAudio() {
  if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const a = audio.ctx = new AC();
  const comp = a.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 6;
  audio.out = a.createGain();
  audio.out.gain.value = audio.muted ? 0 : 0.7;
  audio.out.connect(comp).connect(a.destination);
  audio.noise = makeNoise(a);
  decodeFiles(a);
}

function makeNoise(a) {
  const buf = a.createBuffer(1, a.sampleRate, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function decodeFiles(a) {
  for (const [file, uri] of Object.entries(MANIFEST.sfx || {})) {
    const name = file.split('.')[0];
    fetch(uri).then((r) => r.arrayBuffer()).then((b) => a.decodeAudioData(b))
      .then((buf) => { (audio.buffers[name] = audio.buffers[name] || []).push(buf); })
      .catch(() => {});
  }
}

function toggleMute() {
  audio.muted = !audio.muted;
  try { localStorage.setItem(MUTE_KEY, audio.muted ? '1' : '0'); } catch (e) { /* storage unavailable */ }
  if (audio.out) audio.out.gain.setTargetAtTime(audio.muted ? 0 : 0.7, audio.ctx.currentTime, 0.02);
  if (!audio.muted) sfx('click');
}

function envelope(g, t, vol, dur, attack = 0.005) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function tone(freq, dur, { type = 'sine', vol = 0.2, to = null, delay = 0, attack } = {}) {
  const a = audio.ctx, t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  envelope(g, t, vol, dur, attack);
  o.connect(g).connect(audio.out);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise(dur, { vol = 0.2, filter = 'lowpass', freq = 1200, to = null, q = 1, delay = 0, attack } = {}) {
  const a = audio.ctx, t = a.currentTime + delay;
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = audio.noise; src.loop = true;
  f.type = filter; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  envelope(g, t, vol, dur, attack);
  src.connect(f).connect(g).connect(audio.out);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
}

const arp = (notes, step, opts) => notes.forEach((n, i) => tone(n, step * 1.6, { ...opts, delay: i * step }));

const SYNTH = {
  click: () => tone(1200, 0.05, { type: 'square', vol: 0.06 }),
  pick: () => { tone(520, 0.08, { type: 'triangle', vol: 0.14, to: 780 }); tone(1560, 0.06, { type: 'sine', vol: 0.05, delay: 0.05 }); },
  start: () => { tone(180, 0.45, { type: 'sawtooth', vol: 0.08, to: 900 }); noise(0.5, { vol: 0.12, filter: 'bandpass', freq: 400, to: 4000, q: 2 }); tone(60, 0.5, { vol: 0.35, to: 40 }); },
  railCharge: (o) => { tone(240, o.dur, { type: 'sine', vol: 0.05, to: 1100, attack: o.dur * 0.8 }); noise(o.dur, { vol: 0.025, filter: 'bandpass', freq: 800, to: 5000, q: 6, attack: o.dur * 0.8 }); },
  railFire: () => { noise(0.35, { vol: 0.3, filter: 'highpass', freq: 3000, to: 600 }); tone(1600, 0.28, { type: 'square', vol: 0.07, to: 180 }); tone(90, 0.3, { vol: 0.4, to: 40 }); },
  throw: () => noise(0.25, { vol: 0.08, filter: 'bandpass', freq: 700, to: 2600, q: 3 }),
  blast: () => { tone(140, 0.32, { vol: 0.45, to: 38 }); noise(0.35, { vol: 0.3, freq: 1400, to: 200 }); for (let i = 0; i < 5; i++) tone(rand(500, 1300), 0.04, { type: 'triangle', vol: 0.06, delay: 0.05 + i * 0.035 }); },
  ignite: () => { noise(0.7, { vol: 0.28, freq: 500, to: 3000, attack: 0.08 }); tone(70, 0.5, { vol: 0.3, to: 45 }); for (let i = 0; i < 6; i++) noise(0.03, { vol: 0.12, filter: 'highpass', freq: 2500, delay: 0.15 + Math.random() * 0.5 }); },
  droneWarn: () => { tone(990, 0.07, { type: 'square', vol: 0.07 }); tone(990, 0.07, { type: 'square', vol: 0.07, delay: 0.14 }); },
  droneDown: () => { noise(0.45, { vol: 0.32, freq: 2200, to: 150 }); tone(900, 0.35, { type: 'sawtooth', vol: 0.1, to: 90 }); arp([880, 1320], 0.06, { type: 'triangle', vol: 0.08 }); },
  wallWarn: () => { noise(1.4, { vol: 0.16, filter: 'bandpass', freq: 300, to: 1400, q: 0.8, attack: 0.6 }); tone(70, 1.4, { vol: 0.18, attack: 0.6 }); },
  knivesCharge: () => arp([1760, 2349, 2794], 0.07, { type: 'triangle', vol: 0.05 }),
  knife: () => { noise(0.09, { vol: 0.14, filter: 'highpass', freq: 4000 }); tone(2600, 0.08, { type: 'sine', vol: 0.05, to: 1300 }); },
  pew: () => tone(700, 0.06, { type: 'square', vol: 0.025, to: 350 }),
  graze: (o) => tone(880 * Math.pow(1.12, (o.m || 1) - 1), 0.09, { type: 'triangle', vol: 0.12, to: 1320 * Math.pow(1.12, (o.m || 1) - 1) }),
  orb: () => arp([660, 990, 1320], 0.05, { type: 'triangle', vol: 0.1 }),
  hurt: () => { tone(220, 0.32, { type: 'square', vol: 0.18, to: 55 }); noise(0.25, { vol: 0.25, freq: 900 }); },
  round: () => arp([523, 659, 784, 1047], 0.08, { type: 'triangle', vol: 0.12 }),
  defeat: () => arp([392, 330, 262, 196], 0.18, { type: 'sawtooth', vol: 0.06 }),
};

function sfx(name, opts = {}) {
  const a = audio.ctx;
  if (!a || audio.muted || a.state !== 'running') return;
  const now = a.currentTime;
  if (now - (audio.last[name] || -1) < (SFX_GAP[name] || 0)) return;
  audio.last[name] = now;
  const bufs = audio.buffers[name];
  if (bufs && bufs.length) {
    const src = a.createBufferSource(), g = a.createGain();
    src.buffer = pick(bufs);
    g.gain.value = FILE_VOL[name] || 0.8;
    src.playbackRate.value = (opts.rate || 1) * rand(0.95, 1.05);
    src.connect(g).connect(audio.out);
    src.start();
    if (THUMP[name]) tone(THUMP[name], 0.3, { vol: 0.35, to: 38 });
    return;
  }
  if (SYNTH[name]) SYNTH[name](opts);
}
