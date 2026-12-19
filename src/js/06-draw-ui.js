// ============================================================ hud
function drawHearts(run, x, y) {
  for (let i = 0; i < 3; i++) {
    heart(x + i * 26, y, 9);
    if (i < run.hearts) { ctx.fillStyle = C.red; ctx.fill(); }
    else { ctx.strokeStyle = C.dim; ctx.lineWidth = 2; ctx.stroke(); }
  }
}

// Combo feedback state. Everything is derived from run.t, so pausing freezes it.
const comboFx = { m: 1, t: -9 };

function outlined(text, x, y, font, color, align = 'center') {
  ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(10,17,25,.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

function drawCombo(run) {
  if (run.chain <= 0) { comboFx.m = 1; return; }
  const m = multiplier(run);
  if (run.t < comboFx.t) comboFx.t = -9;
  if (m > comboFx.m) comboFx.t = run.t;
  comboFx.m = m;
  const rise = REDUCED ? 0 : clamp(1 - (run.t - comboFx.t) / 0.45, 0, 1);
  const hit = REDUCED ? 0 : clamp(1 - (run.t - run.lastGraze) / 0.2, 0, 1);
  const left = clamp(run.comboT / 2.2, 0, 1);
  const urgent = m >= 2 && run.comboT < 0.7;
  const maxed = m >= 5;
  const col = maxed ? C.teal : C.amber;
  const barCol = urgent ? (REDUCED || Math.sin(run.t * 28) > 0 ? C.red : C.amber) : col;
  const bw = 112, bx = W / 2 - bw / 2;

  if (rise > 0) {
    ctx.strokeStyle = rgba(col, rise * 0.7); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W / 2, 80, 16 + 40 * (1 - rise), 0, TAU); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(236,232,225,.16)'; ctx.fillRect(bx, 62, bw, 5);
  ctx.fillStyle = hit > 0.5 ? C.cream : barCol; ctx.fillRect(bx, 62, bw * left, 5);
  ctx.save();
  ctx.translate(W / 2, 90); ctx.scale(1 + 0.5 * rise + 0.12 * hit, 1 + 0.5 * rise + 0.12 * hit);
  outlined(`x${m}`, 0, 0, `400 28px ${DISPLAY}`, col);
  ctx.restore();
  if (maxed) txt('MAX', W / 2 + 30, 88, 13, C.teal, 'left');
}

// Expanding ring on every close call, and a faint standing ring while the multiplier is high.
function drawGrazeFx(run) {
  const p = run.player, m = multiplier(run);
  if (run.chain > 0 && m >= 3) {
    ctx.strokeStyle = rgba(m >= 5 ? C.teal : C.amber, 0.16 + (REDUCED ? 0 : 0.08 * Math.sin(run.t * 8)));
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, GRAZE_R + 8, 0, TAU); ctx.stroke();
  }
  const age = run.t - run.lastGraze;
  if (run.lastGraze < 0 || age < 0 || age > 0.36) return;
  const k = age / 0.36;
  ctx.strokeStyle = rgba(m >= 5 ? C.teal : C.amber, (1 - k) * 0.9);
  ctx.lineWidth = 1.5 + Math.min(m, 5) * 0.5 * (1 - k);
  ctx.beginPath(); ctx.arc(p.x, p.y, REDUCED ? GRAZE_R + 6 : lerp(16, 54, ease(k)), 0, TAU); ctx.stroke();
}

function drawFeedRow(f, y) {
  const enter = REDUCED ? 1 : ease(f.t / 0.18), leave = clamp((f.life - f.t) / 0.4, 0, 1);
  const w = 250, h = 32, x = W - 12 - w + (1 - enter) * 40, right = x + w;
  const bait = f.kind === 'bait', col = bait ? C.teal : C.red;
  ctx.save();
  ctx.globalAlpha = Math.min(enter, leave);
  const g = ctx.createLinearGradient(x, 0, right, 0);
  g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.4, rgba(col, 0.35)); g.addColorStop(1, rgba(col, 0.8));
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  (bait ? drawBaitRow : drawCastRow)(f, right, y);
  ctx.restore();
}

function drawCastRow(f, right, y) {
  const info = CASTERS[f.kind];
  if (ready(info.feed)) ctx.drawImage(info.feed, right - 62, y, 64, 32);
  drawIcon(info.icon, right - 80, y + 16, 22);
  txt(info.ability, right - 98, y + 21, 14, C.cream, 'right');
}

function drawBaitRow(f, right, y) {
  txt(`+${f.pts}`, right - 10, y + 21, 14, C.cream, 'right');
  drawIcon(CASTERS.drone.icon, right - 76, y + 16, 22);
  ctx.strokeStyle = C.cream; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(right - 106, y + 11); ctx.lineTo(right - 96, y + 21); ctx.moveTo(right - 96, y + 11); ctx.lineTo(right - 106, y + 21); ctx.stroke();
  drawIcon(CASTERS[f.killer] && CASTERS[f.killer].icon, right - 126, y + 16, 22);
}

function drawBanner(run) {
  const b = run.banner;
  if (!b) return;
  const k = b.t / b.max, s = REDUCED ? 1 : lerp(1.25, 1, ease(b.t / 0.18));
  ctx.save();
  ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
  ctx.translate(W / 2, 250); ctx.scale(s, s);
  ctx.font = `400 52px ${DISPLAY}`; ctx.textAlign = 'center';
  ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(10,17,25,.8)'; ctx.lineJoin = 'round';
  ctx.strokeText(b.text, 0, 0);
  ctx.fillStyle = b.color; ctx.fillText(b.text, 0, 0);
  ctx.restore();
}

function drawHud(run) {
  drawToken(run.agent.token, 38, 36, 22, C.teal);
  drawHearts(run, 82, 35);
  const pulse = REDUCED ? 0 : clamp(1 - (run.t - run.lastGraze) / 0.18, 0, 1);
  ctx.save();
  ctx.translate(W / 2, 54); ctx.scale(1 + 0.07 * pulse, 1 + 0.07 * pulse);
  dtxt(fmt(run.score), 0, 0, 42, pulse > 0 ? C.amber : C.cream, 'center');
  ctx.restore();
  drawCombo(run);
  dtxt(clock(run.t), W - 20, 48, 30, C.cream, 'right');
  txt(`Round ${run.round}`, W - 20, 68, 14, C.mute, 'right', 500);
  run.feed.forEach((f, i) => drawFeedRow(f, 82 + i * 36));
}

function drawRun(run) {
  const k = game.paused ? 0 : (REDUCED ? 0.25 : 1) * run.shake;
  ctx.save();
  if (k) ctx.translate(rand(-1, 1) * k, rand(-1, 1) * k);
  drawFloor();
  drawDecals(run);
  drawFires(run);
  drawShards(run);
  drawWalls(run);
  drawRails(run);
  drawLobs(run);
  drawDrones(run);
  drawBlades(run);
  drawBullets(run);
  drawPlayer(run);
  drawGrazeFx(run);
  drawCasters(run);
  drawParticles(run);
  drawPops(run);
  ctx.restore();
  if (run.hurtFlash > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 560);
    g.addColorStop(0, 'rgba(255,70,85,0)'); g.addColorStop(1, `rgba(255,70,85,${0.45 * run.hurtFlash})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  drawHud(run);
  drawBanner(run);
  if (run.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${run.flash * (REDUCED ? 0.2 : 0.6)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (game.paused) drawPause(run);
}

function drawPause(run) {
  const p = run.player;
  ctx.fillStyle = 'rgba(7,12,17,.62)';
  ctx.fillRect(0, 0, W, H);
  drawPlayer(run);
  const pulse = REDUCED ? 0 : Math.sin(game.t * 4);
  ctx.strokeStyle = C.teal; ctx.lineWidth = 2; ctx.globalAlpha = 0.7 + 0.3 * pulse;
  ctx.beginPath(); ctx.arc(p.x, p.y, 30 + 2 * pulse, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 1;
  let ty = H / 2 - 40;
  if (Math.abs(p.y - (ty - 10)) < 120) ty = p.y < H / 2 ? H * 0.75 : H * 0.25;
  dtxt('PAUSED', W / 2, ty, 52, C.cream, 'center');
  txt(ptr.touch ? 'Tap to resume' : 'Move onto your agent to resume', W / 2, ty + 36, 16, C.mute, 'center', 500);
}

// ============================================================ layout
const PLAY_BTN = { x: 360, y: 336, w: 240, h: 60 };
const START_BTN = { x: 360, y: 466, w: 240, h: 58 };
const BACK_BTN = { x: 430, y: 538, w: 100, h: 36 };
const AGAIN_BTN = { x: 360, y: 534, w: 240, h: 52 };
const MUTE_BTN = { x: 898, y: 18, w: 44, h: 44 };
const slotRect = (i) => view.tall
  ? { x: 260 + (i % 4) * 114, y: 302 + Math.floor(i / 4) * 116, w: 98, h: 98 }
  : ({ x: (W - (ROSTER.length * 66 - 10)) / 2 + i * 66, y: 206, w: 56, h: 56 });
let NAME_KEYS = [];
// Both drawing and hit testing use these rectangles after every orientation change.
function layoutMenu(tall) {
  for (const [button, y, mobileY] of [[PLAY_BTN,336,646],[START_BTN,466,800],[AGAIN_BTN,534,820]]) {
    Object.assign(button, tall ? { x: 270, y: mobileY, w: 420, h: 80 }
      : { x: 360, y, w: 240, h: button === PLAY_BTN ? 60 : button === START_BTN ? 58 : 52 });
  }
  Object.assign(BACK_BTN, tall ? { x: 400, y: 900, w: 160, h: 66 } : { x: 430, y: 538, w: 100, h: 36 });
  Object.assign(MUTE_BTN, tall ? { w: 64, h: 64 } : { w: 44, h: 44 });
  NAME_KEYS = buildKeys(['ABCDEFGHIJ', 'KLMNOPQRST', 'UVWXYZ0123', '456789']);
  if (tall) NAME_KEYS.forEach((key, i) => {
    Object.assign(key, i === 36 ? { x: 390, y: 718, w: 180, h: 60 }
      : { x: 250 + (i % 6) * 78, y: 262 + Math.floor(i / 6) * 76, w: 70, h: 66 });
  });
}
const PLACES = ['1st', '2nd', '3rd', '4th', '5th'];

function buildKeys(rows) {
  const size = 52, gap = 8, x0 = (W - (10 * size + 9 * gap)) / 2, keys = [];
  rows.forEach((row, r) => {
    [...row].forEach((label, i) => keys.push({ label, x: x0 + i * (size + gap), y: 232 + r * 54, w: size, h: 46 }));
  });
  const lastRow = rows[rows.length - 1].length;
  keys.push({ label: 'Del', x: x0 + lastRow * (size + gap), y: 232 + (rows.length - 1) * 54, w: size * 2 + gap, h: 46 });
  return keys;
}

// ============================================================ widgets
function drawButton(b, label, hover, enabled = true) {
  ctx.fillStyle = !enabled ? 'rgba(236,232,225,.12)' : hover ? '#ff6672' : C.red;
  cutRect(b.x, b.y, b.w, b.h, 12); ctx.fill();
  ctx.strokeStyle = enabled ? 'rgba(236,232,225,.5)' : 'rgba(236,232,225,.15)'; ctx.lineWidth = 1;
  cutRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8, 9); ctx.stroke();
  dtxt(label, b.x + b.w / 2, b.y + b.h / 2 + 11, 30, enabled ? '#fff' : C.dim, 'center');
}

function drawMuteButton() {
  const b = MUTE_BTN, hover = ptr.hover && inRect(ptr, b), cx = b.x + b.w / 2 - 7, cy = b.y + b.h / 2;
  ctx.fillStyle = hover ? 'rgba(236,232,225,.16)' : 'rgba(10,17,25,.6)';
  cutRect(b.x, b.y, b.w, b.h, 8); ctx.fill();
  ctx.fillStyle = C.cream;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 5); ctx.lineTo(cx - 1, cy - 5); ctx.lineTo(cx + 6, cy - 11);
  ctx.lineTo(cx + 6, cy + 11); ctx.lineTo(cx - 1, cy + 5); ctx.lineTo(cx - 6, cy + 5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = audio.muted ? C.red : C.cream; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath();
  if (audio.muted) { ctx.moveTo(cx + 11, cy - 6); ctx.lineTo(cx + 22, cy + 6); ctx.moveTo(cx + 22, cy - 6); ctx.lineTo(cx + 11, cy + 6); }
  else { ctx.arc(cx + 8, cy, 7, -0.8, 0.8); ctx.moveTo(cx + 13.5, cy - 9.5); ctx.arc(cx + 8, cy, 12, -0.8, 0.8); }
  ctx.stroke();
}

function drawScoreTable(x, y, w, highlight) {
  ctx.fillStyle = 'rgba(10,17,25,.78)';
  cutRect(x, y, w, 162, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(236,232,225,.16)'; ctx.lineWidth = 1;
  cutRect(x + 0.5, y + 0.5, w - 1, 161, 12); ctx.stroke();
  dtxt('HIGH SCORES', x + w / 2, y + 32, 22, C.red, 'center');
  if (!game.scores.length) {
    dtxt('SET THE FIRST SCORE', x + w / 2, y + 90, 32, C.cream, 'center');
    txt('Dodge for points. Skim for combos.', x + w / 2, y + 124, 19, C.mute, 'center', 500);
    return;
  }
  for (let i = 0; i < 5; i++) {
    const s = game.scores[i], ry = y + 62 + i * 22, hot = s && s === highlight;
    if (hot) { ctx.fillStyle = `rgba(62,230,193,${0.14 + (REDUCED ? 0 : 0.07 * Math.sin(game.t * 4))})`; ctx.fillRect(x + 10, ry - 18, w - 20, 22); }
    dtxt(PLACES[i].toUpperCase(), x + 26, ry, 18, i === 0 ? C.amber : C.mute);
    if (!s) { txt('Open spot', x + 86, ry, 16, C.mute); continue; }
    dtxt(s.name.toUpperCase(), x + 86, ry, 18, hot ? C.teal : C.cream);
    txt(s.agent, x + 270, ry, 14, C.mute, 'left', 500);
    dtxt(fmt(s.score), x + w - 26, ry, 18, hot ? C.teal : C.cream, 'right');
  }
}

// Per-slot eased selection/hover values; hit rects (slotRect) are untouched, only the drawing grows.
const slotFx = { t: 0, sel: -1, at: -9, sv: [], hv: [] };

function stepSlotFx() {
  const dt = clamp(game.t - slotFx.t, 0, 0.05), k = REDUCED ? 1 : 1 - Math.exp(-dt * 18);
  slotFx.t = game.t;
  if (slotFx.sel !== game.selected) { slotFx.sel = game.selected; slotFx.at = game.t; }
  ROSTER.forEach((_, i) => {
    const sv = slotFx.sv[i] || 0, hv = slotFx.hv[i] || 0;
    slotFx.sv[i] = sv + ((i === game.selected ? 1 : 0) - sv) * k;
    slotFx.hv[i] = hv + ((ptr.hover && inRect(ptr, slotRect(i)) ? 1 : 0) - hv) * k;
  });
}

function drawAgentSlot(agent, r, s, h) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, sc = 1 + 0.14 * s + 0.05 * h;
  ctx.save();
  ctx.translate(cx, cy - 3 * s); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
  ctx.save();
  if (s > 0.01) { ctx.shadowColor = rgba(C.teal, 0.5 * s); ctx.shadowBlur = 18 * s; }
  cutRect(r.x, r.y, r.w, r.h, 8);
  ctx.fillStyle = `rgba(${lerp(10, 18, s)},${lerp(17, 70, s)},${lerp(25, 66, s)},.85)`; ctx.fill();
  ctx.restore();
  ctx.save();
  cutRect(r.x, r.y, r.w, r.h, 8); ctx.clip();
  ctx.globalAlpha = lerp(0.62, 1, Math.max(s, h));
  if (ready(agent.icon)) ctx.drawImage(agent.icon, r.x, r.y, r.w, r.h);
  ctx.restore();
  cutRect(r.x, r.y, r.w, r.h, 8);
  ctx.strokeStyle = `rgba(236,232,225,${lerp(0.2, 0.7, h)})`; ctx.lineWidth = 1.5; ctx.stroke();
  if (s > 0.01) {
    ctx.globalAlpha = s; ctx.strokeStyle = C.teal; ctx.lineWidth = 3; ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawAgentCard(agent) {
  const a = REDUCED ? 1 : ease((game.t - slotFx.at) / 0.18), dy = (1 - a) * 6, name = agent.name.toUpperCase();
  ctx.font = `400 28px ${DISPLAY}`;
  const nw = ctx.measureText(name).width, x0 = (W - (30 + 10 + nw)) / 2;
  ctx.save();
  ctx.globalAlpha = a;
  drawToken(agent.token, x0 + 15, 291 + dy, 14, C.teal);
  dtxt(name, x0 + 40, 300 + dy, 28, C.cream);
  txt(agent.role, W / 2, 320 + dy, 14, C.mute, 'center', 500);
  ctx.restore();
}

function drawLogo(y, size) {
  ctx.font = `400 ${size}px ${DISPLAY}`;
  const a = ctx.measureText('CLOSE ').width, b = ctx.measureText('CALL').width, x = (W - a - b) / 2;
  dtxt('CLOSE ', x, y, size, C.cream);
  dtxt('CALL', x + a, y, size, C.red);
}

// ============================================================ screens
function drawTitle() {
  const agent = ROSTER[game.selected];
  drawFloor();
  if (view.tall) {
    drawLogo(188, 91);
    txt('Dodge attacks. Skim close for combos.', W / 2, 230, 23, C.cream, 'center', 500);
    dtxt('PICK YOUR AGENT', W / 2, 274, 22, C.mute, 'center');
  } else {
    drawLogo(138, 116);
    txt('Dodge enemy abilities. Skim close for combos. Survive as long as you can.', W / 2, 178, 16, C.mute, 'center', 500);
  }
  stepSlotFx();
  ROSTER.forEach((a, i) => { if (i !== game.selected) drawAgentSlot(a, slotRect(i), slotFx.sv[i], slotFx.hv[i]); });
  drawAgentSlot(agent, slotRect(game.selected), slotFx.sv[game.selected], slotFx.hv[game.selected]);
  ctx.save();
  if (view.tall) { ctx.translate(480, 580); ctx.scale(1.35, 1.35); ctx.translate(-480, -300); }
  drawAgentCard(agent);
  ctx.restore();
  drawButton(PLAY_BTN, 'Play', ptr.hover && inRect(ptr, PLAY_BTN));
  if (FINE_POINTER && !view.tall) txt('or press Enter', PLAY_BTN.x + PLAY_BTN.w + 18, PLAY_BTN.y + PLAY_BTN.h / 2 + 5, 14, C.mute, 'left', 500);
  drawScoreTable(260, view.tall ? 770 : 420, 440, null);
  drawMuteButton();
}

function drawNameKey(k) {
  const hover = ptr.hover && inRect(ptr, k);
  ctx.fillStyle = hover ? 'rgba(236,232,225,.2)' : 'rgba(10,17,25,.78)';
  cutRect(k.x, k.y, k.w, k.h, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(236,232,225,.18)'; ctx.lineWidth = 1;
  cutRect(k.x + 0.5, k.y + 0.5, k.w - 1, k.h - 1, 6); ctx.stroke();
  if (k.label === 'Del') txt('Delete', k.x + k.w / 2, k.y + k.h / 2 + 6, 16, C.cream, 'center');
  else dtxt(k.label, k.x + k.w / 2, k.y + k.h / 2 + 10, view.tall ? 30 : 24, C.cream, 'center');
}

function drawNameBox() {
  const x = 270, y = view.tall ? 170 : 144, w = 420, h = 64;
  ctx.fillStyle = 'rgba(10,17,25,.85)'; cutRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = C.teal; ctx.lineWidth = 2; cutRect(x, y, w, h, 10); ctx.stroke();
  const caret = Math.floor(game.t * 2) % 2 === 0;
  if (!game.draft) {
    dtxt('YOUR NAME', W / 2, y + 47, 36, C.dim, 'center');
    return;
  }
  dtxt(game.draft, W / 2, y + 47, 40, C.cream, 'center');
  ctx.font = `400 40px ${DISPLAY}`;
  if (caret && game.draft.length < NAME_MAX) {
    ctx.fillStyle = C.teal;
    ctx.fillRect(W / 2 + ctx.measureText(game.draft).width / 2 + 6, y + 16, 3, 34);
  }
}

function drawNameEntry() {
  drawFloor();
  dtxt('ENTER YOUR NAME', W / 2, view.tall ? 112 : 96, view.tall ? 40 : 52, C.cream, 'center');
  txt(view.tall ? 'Tap the letters below' : 'Type on your keyboard or tap the letters.', W / 2, view.tall ? 144 : 126, view.tall ? 22 : 16, C.mute, 'center', 500);
  drawNameBox();
  NAME_KEYS.forEach(drawNameKey);
  drawButton(START_BTN, 'Start', ptr.hover && inRect(ptr, START_BTN), game.draft.length > 0);
  const back = ptr.hover && inRect(ptr, BACK_BTN);
  txt('Back', BACK_BTN.x + BACK_BTN.w / 2, BACK_BTN.y + BACK_BTN.h / 2 + 7, view.tall ? 24 : 16, back ? C.cream : C.mute, 'center');
  drawMuteButton();
}

function drawRankLine(rank, y) {
  ctx.font = `400 24px ${DISPLAY}`;
  const name = rank.name.toUpperCase(), tw = ctx.measureText(name).width, x = W / 2 - (44 + 10 + tw) / 2;
  drawIcon(rank.icon, x + 22, y - 10, 44);
  dtxt(name, x + 54, y, 24, C.cream);
}

// Deterministic pseudo-random so the confetti needs no state.
const hash01 = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const CONFETTI = [C.red, C.amber, C.teal, C.cream];
const COUNT_AT = 0.25, COUNT_DUR = 0.9, REVEAL_AT = COUNT_AT + COUNT_DUR;

function drawConfetti(t) {
  if (REDUCED || t < 0 || t > 3.2) return;
  ctx.save();
  for (let i = 0; i < 56; i++) {
    const ang = -Math.PI / 2 + (hash01(i) - 0.5) * 2.4, sp = 200 + hash01(i + 90) * 320;
    const x = W / 2 + Math.cos(ang) * sp * t * 0.85, y = 200 + Math.sin(ang) * sp * t + 350 * t * t;
    if (x < -20 || x > W + 20 || y > H + 20) continue;
    ctx.globalAlpha = clamp((3.2 - t) / 0.8, 0, 1);
    ctx.fillStyle = CONFETTI[i % 4];
    ctx.save();
    ctx.translate(x, y); ctx.rotate(hash01(i + 40) * TAU + t * (hash01(i + 70) * 10 - 5));
    ctx.scale(1, Math.cos(t * 7 + i));
    const w = 6 + hash01(i + 20) * 5;
    ctx.fillRect(-w / 2, -2, w, 4);
    ctx.restore();
  }
  ctx.restore();
}

function drawOverStats(o, a) {
  const stats = [[clock(o.time), 'Time'], [String(o.round), 'Round'], [`x${o.bestCombo}`, 'Best combo'], [String(o.baits), 'Boom Bots']];
  stats.forEach(([v, l], i) => {
    const x = 300 + i * 120, k = a(1.3 + i * 0.08), dy = (1 - ease(k)) * 10;
    ctx.globalAlpha = k;
    dtxt(v, x, 324 + dy, 26, C.cream, 'center');
    txt(l, x, 344 + dy, 14, C.mute, 'center', 500);
  });
  ctx.globalAlpha = 1;
}

function drawOver() {
  const o = game.over, t = game.overT;
  const a = (t0, d = 0.25) => (REDUCED ? 1 : clamp((t - t0) / d, 0, 1));
  const msg = !o.best && o.row ? 'best' : o.place === 0 ? 'high' : o.place > 0 ? 'top' : null;
  const tone = msg === 'high' ? C.amber : C.teal, final = fmt(o.entry.score);
  drawFloor();

  ctx.save();
  if (view.tall) { ctx.translate(480, 125); ctx.scale(1.08, 1.08); ctx.translate(-480, 0); }
  if (msg === 'high' || msg === 'top') {
    const g = ctx.createRadialGradient(W / 2, 170, 20, W / 2, 170, 300), k = a(REVEAL_AT, 0.5);
    g.addColorStop(0, rgba(tone, k * (0.16 + (REDUCED ? 0 : 0.04 * Math.sin(game.t * 3)))));
    g.addColorStop(1, rgba(tone, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 420);
  }

  ctx.save();
  ctx.globalAlpha = a(0, 0.2);
  ctx.translate(W / 2, 84); ctx.scale(lerp(1.3, 1, ease(a(0, 0.25))), lerp(1.3, 1, ease(a(0, 0.25))));
  dtxt('GAME OVER', 0, 0, 64, C.red, 'center');
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = a(0.1);
  ctx.font = `400 26px ${DISPLAY}`;
  const player = o.entry.name.toUpperCase(), pw = ctx.measureText(player).width;
  const agent = ROSTER.find((r) => r.name === o.entry.agent);
  if (agent) drawToken(agent.token, W / 2 - pw / 2 - 22, 114, 13, C.teal);
  dtxt(player, W / 2, 122, 26, C.cream, 'center');
  ctx.restore();

  const count = REDUCED ? 1 : ease(a(COUNT_AT, COUNT_DUR)), done = REDUCED ? 0 : clamp(1 - (t - REVEAL_AT) / 0.3, 0, 1) * (t >= REVEAL_AT ? 1 : 0);
  ctx.save();
  ctx.translate(W / 2, 208); ctx.scale(1 + 0.06 * Math.sin(done * Math.PI), 1 + 0.06 * Math.sin(done * Math.PI));
  ctx.font = `400 88px ${DISPLAY}`;
  const fw = ctx.measureText(final).width;
  ctx.globalAlpha = a(COUNT_AT, 0.15);
  dtxt(fmt(o.entry.score * count), -fw / 2, 0, 88, C.cream, 'left');
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = a(REVEAL_AT);
  ctx.translate(0, (1 - ease(a(REVEAL_AT))) * 8);
  drawRankLine(o.rank, 252);
  ctx.restore();

  if (msg) {
    const k = a(REVEAL_AT + 0.05, 0.3), text = msg === 'best' ? `Your best: ${fmt(o.row.score)}` : msg === 'high' ? 'New high score' : 'Made the top 5';
    const col = msg === 'best' ? C.mute : tone, s = REDUCED ? 1 : lerp(1.25, 1, ease(k));
    ctx.save();
    ctx.globalAlpha = k;
    ctx.translate(W / 2, 286); ctx.scale(s, s);
    txt(text, 0, 0, 20, col, 'center');
    if (msg !== 'best') {
      ctx.font = `700 20px ${BODY}`;
      const tw = ctx.measureText(text).width / 2;
      ctx.strokeStyle = rgba(tone, 0.6); ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-tw - 40, -7); ctx.lineTo(-tw - 12, -7); ctx.moveTo(tw + 12, -7); ctx.lineTo(tw + 40, -7);
      ctx.stroke();
    }
    ctx.restore();
    const rk = (t - REVEAL_AT) / 0.8;
    if (!REDUCED && msg !== 'best' && rk > 0 && rk < 1) {
      ctx.strokeStyle = rgba(tone, (1 - rk) * 0.55); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(W / 2, 175, lerp(50, 320, ease(rk)), 0, TAU); ctx.stroke();
    }
  }

  drawOverStats(o, a);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = a(0.9, 0.3);
  drawScoreTable(260, view.tall ? 572 : 362, 440, o.row);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = a(0.4, 0.3);
  drawButton(AGAIN_BTN, 'Play again', game.overT > 0.7 && ptr.hover && inRect(ptr, AGAIN_BTN));
  if (view.tall) txt(`Title in ${Math.max(0, Math.ceil(15 - game.idle))} s`, 480, 945, 22, C.mute, 'center', 500);
  else txt(`${FINE_POINTER ? 'Enter to replay · title' : 'Title'} in ${Math.max(0, Math.ceil(15 - game.idle))} s`, AGAIN_BTN.x + AGAIN_BTN.w + 18, AGAIN_BTN.y + 32, 14, C.mute, 'left', 500);
  ctx.restore();

  if (msg === 'high') drawConfetti(t - REVEAL_AT);
  drawMuteButton();
}
