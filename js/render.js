'use strict';
// ===================== RENDER =====================
const cv = document.getElementById('view'), ctx = cv.getContext('2d');
const lightCv = document.createElement('canvas'), lctx = lightCv.getContext('2d');
let DPR = 1, SW = 0, SH = 0;
const CAM = { x: 0, y: 0, z: 2 };
const VIEW = { showTerr: true, showLabels: true, sel: null, follow: false, hover: null, alpha: 1 };
let terrainCv = null, terrMini = null, terrOverlay = null, terrOverlayVer = -1, borderPaths = null;

function resizeView() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  SW = window.innerWidth; SH = window.innerHeight;
  cv.width = SW * DPR; cv.height = SH * DPR; cv.style.width = SW + 'px'; cv.style.height = SH + 'px';
  lightCv.width = Math.ceil(SW / 2); lightCv.height = Math.ceil(SH / 2);
}

// ---------- Pra-render medan ----------
const TER_COL = ['#1d4b76', '#3a7cab', '#d6c389', '#5c9a46', '#3e7634', '#878c58', '#77716c'];
function buildTerrain() {
  const W = S.w, H = S.h, c = pixCanvas(W * TS, H * TS), x = c.getContext('2d'), rng = mulberry32(S.seed ^ 0x9e3779b9);
  const P = (col, X, Y, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(X, Y, w, h); };
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const t = S.terrain[ty * W + tx], px = tx * TS, py = ty * TS;
    P(TER_COL[t], px, py, TS, TS);
    const dots = (cols, n, w = 1, h = 1) => { for (let k = 0; k < n; k++) P(cols[Math.floor(rng() * cols.length)], px + Math.floor(rng() * (TS - w + 1)), py + Math.floor(rng() * (TS - h + 1)), w, h); };
    switch (t) {
      case T_DEEP: dots(['#1a4369', '#22547f'], 6, 2, 1); if (rng() < 0.15) dots(['#3a6c98'], 2, 3, 1); break;
      case T_SHAL: dots(['#3474a2', '#4688b6'], 6, 2, 1); if (rng() < 0.2) dots(['#6aa6cc'], 2, 3, 1); break;
      case T_SAND: dots(['#c8b37a', '#e4d4a0', '#cdb880'], 9); break;
      case T_GRASS: dots(['#68a852', '#4f8a3c', '#73b45a'], 10); if (rng() < 0.12) dots(['#f0e060', '#e070a0', '#ffffff', '#a0c0ff'], 2); if (rng() < 0.3) { const X = px + Math.floor(rng() * 12), Y = py + Math.floor(rng() * 12); P('#4a8436', X, Y + 1); P('#4a8436', X + 1, Y); P('#4a8436', X + 2, Y + 1); } break;
      case T_FOREST: dots(['#356a2e', '#4a843e', '#2e5f28'], 12); break;
      case T_HILL: P('#9aa068', px + 2, py + 5, 8, 2); P('#9aa068', px + 4, py + 4, 4, 1); P('#6e7448', px + 2, py + 7, 9, 1); P('#9aa068', px + 9, py + 10, 5, 2); P('#6e7448', px + 9, py + 12, 6, 1); dots(['#7e8450', '#94996a'], 5); break;
      case T_MOUNT: {
        P('#5e5854', px, py + 12, TS, 4);
        for (let r = 0; r < 12; r++) { const hw = Math.round((r + 1) * 0.65); P(r < 4 ? '#eeeeee' : '#8e8882', px + 8 - hw, py + r + 1, hw, 1); P(r < 4 ? '#d0d0d4' : '#625c58', px + 8, py + r + 1, hw, 1); }
        break;
      }
    }
    if (t === T_DEEP || t === T_SHAL) { // buih di tepi pantai
      const land = (dx, dy) => inB(tx + dx, ty + dy) && TER_COST[S.terrain[(ty + dy) * W + tx + dx]] > 0 || (inB(tx + dx, ty + dy) && S.terrain[(ty + dy) * W + tx + dx] === T_MOUNT);
      if (land(0, -1)) P('#a8d4ea', px, py, TS, 1);
      if (land(0, 1)) P('#a8d4ea', px, py + TS - 1, TS, 1);
      if (land(-1, 0)) P('#a8d4ea', px, py, 1, TS);
      if (land(1, 0)) P('#a8d4ea', px + TS - 1, py, 1, TS);
    }
  }
  terrainCv = c;
  terrMini = pixCanvas(W, H);
  const mx = terrMini.getContext('2d'), img = mx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) { const [r, g, b] = hexRgb(TER_COL[S.terrain[i]]); img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255; }
  mx.putImageData(img, 0, 0);
  terrOverlay = pixCanvas(W, H); terrOverlayVer = -1;
}
function updateTerritoryOverlay() {
  if (terrOverlayVer === S.terrVersion) return;
  terrOverlayVer = S.terrVersion;
  const W = S.w, H = S.h, x = terrOverlay.getContext('2d'), img = x.createImageData(W, H);
  const cols = S.factions.map(f => hexRgb(f.color));
  for (let i = 0; i < W * H; i++) { const o = S.territory[i]; if (o < 0) continue; const c = cols[o]; img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = 46; }
  x.putImageData(img, 0, 0);
  borderPaths = S.factions.map(() => new Path2D());
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
    const o = S.territory[y * W + xx]; if (o < 0) continue;
    const p = borderPaths[o], X = xx * TS, Y = y * TS;
    if (xx + 1 >= W || S.territory[y * W + xx + 1] !== o) { p.moveTo(X + TS, Y); p.lineTo(X + TS, Y + TS); }
    if (xx - 1 < 0 || S.territory[y * W + xx - 1] !== o) { p.moveTo(X, Y); p.lineTo(X, Y + TS); }
    if (y + 1 >= H || S.territory[(y + 1) * W + xx] !== o) { p.moveTo(X, Y + TS); p.lineTo(X + TS, Y + TS); }
    if (y - 1 < 0 || S.territory[(y - 1) * W + xx] !== o) { p.moveTo(X, Y); p.lineTo(X + TS, Y); }
  }
}

// ---------- Elemen ----------
// jembatan: geladak papan di atas air, arahnya mengikuti daratan/jembatan di sebelahnya
function drawBridge(b) {
  const px = b.x * TS, py = b.y * TS;
  const link = (dx, dy) => { const x = b.x + dx, y = b.y + dy; if (!inB(x, y)) return false; const j = tI(x, y); if (TER_COST[S.terrain[j]]) return true; const e = S.byId.get(S.block[j]); return !!(e && e.kind === 'bld' && BT[e.type].bridge); };
  const horiz = (link(1, 0) || link(-1, 0)) && !(link(0, 1) && link(0, -1));
  ctx.globalAlpha = b.done ? 1 : 0.35 + 0.5 * Math.min(1, b.prog / BT.jembatan.time);
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  if (horiz) ctx.fillRect(px, py + 4, TS, TS - 6); else ctx.fillRect(px + 3, py + 1, TS - 6, TS);
  for (let k = 0; k < 5; k++) {
    ctx.fillStyle = k % 2 ? '#9a6a38' : '#8a5a2b';
    if (horiz) ctx.fillRect(px + k * 3.2, py + 3, 3, TS - 7); else ctx.fillRect(px + 3, py + k * 3.2, TS - 6, 3);
  }
  ctx.fillStyle = '#5a3a1e';
  if (horiz) { ctx.fillRect(px, py + 2, TS, 1.5); ctx.fillRect(px, py + TS - 4.5, TS, 1.5); }
  else { ctx.fillRect(px + 2, py, 1.5, TS); ctx.fillRect(px + TS - 3.5, py, 1.5, TS); }
  ctx.globalAlpha = 1;
  if (b.hp < b.maxhp && b.done && CAM.z > 1.1) bar(px + 2, py - 2, TS - 4, b.hp / b.maxhp, '#5fd36e');
}
function drawFarm(b) {
  const px = b.x * TS, py = b.y * TS, w = b.w * TS, h = b.h * TS, s = seasonIdx();
  ctx.fillStyle = '#6e4c2a'; ctx.fillRect(px + 1, py + 1, w - 2, h - 2);
  const prog = b.done ? 1 : b.prog / BT.ladang.time;
  for (let r = 0; r < 6; r++) {
    const y = py + 4 + r * 7.5;
    ctx.fillStyle = '#563a1e'; ctx.fillRect(px + 3, y + 3, w - 6, 1);
    if (!b.done || s === 3) continue;
    const col = s === 0 ? '#7ccc5a' : s === 1 ? '#4aa83a' : '#dcb444', tall = s === 0 ? 2 : 3;
    for (let k = 0; k < 10; k++) { ctx.fillStyle = col; ctx.fillRect(px + 4 + k * 4, y + 3 - tall, 2, tall); if (s === 2 && k % 2) { ctx.fillStyle = '#f0d060'; ctx.fillRect(px + 4 + k * 4, y - 1, 2, 1); } }
  }
  if (s === 3) { ctx.fillStyle = 'rgba(240,245,255,.45)'; ctx.fillRect(px + 1, py + 1, w - 2, h - 2); }
  ctx.fillStyle = '#8a5a2b';
  for (const [X, Y] of [[0, 0], [w - 2, 0], [0, h - 3], [w - 2, h - 3]]) ctx.fillRect(px + X, py + Y, 2, 3);
  ctx.fillRect(px, py + 1, w, 1); ctx.fillRect(px, py + h - 2, w, 1);
  if (!b.done) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(px, py, w, h * (1 - prog)); }
}
function drawBuilding(b) {
  if (BT[b.type].farm) return;
  const f = S.factions[b.f];
  const key = b.type === 'tembok' && b.stone ? 'tembokBatu' : b.type;
  const spr = bldSprite(key, f.color), ex = BLD_EXTRA[key] || 0;
  const px = b.x * TS, py = b.y * TS - ex;
  if (!b.done) {
    const prog = Math.min(1, b.prog / BT[b.type].time);
    ctx.fillStyle = 'rgba(90,60,30,.55)'; ctx.fillRect(b.x * TS, b.y * TS, b.w * TS, b.h * TS);
    const sh = Math.max(1, Math.round(spr.height * prog));
    ctx.globalAlpha = 0.9;
    ctx.drawImage(spr, 0, spr.height - sh, spr.width, sh, px, py + spr.height - sh, spr.width, sh);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#c8a060'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k <= b.w * 2; k++) { ctx.moveTo(b.x * TS + k * 8 + 0.5, b.y * TS + b.h * TS); ctx.lineTo(b.x * TS + k * 8 + 0.5, b.y * TS - 4); }
    ctx.moveTo(b.x * TS, b.y * TS + 2.5); ctx.lineTo(b.x * TS + b.w * TS, b.y * TS + 2.5);
    ctx.stroke();
  } else ctx.drawImage(spr, px, py);
  if (b === VIEW.sel) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.5; ctx.strokeRect(b.x * TS - 1, b.y * TS - 1, b.w * TS + 2, b.h * TS + 2); }
  if (b.hp < b.maxhp && b.done && CAM.z > 0.8) bar(b.x * TS, py - 4, b.w * TS, b.hp / b.maxhp);
  if (b.queue.length && CAM.z > 1.2) { const q = b.queue[0]; bar(b.x * TS + 4, b.y * TS + b.h * TS + 2, b.w * TS - 8, 1 - q.t / UT[q.type].time, '#7fb6ff'); }
}
function bar(x, y, w, p, col) {
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = col || (p > 0.5 ? '#5fd36e' : p > 0.25 ? '#f2c12e' : '#ef5b4b'); ctx.fillRect(x, y, w * clamp(p, 0, 1), 2);
}
function drawRes(r) {
  const winter = seasonIdx() === 3;
  const water = r.res === 'ikan' || r.res === 'kawanan' || r.res === 'mutiara', blink = (S.t * 0.5 + r.id) % 6 < 2 ? 1 : 0;
  const spr = resSprite(r.res, r.res === 'pohon' ? r.variant : water ? (r.res === 'mutiara' ? (r.amt > r.max * 0.25 ? 1 : 0) : blink) : r.variant, winter && (r.res === 'pohon' || r.res === 'semak'));
  const x = r.x * TS + TS / 2 - spr.width / 2, y = water ? r.y * TS + TS / 2 - spr.height / 2 + 1 : r.y * TS + TS - spr.height + 1;
  ctx.drawImage(spr, Math.round(x), Math.round(y));
  if (r === VIEW.sel) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1; ctx.strokeRect(r.x * TS, r.y * TS, TS, TS); }
}
const TOOL_COL = { wood: '#9a9aa2', stone: '#7a7a82', gold: '#7a7a82', food: '#9a9aa2' };
function drawUnit(u) {
  if (UT[u.type].naval) return drawBoat(u);
  const f = u.f >= 0 ? S.factions[u.f] : null;
  const walk = u.moving && (Math.floor(u.anim) % 2 === 1);
  const spr = unitSprite(u.type, f ? f.color : '#888', u.v, walk);
  const jx = ((u.id * 7) % 5 - 2) * 0.8;
  const [ix, iy] = interpPos(u.px, u.py, u.x, u.y, VIEW.alpha);
  const cx = ix * TS + jx, by = iy * TS + 4;
  if (u === VIEW.sel) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, by, 6, 2.5, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(Math.round(cx - spr.width / 2 + 1), Math.round(by - 1), spr.width - 2, 2);
  const sleepOut = u.state === 'sleep';
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(by));
  if (u.face < 0) ctx.scale(-1, 1);
  if (sleepOut) { ctx.rotate(Math.PI / 2); ctx.drawImage(spr, -spr.width / 2 - 2, -spr.height / 2 - 2); }
  else {
    ctx.drawImage(spr, -Math.floor(spr.width / 2), -spr.height);
    // alat / senjata
    const T = UT[u.type];
    const swing = u.atk > 0 ? (1 - u.atk / 0.3) : -0.3;
    if (u.type === 'warga' && (u.atk > 0 || u.state === 'fight')) {
      ctx.save(); ctx.translate(3, -6); ctx.rotate(-1.1 + swing * 1.8);
      ctx.fillStyle = '#7a4e26'; ctx.fillRect(0, -1, 5, 1);
      const st = u.state;
      ctx.fillStyle = st === 'build' ? '#5a5a62' : st === 'farm' ? '#8a8a90' : TOOL_COL[u.ctype] || '#9a9aa2';
      if (st === 'build') ctx.fillRect(4, -2, 2, 3); else if (st === 'farm') ctx.fillRect(4, -1, 1, 3); else ctx.fillRect(4, -3, 1, 4);
      ctx.restore();
    } else if (u.type === 'prajurit' || u.type === 'kepala' || u.type === 'ksatria') {
      ctx.save(); ctx.translate(u.type === 'ksatria' ? 5 : 3, u.type === 'ksatria' ? -7 : -5); ctx.rotate(-1.2 + swing * 1.9);
      ctx.fillStyle = '#5a3a1e'; ctx.fillRect(0, -0.5, 2, 1);
      ctx.fillStyle = '#d8dde4'; ctx.fillRect(2, -0.5, u.type === 'ksatria' ? 7 : 5, 1);
      ctx.restore();
    }
  }
  ctx.restore();
  if (u.carry > 0) { ctx.fillStyle = CARRY_COL[u.ctype] || '#fff'; ctx.fillRect(Math.round(cx - 1.5), Math.round(by - spr.height - 4), 3, 3); }
  if (sleepOut) { ctx.fillStyle = '#fff'; ctx.font = '5px monospace'; ctx.fillText('z', cx + 3, by - 8 - (S.t * 2 % 3)); }
  if (u.hp < u.maxhp && CAM.z > 1.1) bar(cx - 5, by - spr.height - 2, 10, u.hp / u.maxhp);
}

// kapal: terayun ombak, riak di belakang saat bergerak
function drawBoat(u) {
  const f = S.factions[u.f], spr = unitSprite(u.type, f ? f.color : '#888', 0, false);
  const [ix, iy] = interpPos(u.px, u.py, u.x, u.y, VIEW.alpha);
  const bob = Math.sin(S.t * 2.6 + u.id) * 0.7, cx = ix * TS, by = iy * TS + 5 + bob;
  if (u.moving) {
    ctx.strokeStyle = 'rgba(220,240,255,.55)'; ctx.lineWidth = 1; ctx.beginPath();
    const back = -u.face * spr.width * 0.5;
    ctx.moveTo(cx + back * 0.6, by - 1); ctx.lineTo(cx + back * 1.6, by - 3);
    ctx.moveTo(cx + back * 0.6, by + 1); ctx.lineTo(cx + back * 1.6, by + 3);
    ctx.stroke();
  }
  if (u === VIEW.sel) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, by - 1, spr.width * 0.6, 3.5, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.save(); ctx.translate(Math.round(cx), Math.round(by));
  if (u.face < 0) ctx.scale(-1, 1);
  ctx.drawImage(spr, -Math.floor(spr.width / 2), -spr.height);
  ctx.restore();
  if (u.carry > 0) { ctx.fillStyle = CARRY_COL[u.ctype] || '#fff'; ctx.fillRect(Math.round(cx - 1.5), Math.round(by - spr.height - 4), 3, 3); }
  if (u.cargo && u.cargo.length && CAM.z > 0.9) { ctx.fillStyle = 'rgba(10,14,22,.8)'; ctx.fillRect(cx + 5, by - spr.height - 3, 9, 7); ctx.fillStyle = '#fff'; ctx.font = '6px system-ui'; ctx.fillText(String(u.cargo.length), cx + 7, by - spr.height + 3); }
  if (u.hp < u.maxhp && CAM.z > 1.1) bar(cx - 6, by - spr.height - 2, 12, u.hp / u.maxhp);
}

// ---------- Cahaya malam ----------
function darkness() {
  const h = hourOf(), D = 0.62;
  if (h >= 21 || h < 4.5) return D;
  if (h >= 18) return (h - 18) / 3 * D;
  if (h < 7) return (7 - h) / 2.5 * D;
  return 0;
}
const LIGHT_R = { balai: 5.5, benteng: 5.5, rumah: 2.6, menara: 3.4, barak: 3, monumen: 5 };
function drawLighting(d, vx0, vy0, vx1, vy1) {
  if (d <= 0.01) return;
  const lw = lightCv.width, lh = lightCv.height, sc = 0.5;
  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, lw, lh);
  lctx.fillStyle = `rgba(8,12,38,${d})`; lctx.fillRect(0, 0, lw, lh);
  lctx.globalCompositeOperation = 'destination-out';
  const toS = (wx, wy) => [((wx - CAM.x) * CAM.z + SW / 2) * sc, ((wy - CAM.y) * CAM.z + SH / 2) * sc];
  for (const b of S.buildings) {
    if (!b.done || !LIGHT_R[b.type]) continue;
    const cx = (b.x + b.w / 2) * TS, cy = (b.y + b.h / 2) * TS, r = LIGHT_R[b.type] * TS;
    if (cx + r < vx0 || cx - r > vx1 || cy + r < vy0 || cy - r > vy1) continue;
    const [sx, sy] = toS(cx, cy), sr = r * CAM.z * sc * (0.95 + 0.05 * Math.sin(S.t * 6 + b.id));
    const g = lctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g; lctx.beginPath(); lctx.arc(sx, sy, sr, 0, Math.PI * 2); lctx.fill();
  }
  for (const p of S.projectiles) { const [ix, iy] = interpPos(p.px, p.py, p.x, p.y, VIEW.alpha, Infinity), [sx, sy] = toS(ix * TS, iy * TS); lctx.fillStyle = 'rgba(0,0,0,.5)'; lctx.beginPath(); lctx.arc(sx, sy, 3, 0, 7); lctx.fill(); }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lightCv, 0, 0, cv.width, cv.height);
  // cahaya hangat
  ctx.globalCompositeOperation = 'lighter';
  for (const b of S.buildings) {
    if (!b.done || !LIGHT_R[b.type]) continue;
    const cx = (b.x + b.w / 2) * TS, cy = (b.y + b.h / 2) * TS;
    if (cx < vx0 - 80 || cx > vx1 + 80 || cy < vy0 - 80 || cy > vy1 + 80) continue;
    const sx = ((cx - CAM.x) * CAM.z + SW / 2) * DPR, sy = ((cy - CAM.y) * CAM.z + SH / 2) * DPR, r = LIGHT_R[b.type] * TS * CAM.z * DPR * 0.6;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(255,170,60,${0.28 * d})`); g.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

// ---------- Cuaca ----------
const WEATHER_P = Array.from({ length: 220 }, () => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() }));
function drawWeather(rdt) {
  const w = S.weather.type;
  if (w === 'cerah') return;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (w === 'hujan') {
    ctx.fillStyle = 'rgba(40,60,90,.12)'; ctx.fillRect(0, 0, SW, SH);
    ctx.strokeStyle = 'rgba(180,200,230,.45)'; ctx.lineWidth = 1; ctx.beginPath();
    for (const p of WEATHER_P) { p.y += rdt * 1.6 * p.s; p.x += rdt * 0.25; if (p.y > 1) { p.y -= 1; p.x = Math.random(); } if (p.x > 1) p.x -= 1; const x = p.x * SW, y = p.y * SH; ctx.moveTo(x, y); ctx.lineTo(x - 3, y - 10 * p.s); }
    ctx.stroke();
  } else if (w === 'salju') {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (const p of WEATHER_P) { p.y += rdt * 0.12 * p.s; p.x += Math.sin(p.y * 20 + p.s * 9) * rdt * 0.02; if (p.y > 1) { p.y -= 1; p.x = Math.random(); } if (p.x < 0) p.x += 1; if (p.x > 1) p.x -= 1; ctx.fillRect(p.x * SW, p.y * SH, 2 * p.s, 2 * p.s); }
  }
}

// ---------- Render utama ----------
function render(rdt) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b1622'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!S || !terrainCv) return;
  const z = CAM.z;
  // diperbesar jauh: piksel tajam. Zoom jauh (skala layar < 2 piksel per piksel peta): tanpa penghalusan, piksel yang
  // terambil berganti tiap kamera bergeser sepersekian piksel → gambar berkedip/bergetar saat kamera sinema meluncur
  // pelan (terukur 5–15× lebih banyak piksel meloncat). Maka haluskan di bawah skala 2.
  ctx.imageSmoothingEnabled = z * DPR < 2;
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (SW / 2 - CAM.x * z), DPR * (SH / 2 - CAM.y * z));
  const vx0 = CAM.x - SW / 2 / z, vy0 = CAM.y - SH / 2 / z, vx1 = CAM.x + SW / 2 / z, vy1 = CAM.y + SH / 2 / z;
  const sx = clamp(Math.floor(vx0) - 2, 0, terrainCv.width), sy = clamp(Math.floor(vy0) - 2, 0, terrainCv.height);
  const ex = clamp(Math.ceil(vx1) + 2, 0, terrainCv.width), ey = clamp(Math.ceil(vy1) + 2, 0, terrainCv.height);
  if (ex > sx && ey > sy) ctx.drawImage(terrainCv, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
  if (seasonIdx() === 3) { ctx.fillStyle = 'rgba(235,242,255,.3)'; ctx.fillRect(sx, sy, ex - sx, ey - sy); }
  updateTerritoryOverlay();
  if (VIEW.showTerr) {
    ctx.drawImage(terrOverlay, 0, 0, S.w, S.h, 0, 0, S.w * TS, S.h * TS);
    ctx.lineWidth = Math.max(1, 1.5 / z);
    S.factions.forEach((f, k) => { if (borderPaths && borderPaths[k]) { ctx.strokeStyle = rgba(f.color, 0.85); ctx.stroke(borderPaths[k]); } });
  }
  const inView = (x, y, m = 3) => x > vx0 / TS - m && x < vx1 / TS + m && y > vy0 / TS - m && y < vy1 / TS + m + 2;
  // lapisan tanah: ladang, puing, makam, perkemahan
  for (const b of S.buildings) if (inView(b.x, b.y)) { if (BT[b.type].farm) drawFarm(b); else if (BT[b.type].bridge) drawBridge(b); }
  for (const mk of S.marks) {
    if (!inView(mk.x, mk.y)) continue;
    const a = 1 - (S.t - mk.t) / (mk.kind === 'puing' ? DAY * 1.5 : DAY * 0.8);
    ctx.globalAlpha = clamp(a, 0, 1);
    if (mk.kind === 'puing') { ctx.fillStyle = '#5a5048'; for (let k = 0; k < mk.w * mk.h * 5; k++) ctx.fillRect(mk.x * TS + ((k * 37) % (mk.w * TS)), mk.y * TS + ((k * 53) % (mk.h * TS)), 2, 2); }
    else { ctx.fillStyle = '#9a9aa0'; ctx.fillRect(mk.x * TS - 0.5, mk.y * TS - 5, 1.5, 6); ctx.fillRect(mk.x * TS - 2, mk.y * TS - 3.5, 4.5, 1.5); }
    ctx.globalAlpha = 1;
  }
  for (const f of S.factions) if (f.alive && f.camp && inView(f.camp.x, f.camp.y)) { const x = f.camp.x * TS, y = f.camp.y * TS; ctx.fillStyle = '#5a3a1e'; ctx.fillRect(x - 3, y, 6, 2); ctx.fillStyle = S.t * 8 % 2 < 1 ? '#ff9a30' : '#ffcc40'; ctx.fillRect(x - 1, y - 3, 2, 3); }
  // objek terurut kedalaman
  const objs = [];
  for (const r of S.resources) if (inView(r.x, r.y)) objs.push([r.y + 1, 0, r]);
  for (const b of S.buildings) if (!BT[b.type].farm && !BT[b.type].bridge && inView(b.x, b.y, 5)) objs.push([b.y + b.h, 1, b]);
  for (const u of S.units) if (!u.hidden && !u.dead && inView(u.x, u.y)) objs.push([u.y + 0.2, 2, u]);
  objs.sort((a, b) => a[0] - b[0]);
  for (const o of objs) { if (o[1] === 0) drawRes(o[2]); else if (o[1] === 1) drawBuilding(o[2]); else drawUnit(o[2]); }
  // proyektil & partikel
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1; ctx.beginPath();
  for (const p of S.projectiles) { const [ix, iy] = interpPos(p.px, p.py, p.x, p.y, VIEW.alpha, Infinity), x = ix * TS, y = iy * TS, a = p.ang || 0; ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a) * 5, y - Math.sin(a) * 5); }
  ctx.stroke();
  for (const p of S.particles) { ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.col; ctx.fillRect(p.x * TS, p.y * TS, 1.5, 1.5); }
  ctx.globalAlpha = 1;
  // sasaran kampanye militer faksi terpilih
  drawLighting(darkness(), vx0, vy0, vx1, vy1);
  drawWeather(rdt);
  // label desa (ruang layar)
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (VIEW.showLabels) {
    ctx.font = 'bold 12px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const b of S.buildings) {
      if (b.type !== 'balai' || !inView(b.x, b.y, 2)) continue;
      const f = S.factions[b.f], X = (b.x * TS + 24 - CAM.x) * z + SW / 2, Y = (b.y * TS - 18 - CAM.y) * z + SH / 2;
      const txt = `${f.name} · ${f.pop || 0}`, w = ctx.measureText(txt).width + 16;
      ctx.fillStyle = 'rgba(10,14,22,.75)'; ctx.fillRect(X - w / 2, Y - 9, w, 18);
      ctx.fillStyle = f.color; ctx.fillRect(X - w / 2, Y - 9, 4, 18);
      ctx.fillStyle = '#fff'; ctx.fillText(txt, X + 2, Y + 1);
    }
  }
}

// ---------- Peta mini ----------
const mini = document.getElementById('mini'), mctx = mini.getContext('2d');
function setupMini() {
  const w = SW < 700 ? 150 : 220, h = Math.round(w * S.h / S.w);
  mini.width = w * DPR; mini.height = h * DPR; mini.style.width = w + 'px'; mini.style.height = h + 'px';
}
function drawMini() {
  if (!S || !terrMini) return;
  const w = mini.width, h = mini.height, sx = w / S.w, sy = h / S.h;
  mctx.imageSmoothingEnabled = false;
  mctx.drawImage(terrMini, 0, 0, w, h);
  mctx.drawImage(terrOverlay, 0, 0, w, h);
  mctx.drawImage(terrOverlay, 0, 0, w, h);
  for (const b of S.buildings) { mctx.fillStyle = BT[b.type].bridge ? '#8a5a2b' : S.factions[b.f].color; mctx.fillRect(b.x * sx, b.y * sy, Math.max(2, b.w * sx), Math.max(2, b.h * sy)); }
  for (const u of S.units) { if (u.hidden) continue; mctx.fillStyle = u.f < 0 ? '#c8a070' : UT[u.type].mil ? '#fff' : S.factions[u.f].color; mctx.fillRect(u.x * sx - 0.5, u.y * sy - 0.5, 1.5 * DPR, 1.5 * DPR); }
  const vw = SW / CAM.z / TS * sx, vh = SH / CAM.z / TS * sy;
  mctx.strokeStyle = '#ffe066'; mctx.lineWidth = DPR; mctx.strokeRect(CAM.x / TS * sx - vw / 2, CAM.y / TS * sy - vh / 2, vw, vh);
}
