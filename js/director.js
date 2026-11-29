'use strict';
// ===================== SUTRADARA KAMERA (mode sinema) =====================
// Memilih "adegan" untuk ditonton tanpa disentuh: peristiwa penting dari kronik didatangi lebih dulu,
// di sela-selanya bergiliran pertempuran, kapal, desa, satu tokoh, dan pemandangan seluruh dunia.
// Waktu adegan memakai waktu nyata (DIR.t), bukan waktu simulasi, supaya nyaman ditonton di kecepatan berapa pun.
const DIR = { on: false, shot: null, t: 0, queue: [], n: 0, vi: 0, last: {} };
const DIR_HI = /perang|mendaratkan|ditaklukkan|musnah|gugur|dihancurkan|menghancurkan|tenggelam/i;
const DIR_MID = /memasuki zaman|desa baru|ekspedisi|memberangkatkan|menyelesaikan|jembatan|berdamai|persekutuan|kelaparan|membela|pengembara|tembok|menjemput|balai desa baru|kekuatan terbesar|menguasai|bersekutu menghadapi/i;
const DIR_DIPLO = /menyatakan perang|berdamai|persekutuan|bertemu|bubar|membela/i;
const DIR_ORDER = ['battle', 'village', 'ship', 'follow', 'battle', 'village', 'overview'];
const FIGHT_STATES = new Set(['engage', 'fight']);

function dirPriority(text) { return DIR_HI.test(text) ? 3 : DIR_MID.test(text) ? 2 : 1; }
function dirReset() { DIR.shot = null; DIR.t = 0; DIR.queue = []; DIR.n = 0; DIR.last = {}; }
// entri kronik baru → antrean peristiwa (hanya yang punya lokasi & cukup penting)
function dirOnChron(e) {
  if (!DIR.on || !e || !(e.x >= 0)) return;
  const p = dirPriority(e.text);
  if (p < 2) return;
  // peristiwa diplomasi dicatat di titik tengah dua desa (bisa jatuh di laut/pulau kosong) → tampilkan desa pemrakarsanya
  if (DIR_DIPLO.test(e.text) && e.f >= 0 && S.factions[e.f]) { const h = S.factions[e.f].home; e = Object.assign({}, e, { x: h.x, y: h.y + 1 }); }
  DIR.queue.push({ e, p, at: DIR.t });
  DIR.queue.sort((a, b) => b.p - a.p || a.at - b.at);
  if (DIR.queue.length > 6) DIR.queue.length = 6;
}
// dipanggil tiap frame selama mode sinema
function dirUpdate(rdt) {
  DIR.t += rdt;
  DIR.queue = DIR.queue.filter(q => DIR.t - q.at < 25); // peristiwa basi dilewati
  const s = DIR.shot, top = DIR.queue[0], age = s ? DIR.t - s.start : Infinity;
  const interrupt = top && s && ((top.p > (s.p || 0) && age > 2.5) || (s.kind !== 'event' && age > 4));
  if (!s || age >= s.dur || interrupt || (s.follow != null && !followTarget(s))) DIR.shot = dirNextShot();
  return DIR.shot;
}
function dirNextShot() {
  DIR.n++;
  const q = DIR.queue.shift();
  if (q) return { kind: 'event', x: q.e.x, y: q.e.y, z: 2.3, dur: q.p === 3 ? 11 : 9, p: q.p, text: q.e.text, f: q.e.f, start: DIR.t };
  for (let k = 0; k < DIR_ORDER.length; k++) {
    const shot = makeShot(DIR_ORDER[(DIR.n + k) % DIR_ORDER.length]);
    if (shot) { shot.start = DIR.t; return shot; }
  }
  const o = makeShot('overview'); o.start = DIR.t; return o;
}
const facName = id => (id >= 0 && S.factions[id] ? S.factions[id].name : '');
const unitTask = u => (typeof taskText === 'function' ? taskText(u) : u.state);
function makeShot(kind) {
  if (!S) return null;
  if (kind === 'battle') {
    const b = dirFindBattle();
    if (!b) return null;
    return { kind, x: b.x, y: b.y, z: 2.2, dur: 10, f: b.a, text: `⚔️ Pertempuran ${facName(b.a)}${b.b >= 0 ? ' melawan ' + facName(b.b) : ''}` };
  }
  if (kind === 'ship') {
    const ships = S.units.filter(u => !u.dead && UT[u.type].naval && (u.moving || u.mission || u.state === 'engage') && u.id !== DIR.last.ship);
    if (!ships.length) return null;
    ships.sort((a, b) => shipInterest(b) - shipInterest(a));
    const u = ships[0]; DIR.last.ship = u.id;
    return { kind, follow: u.id, z: 2.6, dur: 9, f: u.f };
  }
  if (kind === 'village') {
    const alive = S.factions.filter(f => f.alive);
    if (!alive.length) return null;
    const f = alive[DIR.vi++ % alive.length];
    return { kind, x: f.home.x, y: f.home.y + 1, z: 1.7, dur: 8, f: f.id };
  }
  if (kind === 'follow') {
    const cand = S.units.filter(u => !u.dead && !u.hidden && u.f >= 0 && !UT[u.type].naval && u.type !== 'anak' && (u.moving || u.state === 'harvest' || u.state === 'build' || u.state === 'farm') && u.id !== DIR.last.follow);
    if (!cand.length) return null;
    const u = cand[Math.floor(Math.random() * cand.length)]; DIR.last.follow = u.id;
    return { kind, follow: u.id, z: 3.2, dur: 8, f: u.f };
  }
  // pemandangan seluruh dunia
  const z = clamp(Math.min(SW / (S.w * TS), SH / (S.h * TS)) * 0.95, 0.3, 1.2);
  return { kind: 'overview', x: S.w / 2, y: S.h / 2, z: Math.min(z, 0.99), dur: 7, f: -1 };
}
const shipInterest = u => (u.state === 'engage' ? 4 : 0) + (u.mission && u.mission.kind === 'invade' ? 3 : 0) + (u.cargo && u.cargo.length ? 2 : 0) + (UT[u.type].fishing ? 0 : 1);
// pusat pertempuran: kumpulan unit yang sedang bertarung/terkena serangan (≥3 dalam radius 8)
function dirFindBattle() {
  const fighters = S.units.filter(u => !u.dead && !u.hidden && u.f >= 0 && (FIGHT_STATES.has(u.state) || S.t - u.lastHit < 4));
  let best = null, bn = 2;
  for (const u of fighters) {
    let n = 0, sx = 0, sy = 0; const fac = {};
    for (const o of fighters) if (dist2(u.x, u.y, o.x, o.y) < 64) { n++; sx += o.x; sy += o.y; fac[o.f] = (fac[o.f] || 0) + 1; }
    if (n > bn) {
      bn = n;
      const ids = Object.keys(fac).map(Number).sort((a, b) => fac[b] - fac[a]);
      best = { x: sx / n, y: sy / n, n, a: ids[0], b: ids.length > 1 ? ids[1] : -1 };
    }
  }
  return best;
}
// unit yang diikuti (penumpang kapal → kapalnya); null bila sudah tiada
function followTarget(s) {
  const u = S.byId.get(s.follow);
  if (!u || u.dead) return null;
  if (u.hidden && u.aboard) return S.byId.get(u.aboard) || null;
  return u;
}
// teks bawah untuk adegan (diperbarui terus untuk adegan yang hidup)
function dirText(s) {
  if (!s) return '';
  if (s.text) return s.text;
  if (s.kind === 'village') { const f = S.factions[s.f]; return f ? `🏘️ ${f.name} · ${f.pop || 0} jiwa — ${f.mode}` : ''; }
  if (s.kind === 'overview') return `🌍 Tahun ${yearNum()} · Hari ${dayNum()} — ${S.factions.filter(f => f.alive).length} suku bertahan`;
  const u = followTarget(s);
  if (!u) return '';
  const U = UT[u.type];
  if (U.naval) return `⛵ ${U.name} ${facName(u.f)} — ${unitTask(u)}`;
  return `👤 ${u.name}, ${u.type === 'warga' && u.job && typeof JOB_NAME !== 'undefined' ? JOB_NAME[u.job].toLowerCase() : U.name.toLowerCase()} ${facName(u.f)} — ${unitTask(u)}`;
}
// gerak kamera halus menuju adegan; bila jauh, mundur (zoom keluar) dulu lalu mendekat
function dirApplyCamera(rdt) {
  const s = DIR.shot;
  if (!s) return;
  let tx, ty;
  if (s.follow != null) { const u = followTarget(s); if (!u) return; const p = typeof interpPos === 'function' && typeof VIEW !== 'undefined' ? interpPos(u.px, u.py, u.x, u.y, VIEW.alpha) : [u.x, u.y]; tx = p[0] * TS; ty = p[1] * TS; }
  else { tx = s.x * TS; ty = s.y * TS; }
  // sasaran dekat tepi dunia: batas peta menahan kamera sebelum tepat di atasnya. Tuju titik terdekat yang bisa dicapai
  // pada zoom adegan; tanpa ini jaraknya tak pernah habis → kamera terus mundur ke zoom terjauh sambil merayap (bergetar).
  [tx, ty] = clampCamPos(tx, ty, s.z, SW, SH, S.w * TS, S.h * TS);
  const dx = tx - CAM.x, dy = ty - CAM.y, d = Math.hypot(dx, dy), half = Math.min(SW, SH) / 2 / CAM.z;
  let tz = s.z;
  if (d > half * 1.2) tz = Math.min(tz, clamp(Math.min(SW, SH) / (d * 2.4), 0.45, s.z));
  const kp = 1 - Math.exp(-rdt * 1.6), kz = 1 - Math.exp(-rdt * 1.3);
  CAM.x += dx * kp; CAM.y += dy * kp; CAM.z += (tz - CAM.z) * kz;
}
