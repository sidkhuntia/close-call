// ============================================================ primitives
function txt(s, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${BODY}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function dtxt(s, x, y, size, color, align = 'left') {
  ctx.font = `400 ${size}px ${DISPLAY}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function cutRect(x, y, w, h, c) {
  ctx.beginPath();
  ctx.moveTo(x + c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + c);
  ctx.closePath();
}

function heart(x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.7, y - s * 1.1, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.1, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
  ctx.closePath();
}

const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

function drawToken(image, x, y, r, ring) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = C.ink; ctx.fill();
  ctx.clip();
  if (ready(image)) ctx.drawImage(image, x - r, y - r, r * 2, r * 2);
  ctx.restore();
  ctx.strokeStyle = ring; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
}

function drawIcon(image, x, y, size) {
  if (ready(image)) ctx.drawImage(image, x - size / 2, y - size / 2, size, size);
}

function viewCone(x, y, ang, len, spread, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, len);
  g.addColorStop(0, rgba(color, alpha)); g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, len, ang - spread, ang + spread); ctx.closePath(); ctx.fill();
}

function additive(fn) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  fn();
  ctx.restore();
}

// ============================================================ floor
function buildFloor() {
  floor.canvas.width = Math.max(1, Math.round(W * view.scale * view.dpr));
  floor.canvas.height = Math.max(1, Math.round(H * view.scale * view.dpr));
  const g = floor.canvas.getContext('2d');
  g.setTransform(floor.canvas.width / W, 0, 0, floor.canvas.height / H, 0, 0);
  g.fillStyle = '#0d151d'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(236,232,225,.04)'; g.lineWidth = 1;
  g.beginPath();
  for (let x = 0; x <= W; x += 40) { g.moveTo(x, 0); g.lineTo(x, H); }
  for (let y = 0; y <= H; y += 40) { g.moveTo(0, y); g.lineTo(W, y); }
  g.stroke();
  g.fillStyle = 'rgba(0,0,0,.18)';
  for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  const v = g.createRadialGradient(W / 2, H / 2, 240, W / 2, H / 2, 620);
  v.addColorStop(0, 'rgba(5,9,13,0)'); v.addColorStop(1, 'rgba(5,9,13,.75)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  floor.dirty = false;
}

function drawFloor() {
  if (floor.dirty) buildFloor();
  ctx.drawImage(floor.canvas, 0, 0, W, H);
}

// ============================================================ decals
function drawDecals(run) {
  for (const d of run.decals) {
    const k = Math.min(1, d.life / (d.max * 0.5));
    ctx.globalAlpha = k;
    if (d.kind === 'scorch') {
      ctx.strokeStyle = 'rgba(47,123,255,.2)'; ctx.lineWidth = 12; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.dx * d.len, d.y + d.dy * d.len); ctx.stroke();
    } else if (d.kind === 'blast') {
      const u = 1 - d.life / d.max;
      ctx.strokeStyle = FX.white; ctx.lineWidth = 6 * (1 - u) + 1;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r * ease(u), 0, TAU); ctx.stroke();
    } else {
      const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
      g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// ============================================================ casters
function casterAlpha(c) {
  const enter = REDUCED ? 1 : ease(c.t / 0.22);
  const leave = c.t > c.hold ? 1 - (c.t - c.hold) / 0.35 : 1;
  return clamp(Math.min(enter, leave), 0, 1);
}

function drawCaster(c) {
  const k = casterAlpha(c), info = CASTERS[c.kind];
  if (k <= 0 || !info) return;
  const inset = lerp(-24, 26, k);
  const x = c.x + c.nx * inset, y = c.y + c.ny * inset;
  ctx.save();
  ctx.globalAlpha = k;
  viewCone(x, y, c.aim, 96, 0.42, C.red, 0.4);
  drawToken(info.token, x, y, 16, C.red);
  const bx = x - c.ny * 27, by = y + c.nx * 27;
  ctx.fillStyle = C.red;
  ctx.beginPath(); ctx.arc(bx, by, 12, 0, TAU); ctx.fill();
  drawIcon(info.icon, bx, by, 17);
  ctx.restore();
}

function drawCasters(run) { run.casters.forEach(drawCaster); }

// ============================================================ threats
function drawRailWind(r) {
  const lock = r.wind - r.t < 0.12, k = r.t / r.wind;
  ctx.save();
  ctx.strokeStyle = lock ? FX.hot : C.red;
  ctx.globalAlpha = lock ? 1 : 0.55 + 0.3 * Math.sin(r.t * 24);
  ctx.lineWidth = lock ? 3 : 2;
  ctx.setLineDash(lock ? [] : [14, 10]);
  ctx.lineDashOffset = -r.t * 140;
  ctx.beginPath(); ctx.moveTo(r.ox, r.oy); ctx.lineTo(r.ox + r.dx * r.len, r.oy + r.dy * r.len); ctx.stroke();
  ctx.restore();
  additive(() => {
    drawSprite(glowSprite(FX.furyGlow, 40), r.ox + r.dx * 10, r.oy + r.dy * 10, 24 + 60 * k);
    drawSprite(glowSprite(FX.fury, 20), r.ox + r.dx * 10, r.oy + r.dy * 10, 10 + 22 * k);
  });
}

function drawLightning(r, k) {
  ctx.beginPath();
  ctx.moveTo(r.ox, r.oy);
  const px = -r.dy, py = r.dx;
  for (let s = 22; s < r.len; s += 22) {
    const j = rand(-9, 9) * k;
    ctx.lineTo(r.ox + r.dx * s + px * j, r.oy + r.dy * s + py * j);
  }
  ctx.lineTo(r.ox + r.dx * r.len, r.oy + r.dy * r.len);
  ctx.stroke();
}

function drawRailBeam(r) {
  const u = (r.t - r.wind) / r.fire, k = 1 - u * 0.5;
  const ex = r.ox + r.dx * r.len, ey = r.oy + r.dy * r.len;
  additive(() => {
    ctx.lineCap = 'round';
    for (const [w, col, al] of [[50 * k, FX.furyGlow, 0.24], [24 * k, FX.furyGlow, 0.55], [12 * k, FX.fury, 0.9], [5 * k, '#ffffff', 1]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha = al * (1 - u * 0.6);
      ctx.beginPath(); ctx.moveTo(r.ox, r.oy); ctx.lineTo(ex, ey); ctx.stroke();
    }
    ctx.globalAlpha = 1 - u;
    ctx.strokeStyle = '#dff4ff'; ctx.lineWidth = 2;
    drawLightning(r, k);
    ctx.strokeStyle = FX.fury; ctx.lineWidth = 1.2;
    drawLightning(r, k * 1.6);
  });
}

function drawRails(run) {
  for (const r of run.rails) (r.t < r.wind ? drawRailWind : drawRailBeam)(r);
}

function drawSatchel(x, y, spin) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(spin);
  ctx.fillStyle = FX.raze; cutRect(-9, -7, 18, 14, 3); ctx.fill();
  ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 2; cutRect(-9, -7, 18, 14, 3); ctx.stroke();
  ctx.fillStyle = '#3a2412'; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawCanister(x, y, spin) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(spin);
  ctx.fillStyle = '#3a2a22'; ctx.fillRect(-9, -5, 15, 10);
  ctx.fillStyle = FX.flame[1]; ctx.fillRect(6, -4, 4, 8);
  ctx.restore();
  additive(() => drawSprite(glowSprite(FX.flame[1], 16), x, y, 24));
}

function drawLandingMark(l, u) {
  ctx.save();
  ctx.strokeStyle = C.red; ctx.lineWidth = 2.5;
  if (l.kind === 'fire') {
    ctx.setLineDash([6, 8]); ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.arc(l.lx, l.ly, 78, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,70,85,.06)'; ctx.fill();
  }
  ctx.globalAlpha = 0.95;
  ctx.beginPath(); ctx.arc(l.lx, l.ly, lerp(50, 14, u), 0, TAU); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + u * 2, r0 = lerp(58, 20, u);
    ctx.beginPath(); ctx.moveTo(l.lx + Math.cos(a) * r0, l.ly + Math.sin(a) * r0);
    ctx.lineTo(l.lx + Math.cos(a) * (r0 + 9), l.ly + Math.sin(a) * (r0 + 9)); ctx.stroke();
  }
  ctx.fillStyle = C.red;
  ctx.beginPath(); ctx.arc(l.lx, l.ly, 3, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawLobs(run) {
  for (const l of run.lobs) {
    const u = l.t / l.flight;
    const gx = lerp(l.sx, l.lx, u), gy = lerp(l.sy, l.ly, u), h = Math.sin(u * Math.PI) * l.peak;
    drawLandingMark(l, u);
    ctx.fillStyle = `rgba(0,0,0,${0.35 - h / 600})`;
    ctx.beginPath(); ctx.ellipse(gx, gy, 9 - h / 40, 5 - h / 60, 0, 0, TAU); ctx.fill();
    (l.kind === 'frag' ? drawSatchel : drawCanister)(gx, gy - h, l.spin + l.t * 9);
  }
}

function drawFlame(x, y, h, w, color, alpha) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.quadraticCurveTo(x + w, y - h * 0.2, x, y + w * 0.6);
  ctx.quadraticCurveTo(x - w, y - h * 0.2, x, y - h);
  ctx.fill();
}

function drawFire(f) {
  const r = fireR(f);
  const fade = fireActive(f) ? 1 : 1 - (f.t - f.grow - f.burn) / f.fade;
  ctx.save();
  ctx.globalAlpha = fade;
  const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 1.15);
  g.addColorStop(0, 'rgba(255,110,60,.5)'); g.addColorStop(0.65, 'rgba(255,70,85,.28)'); g.addColorStop(1, 'rgba(255,70,85,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(f.x, f.y, r * 1.15, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  for (const tg of f.tongues) {
    const x = f.x + Math.cos(tg.a) * tg.r * r, y = f.y + Math.sin(tg.a) * tg.r * r;
    const flick = 0.75 + 0.35 * Math.sin(game.t * 9 + tg.ph);
    const h = (14 + 10 * tg.s) * flick * (r / f.maxR);
    drawFlame(x, y, h, h * 0.42, FX.flame[0], 0.42 * fade);
    drawFlame(x, y + 2, h * 0.6, h * 0.24, FX.flame[1], 0.5 * fade);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = fade * (fireActive(f) ? 0.55 : 0.2);
  ctx.strokeStyle = C.red; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU); ctx.stroke();
  ctx.restore();
}

function drawFires(run) { run.fires.forEach(drawFire); }

function wallArrowPos(w, c) {
  const near = w.dir > 0 ? 26 : (w.axis === 'h' ? H : W) - 26;
  return w.axis === 'h' ? { x: c, y: near, mx: 0, my: w.dir } : { x: near, y: c, mx: w.dir, my: 0 };
}

function drawArrow(x, y, mx, my, size, color) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(Math.atan2(my, mx));
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(size, 0); ctx.lineTo(-size * 0.6, -size * 0.8); ctx.lineTo(-size * 0.2, 0); ctx.lineTo(-size * 0.6, size * 0.8); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawWallWarning(w) {
  const bob = Math.sin(w.t * 12) * 4, blink = 0.6 + 0.4 * Math.sin(w.t * 14);
  ctx.save();
  ctx.globalAlpha = 0.05 + 0.04 * blink;
  ctx.fillStyle = FX.tide;
  for (const c of w.gaps) {
    if (w.axis === 'h') ctx.fillRect(c - w.gw / 2, 0, w.gw, H);
    else ctx.fillRect(0, c - w.gw / 2, W, w.gw);
  }
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = FX.tide; ctx.lineWidth = 3; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -w.t * 60;
  const edge = w.dir > 0 ? 2 : (w.axis === 'h' ? H : W) - 2;
  ctx.beginPath();
  if (w.axis === 'h') { ctx.moveTo(0, edge); ctx.lineTo(W, edge); } else { ctx.moveTo(edge, 0); ctx.lineTo(edge, H); }
  ctx.stroke();
  ctx.restore();
  for (const c of w.gaps) {
    const a = wallArrowPos(w, c);
    ctx.globalAlpha = blink;
    drawArrow(a.x + a.mx * bob, a.y + a.my * bob, a.mx, a.my, 13, FX.foam);
    drawArrow(a.x + a.mx * (bob + 22), a.y + a.my * (bob + 22), a.mx, a.my, 9, FX.tide);
    ctx.globalAlpha = 1;
  }
}

function wavePath(w, a, b, lead) {
  const pts = [];
  for (let s = a; s <= b; s += 10) pts.push([s, lead + Math.sin(s * 0.06 + w.t * 9) * 3.5]);
  pts.push([b, lead + Math.sin(b * 0.06 + w.t * 9) * 3.5]);
  return pts;
}

function drawWallBody(w) {
  const back = w.p - w.dir * (w.th / 2 + 60), lead = w.p + w.dir * (w.th / 2 + 2);
  const xy = (along, across) => (w.axis === 'h' ? [along, across] : [across, along]);
  const grad = w.axis === 'h' ? ctx.createLinearGradient(0, back, 0, lead) : ctx.createLinearGradient(back, 0, lead, 0);
  grad.addColorStop(0, rgba(FX.tide, 0));
  grad.addColorStop(0.55, rgba(FX.tide, 0.28));
  grad.addColorStop(0.85, rgba(FX.tide, 0.82));
  grad.addColorStop(1, rgba(FX.foam, 0.95));
  for (const [a, b] of w.segs) {
    const wave = wavePath(w, a, b, lead);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(...xy(a, back));
    wave.forEach(([s, v]) => ctx.lineTo(...xy(s, v)));
    ctx.lineTo(...xy(b, back));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = FX.foam; ctx.lineWidth = 3;
    ctx.beginPath();
    wave.forEach(([s, v], i) => ctx[i ? 'lineTo' : 'moveTo'](...xy(s, v)));
    ctx.stroke();
    for (const end of [a, b]) {
      if (end <= 0 || end >= w.len) continue;
      ctx.fillStyle = FX.foam;
      ctx.beginPath(); ctx.arc(...xy(end, w.p), 6 + Math.sin(w.t * 12 + end) * 1.5, 0, TAU); ctx.fill();
    }
  }
}

function drawWalls(run) {
  for (const w of run.walls) (w.t < w.warn ? drawWallWarning : drawWallBody)(w);
}

function drawBoomBot(d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.globalAlpha = d.life < 1.5 ? 0.4 + 0.6 * Math.abs(Math.sin(d.life * 12)) : 1;
  viewCone(0, 0, d.ang, 70, 0.3, C.red, 0.28);
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.beginPath(); ctx.ellipse(3, 6, 13, 10, 0, 0, TAU); ctx.fill();
  ctx.rotate(d.ang);
  for (const side of [-1, 1]) drawBotWheel(d, side);
  ctx.fillStyle = '#3a2412';
  ctx.fillRect(-4, -9, 8, 18);
  const body = ctx.createRadialGradient(-3, -3, 1, 0, 0, 10);
  body.addColorStop(0, FX.razeHot); body.addColorStop(1, FX.raze);
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#2a1a0e';
  ctx.beginPath(); ctx.arc(5, 0, 4.5, -1.2, 1.2); ctx.closePath(); ctx.fill();
  additive(() => drawSprite(glowSprite(FX.raze, 14), 7, 0, 24));
  ctx.fillStyle = '#fff4e0';
  ctx.beginPath(); ctx.arc(6.5, 0, 2.2, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawBotWheel(d, side) {
  const y = side * 11;
  ctx.fillStyle = '#20262d';
  cutRect(-8, y - 4, 16, 8, 2); ctx.fill();
  ctx.strokeStyle = FX.raze; ctx.lineWidth = 1.2;
  cutRect(-8, y - 4, 16, 8, 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,194,122,.5)';
  for (let i = 0; i < 3; i++) ctx.fillRect(-7 + ((d.roll * 6 + i * 5.3) % 14), y - 3, 1.5, 6);
}

function drawDrones(run) {
  for (const d of run.drones) {
    if (d.state === 'live') { drawBoomBot(d); continue; }
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(d.t * 16);
    dtxt('!', d.mx, d.my + 12, 34, C.red, 'center');
    ctx.globalAlpha = 1;
  }
}

function drawKnife(x, y, ang, scale = 1) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang); ctx.scale(scale, scale);
  ctx.fillStyle = FX.white;
  ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-2, -3.5); ctx.lineTo(-8, 0); ctx.lineTo(-2, 3.5); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = C.red; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#2a333d'; ctx.fillRect(-13, -1.5, 6, 3);
  ctx.restore();
}

function drawBlades(run) {
  const p = run.player;
  for (const k of run.blades) {
    const charge = clamp(k.t / k.wind, 0, 1);
    for (let i = k.fired; i < k.n; i++) {
      const b = bladePos(k, i), bob = Math.sin(game.t * 8 + i) * 2;
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.35 * charge;
      ctx.strokeStyle = C.red; ctx.lineWidth = 1.2; ctx.setLineDash([4, 7]);
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.restore();
      additive(() => drawSprite(glowSprite(C.red, 16), b.x, b.y + bob, 26));
      drawKnife(b.x, b.y + bob, Math.atan2(p.y - b.y, p.x - b.x), 0.6 + 0.5 * ease(charge));
    }
  }
}

function drawBullets(run) {
  additive(() => {
    for (const b of run.bullets) {
      if (b.kind === 'knife') {
        ctx.strokeStyle = 'rgba(255,70,85,.5)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.06, b.y - b.vy * 0.06); ctx.stroke();
      }
      drawSprite(glowSprite(b.color, 16), b.x, b.y, b.r * 5.5);
    }
  });
  for (const b of run.bullets) {
    if (b.kind === 'knife') { drawKnife(b.x, b.y, b.ang); continue; }
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
    ctx.fillStyle = FX.white; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.45, 0, TAU); ctx.fill();
  }
}

function drawShards(run) {
  for (const s of run.shards) {
    const left = s.life - s.t;
    if (left < 1.5 && Math.floor(s.t * 10) % 2) continue;
    const y = s.y + Math.sin(s.t * 4) * 2.5;
    additive(() => drawSprite(glowSprite(C.amber, 24), s.x, y, 52));
    ctx.save();
    ctx.translate(s.x, y); ctx.rotate(s.spin + s.t * 1.5);
    ctx.fillStyle = C.amber;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 0); ctx.lineTo(0, 11); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe2a3';
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

// ============================================================ player
function drawCore(x, y, t) {
  const pulse = 1 + Math.sin(t * 8) * 0.12;
  additive(() => drawSprite(glowSprite(C.teal, 16), x, y, 30 * pulse));
  ctx.fillStyle = C.ink;
  ctx.beginPath(); ctx.arc(x, y, CORE_R + 2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#eafffb';
  ctx.beginPath(); ctx.arc(x, y, CORE_R, 0, TAU); ctx.fill();
}

function drawPlayer(run) {
  if (run.dying > 0) return;
  const p = run.player;
  for (const g of run.ghosts) {
    ctx.globalAlpha = (g.life / 0.16) * 0.25;
    ctx.fillStyle = C.teal;
    ctx.beginPath(); ctx.arc(g.x, g.y, 15, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = run.invuln > 0 && Math.floor(run.t * 14) % 2 === 0 ? 0.35 : 1;
  viewCone(p.x, p.y, p.a, 80, 0.48, C.teal, 0.25);
  drawToken(run.agent.token, p.x, p.y, 17, C.teal);
  ctx.globalAlpha = 1;
  drawCore(p.x, p.y, run.t);
}

function drawParticles(run) {
  additive(() => {
    for (const p of run.parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
    }
  });
}

function drawPops(run) {
  for (const p of run.pops) {
    ctx.globalAlpha = Math.min(1, (p.life / p.max) * 2);
    ctx.font = `700 ${p.size}px ${BODY}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,17,25,.85)'; ctx.lineJoin = 'round';
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}
