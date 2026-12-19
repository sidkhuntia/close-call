// ============================================================ audio
// Cues play recorded files from assets/sfx/<cue>.<n>.mp3 (a random variant each time); cues without files use the synth.
const MUTE_KEY = 'closecall.muted';
let storedMute = false;
try { storedMute = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { /* storage blocked: default unmuted */ }
// out = master gain; fx = world cues -> muffle lowpass -> out; dry = UI/hurt/defeat -> out; dest = bus the current cue plays on
const audio = { ctx: null, out: null, fx: null, dry: null, muffle: null, dest: null, noise: null, buffers: {}, last: {}, muted: storedMute };
// Files are mastered to a common level, so these set the mix: hurt loudest, danger, telegraphs, rewards, UI.
const FILE_VOL = {
  hurt: 1.0, defeat: 0.8,
  railFire: 0.8, blast: 0.9, droneDown: 0.9, ignite: 0.75,
  wallWarn: 0.85, knivesCharge: 0.6,
  orb: 0.6, round: 0.7, graze: 0.45, knife: 0.4,
  click: 0.3, pick: 0.4, start: 0.6, pause: 0.4, resume: 0.4,
};
const DRY = new Set(['click', 'pick', 'start', 'pause', 'resume', 'hurt', 'defeat', 'tick', 'go', 'flawless', 'clutch', 'combo', 'highScore', 'topFive']);
const THUMP = { railFire: 90, blast: 110, droneDown: 100 };
const SFX_GAP = { graze: 0.06, blast: 0.05, railCharge: 0.1, railFire: 0.05, pew: 0.07, knife: 0.04, throw: 0.08 };

const MUFFLE_OPEN = 20000;

// Hold a param at its current value before rescheduling, so overlapping ramps never jump.
function holdParam(param, t) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
  else { const v = param.value; param.cancelScheduledValues(t); param.setValueAtTime(v, t); }
}

// Hit: duck the world to a dull thud, then bloom back over ~0.7s.
function muffleHit() {
  const a = audio.ctx;
  if (!a || !audio.fx || attractOn()) return;
  const t = a.currentTime;
  holdParam(audio.muffle.frequency, t); holdParam(audio.fx.gain, t);
  audio.muffle.frequency.setValueAtTime(500, t);
  audio.fx.gain.setValueAtTime(0.55, t);
  audio.muffle.frequency.setTargetAtTime(MUFFLE_OPEN, t + 0.05, 0.25);
  audio.fx.gain.setTargetAtTime(1, t + 0.05, 0.25);
}

// Pause silences world cues (fx bus) without touching UI cues; resume restores them.
function setWorldAudioPaused(paused) {
  const a = audio.ctx;
  if (!a || !audio.fx) return;
  const t = a.currentTime;
  holdParam(audio.fx.gain, t);
  audio.fx.gain.setTargetAtTime(paused ? 0 : 1, t, 0.03);
}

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
  audio.dry = a.createGain();
  audio.dry.connect(audio.out);
  audio.muffle = a.createBiquadFilter();
  audio.muffle.type = 'lowpass'; audio.muffle.frequency.value = MUFFLE_OPEN; audio.muffle.Q.value = 0.7;
  audio.fx = a.createGain();
  audio.fx.connect(audio.muffle).connect(audio.out);
  audio.dest = audio.fx;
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
  o.connect(g).connect(audio.dest || audio.out);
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
  src.connect(f).connect(g).connect(audio.dest || audio.out);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
}

const arp = (notes, step, opts = {}) => notes.forEach((n, i) => tone(n, step * 1.6, { ...opts, delay: (opts.delay || 0) + i * step }));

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
  pause: () => { tone(520, 0.1, { type: 'triangle', vol: 0.12, to: 330 }); tone(260, 0.12, { type: 'sine', vol: 0.08, to: 180, delay: 0.04 }); },
  resume: () => { tone(330, 0.1, { type: 'triangle', vol: 0.12, to: 520 }); tone(660, 0.1, { type: 'sine', vol: 0.06, delay: 0.05 }); },
  heartbeat: () => {
    tone(80, 0.16, { vol: 0.28, to: 45, attack: 0.01 }); noise(0.04, { vol: 0.05, freq: 250 });
    tone(76, 0.16, { vol: 0.2, to: 45, attack: 0.01, delay: 0.17 }); noise(0.04, { vol: 0.035, freq: 250, delay: 0.17 });
  },
  comboLost: () => tone(700, 0.25, { type: 'triangle', vol: 0.07, to: 350 }),
  orb: () => arp([660, 990, 1320], 0.05, { type: 'triangle', vol: 0.1 }),
  hurt: () => { tone(220, 0.32, { type: 'square', vol: 0.18, to: 55 }); noise(0.25, { vol: 0.25, freq: 900 }); },
  round: () => arp([523, 659, 784, 1047], 0.08, { type: 'triangle', vol: 0.12 }),
  defeat: () => arp([392, 330, 262, 196], 0.18, { type: 'sawtooth', vol: 0.06 }),
  // Countdown: n = seconds left (3, 2, 1) climbs a whole step each second; go resolves it.
  tick: (o) => {
    const f = 880 * Math.pow(1.122, 3 - clamp(o.n || 3, 1, 3));
    tone(f, 0.09, { type: 'square', vol: 0.05 });
    tone(f * 2, 0.07, { type: 'sine', vol: 0.04, delay: 0.01 });
    noise(0.025, { vol: 0.04, filter: 'highpass', freq: 5000 });
  },
  go: () => {
    arp([523, 784, 1047], 0.05, { type: 'triangle', vol: 0.12 });
    tone(1568, 0.3, { type: 'sine', vol: 0.08, delay: 0.15 });
    tone(65, 0.3, { vol: 0.25, to: 40 });
  },
  // Achievements layer over the round file cue: flawless sparkles up, clutch is a heartbeat that resolves.
  flawless: () => {
    arp([1047, 1319, 1568, 2093], 0.065, { type: 'triangle', vol: 0.09, delay: 0.1 });
    tone(2637, 0.5, { type: 'sine', vol: 0.05, delay: 0.38 });
    tone(3136, 0.45, { type: 'sine', vol: 0.035, delay: 0.42 });
    noise(0.5, { vol: 0.05, filter: 'highpass', freq: 6000, to: 9000, delay: 0.3, attack: 0.1 });
  },
  clutch: () => {
    tone(98, 0.35, { vol: 0.3, to: 55 });
    arp([392, 523, 659, 784], 0.07, { type: 'sawtooth', vol: 0.05, delay: 0.12 });
    tone(1047, 0.45, { type: 'triangle', vol: 0.08, delay: 0.4 });
  },
  combo: (o) => {
    const k = Math.pow(1.122, ((o.m || 3) - 3) * 2);
    arp([784 * k, 1175 * k], 0.05, { type: 'triangle', vol: 0.1 });
    tone(1568 * k, 0.25, { type: 'sine', vol: 0.05, delay: 0.1 });
  },
  // Score fanfares wait out the ~1 s defeat cue, then rise from a low swell into a held chord.
  highScore: () => {
    const d = 0.85;
    tone(131, 0.9, { vol: 0.28, to: 98, delay: d });
    arp([523, 659, 784, 1047, 1319, 1568], 0.085, { type: 'triangle', vol: 0.11, delay: d });
    [523, 659, 784, 1047].forEach((f) => tone(f, 1.3, { type: 'sine', vol: 0.06, delay: d + 0.55, attack: 0.02 }));
    for (let i = 0; i < 8; i++) tone(rand(2400, 4200), 0.07, { type: 'sine', vol: 0.03, delay: d + 0.6 + i * 0.06 });
    noise(0.9, { vol: 0.05, filter: 'highpass', freq: 5000, delay: d + 0.55, attack: 0.05 });
  },
  topFive: () => {
    const d = 0.85;
    arp([523, 659, 784], 0.09, { type: 'triangle', vol: 0.1, delay: d });
    tone(1047, 0.6, { type: 'sine', vol: 0.07, delay: d + 0.3 });
  },
};

function sfx(name, opts = {}) {
  const a = audio.ctx;
  if (!a || audio.muted || a.state !== 'running' || attractOn()) return;
  const now = a.currentTime;
  if (now - (audio.last[name] || -1) < (SFX_GAP[name] || 0)) return;
  audio.last[name] = now;
  // Route the cue: bus by name, optionally through a stereo panner keyed to its logical x.
  let dest = DRY.has(name) ? audio.dry : audio.fx;
  if (opts.x != null && a.createStereoPanner) {
    const pan = a.createStereoPanner();
    pan.pan.value = clamp((opts.x / W) * 2 - 1, -1, 1) * 0.7;
    pan.connect(dest);
    dest = pan;
  }
  audio.dest = dest;
  try {
    const bufs = audio.buffers[name];
    if (bufs && bufs.length) {
      const src = a.createBufferSource(), g = a.createGain();
      src.buffer = pick(bufs);
      g.gain.value = FILE_VOL[name] || 0.8;
      src.playbackRate.value = (opts.rate || 1) * rand(0.95, 1.05);
      src.connect(g).connect(dest);
      src.start();
      if (THUMP[name]) tone(THUMP[name], 0.3, { vol: 0.35, to: 38 });
    } else if (SYNTH[name]) SYNTH[name](opts);
  } finally {
    audio.dest = audio.fx;
  }
}
