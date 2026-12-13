// ============================================================ hud
function drawHearts(run, x, y) {
  for (let i = 0; i < 3; i++) {
    heart(x + i * 26, y, 9);
    if (i < run.hearts) { ctx.fillStyle = C.red; ctx.fill(); }
    else { ctx.strokeStyle = C.dim; ctx.lineWidth = 2; ctx.stroke(); }
  }
}

function drawCombo(run) {
  if (run.chain <= 0) return;
  dtxt(`x${multiplier(run)}`, W / 2 - 52, 80, 24, C.amber, 'center');
  ctx.fillStyle = 'rgba(236,232,225,.16)'; ctx.fillRect(W / 2 - 34, 68, 92, 5);
  ctx.fillStyle = C.amber; ctx.fillRect(W / 2 - 34, 68, 92 * clamp(run.comboT / 2.2, 0, 1), 5);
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
  dtxt(fmt(run.score), W / 2, 54, 42, C.cream, 'center');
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
const slotRect = (i) => ({ x: (W - (ROSTER.length * 66 - 10)) / 2 + i * 66, y: 206, w: 56, h: 56 });
const NAME_KEYS = buildKeys(['ABCDEFGHIJ', 'KLMNOPQRST', 'UVWXYZ0123', '456789']);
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
  const b = MUTE_BTN, hover = ptr.hover && inRect(ptr, b), cx = b.x + 14, cy = b.y + b.h / 2;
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
  for (let i = 0; i < 5; i++) {
    const s = game.scores[i], ry = y + 62 + i * 22, hot = s && s === highlight;
    if (hot) { ctx.fillStyle = 'rgba(62,230,193,.14)'; ctx.fillRect(x + 10, ry - 18, w - 20, 22); }
    dtxt(PLACES[i].toUpperCase(), x + 26, ry, 18, i === 0 ? C.amber : C.mute);
    if (!s) { dtxt('---', x + 86, ry, 18, C.dim); continue; }
    dtxt(s.name.toUpperCase(), x + 86, ry, 18, hot ? C.teal : C.cream);
    txt(s.agent, x + 270, ry, 14, C.mute, 'left', 500);
    dtxt(fmt(s.score), x + w - 26, ry, 18, hot ? C.teal : C.cream, 'right');
  }
}

function drawAgentSlot(agent, r, selected) {
  const hover = ptr.hover && inRect(ptr, r);
  ctx.save();
  cutRect(r.x, r.y, r.w, r.h, 8);
  ctx.fillStyle = selected ? 'rgba(62,230,193,.2)' : 'rgba(10,17,25,.75)'; ctx.fill();
  ctx.clip();
  if (ready(agent.icon)) ctx.drawImage(agent.icon, r.x, r.y, r.w, r.h);
  ctx.restore();
  cutRect(r.x, r.y, r.w, r.h, 8);
  ctx.strokeStyle = selected ? C.teal : hover ? 'rgba(236,232,225,.7)' : 'rgba(236,232,225,.2)';
  ctx.lineWidth = selected ? 3 : 1.5;
  ctx.stroke();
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
  drawLogo(138, 116);
  txt('Dodge enemy abilities. Skim close for combos. Survive as long as you can.', W / 2, 178, 16, C.mute, 'center', 500);
  ROSTER.forEach((a, i) => drawAgentSlot(a, slotRect(i), i === game.selected));
  dtxt(agent.name.toUpperCase(), W / 2, 300, 28, C.cream, 'center');
  txt(agent.role, W / 2, 320, 14, C.mute, 'center', 500);
  drawButton(PLAY_BTN, 'Play', ptr.hover && inRect(ptr, PLAY_BTN));
  if (FINE_POINTER) txt('or press Enter', PLAY_BTN.x + PLAY_BTN.w + 18, PLAY_BTN.y + PLAY_BTN.h / 2 + 5, 14, C.mute, 'left', 500);
  drawScoreTable(260, 420, 440, null);
  drawMuteButton();
}

function drawNameKey(k) {
  const hover = ptr.hover && inRect(ptr, k);
  ctx.fillStyle = hover ? 'rgba(236,232,225,.2)' : 'rgba(10,17,25,.78)';
  cutRect(k.x, k.y, k.w, k.h, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(236,232,225,.18)'; ctx.lineWidth = 1;
  cutRect(k.x + 0.5, k.y + 0.5, k.w - 1, k.h - 1, 6); ctx.stroke();
  if (k.label === 'Del') txt('Delete', k.x + k.w / 2, k.y + 29, 16, C.cream, 'center');
  else dtxt(k.label, k.x + k.w / 2, k.y + 33, 24, C.cream, 'center');
}

function drawNameBox() {
  const x = 270, y = 144, w = 420, h = 64;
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
  dtxt('ENTER YOUR NAME', W / 2, 96, 52, C.cream, 'center');
  txt('Type on your keyboard or tap the letters.', W / 2, 126, 16, C.mute, 'center', 500);
  drawNameBox();
  NAME_KEYS.forEach(drawNameKey);
  drawButton(START_BTN, 'Start', ptr.hover && inRect(ptr, START_BTN), game.draft.length > 0);
  const back = ptr.hover && inRect(ptr, BACK_BTN);
  txt('Back', BACK_BTN.x + BACK_BTN.w / 2, BACK_BTN.y + 24, 16, back ? C.cream : C.mute, 'center');
  drawMuteButton();
}

function drawRankLine(rank, y) {
  ctx.font = `400 24px ${DISPLAY}`;
  const name = rank.name.toUpperCase(), tw = ctx.measureText(name).width, x = W / 2 - (44 + 10 + tw) / 2;
  drawIcon(rank.icon, x + 22, y - 10, 44);
  dtxt(name, x + 54, y, 24, C.cream);
}

function drawOverStats(o) {
  const stats = [[clock(o.time), 'Time'], [String(o.round), 'Round'], [`x${o.bestCombo}`, 'Best combo'], [String(o.baits), 'Boom Bots']];
  stats.forEach(([v, l], i) => {
    const x = 300 + i * 120;
    dtxt(v, x, 324, 26, C.cream, 'center');
    txt(l, x, 344, 14, C.mute, 'center', 500);
  });
}

function drawOver() {
  const o = game.over;
  drawFloor();
  dtxt('GAME OVER', W / 2, 84, 64, C.red, 'center');
  dtxt(o.entry.name.toUpperCase(), W / 2, 122, 26, C.cream, 'center');
  dtxt(fmt(o.entry.score), W / 2, 208, 88, C.cream, 'center');
  drawRankLine(o.rank, 252);
  if (!o.best && o.row) txt(`Your best: ${fmt(o.row.score)}`, W / 2, 286, 20, C.mute, 'center');
  else if (o.place === 0) txt('New high score', W / 2, 286, 20, C.amber, 'center');
  else if (o.place > 0) txt('Made the top 5', W / 2, 286, 20, C.teal, 'center');
  drawOverStats(o);
  drawScoreTable(260, 362, 440, o.row);
  drawButton(AGAIN_BTN, 'Play again', game.overT > 0.7 && ptr.hover && inRect(ptr, AGAIN_BTN));
  txt(`${FINE_POINTER ? 'Enter to replay · title' : 'Title'} in ${Math.max(0, Math.ceil(15 - game.idle))} s`, AGAIN_BTN.x + AGAIN_BTN.w + 18, AGAIN_BTN.y + 32, 14, C.mute, 'left', 500);
  drawMuteButton();
}
