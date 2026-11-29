'use strict';
// ===================== SIMULASI: definisi, unit, bangunan, pertempuran =====================
const DAY = 120;            // detik simulasi per hari
const SEASON_DAYS = 5;      // hari per musim
const SEASONS = ['Musim Semi', 'Musim Panas', 'Musim Gugur', 'Musim Dingin'];
const SEASON_ICON = ['🌸', '☀️', '🍂', '❄️'];

const BT = {
  balai:   { name: 'Balai Desa',      w: 3, h: 3, hp: 1800, cost: { wood: 220, stone: 30 }, time: 70, pop: 6, drop: true, influence: 13, armor: 4, shoot: { r: 6, dmg: 5, cd: 1.8 }, light: true, shelter: 12 },
  rumah:   { name: 'Rumah',           w: 2, h: 2, hp: 320,  cost: { wood: 35 },  time: 14, pop: 4, influence: 5, armor: 1, light: true },
  gudang:  { name: 'Gudang',          w: 2, h: 2, hp: 420,  cost: { wood: 60 },  time: 16, drop: true, influence: 7, armor: 1 },
  ladang:  { name: 'Ladang',          w: 3, h: 3, hp: 120,  cost: { wood: 45 },  time: 12, walk: true, farm: true, influence: 4 },
  barak:   { name: 'Barak',           w: 3, h: 3, hp: 800,  cost: { wood: 140, stone: 30 }, time: 35, influence: 6, armor: 2, light: true },
  menara:  { name: 'Menara Pengawas', w: 1, h: 1, hp: 520,  cost: { wood: 50, stone: 50 }, time: 22, influence: 8, armor: 3, shoot: { r: 7.5, dmg: 7, cd: 1.4 }, light: true },
  tembok:  { name: 'Tembok',          w: 1, h: 1, hp: 260,  cost: { wood: 6 },   time: 5, wall: true, armor: 2 },
  gerbang: { name: 'Gerbang',         w: 1, h: 1, hp: 420,  cost: { wood: 12, stone: 6 }, time: 8, wall: true, gate: true, armor: 3 },
  benteng: { name: 'Benteng',         w: 3, h: 3, hp: 2600, cost: { stone: 320, wood: 120, gold: 60 }, time: 80, age: 1, influence: 12, armor: 6, shoot: { r: 8.5, dmg: 11, cd: 1 }, light: true, drop: true, shelter: 16 },
  dermaga:  { name: 'Dermaga',         w: 2, h: 2, hp: 650, cost: { wood: 120 }, time: 28, drop: true, dock: true, influence: 6, armor: 2, light: true },
  jembatan: { name: 'Jembatan',       w: 1, h: 1, hp: 300,  cost: { wood: 25 },  time: 9, bridge: true, armor: 1 },
  monumen: { name: 'Monumen Agung',   w: 3, h: 3, hp: 3200, cost: { stone: 450, gold: 350, wood: 200 }, time: 140, age: 2, influence: 16, armor: 6, light: true },
};
const UT = {
  warga:    { name: 'Warga',       hp: 45,  dmg: 3,  armor: 0, range: 1.15, cd: 1.3, speed: 2.3 },
  anak:     { name: 'Anak',        hp: 20,  dmg: 0,  armor: 0, speed: 1.9 },
  prajurit: { name: 'Prajurit',    hp: 100, dmg: 9,  armor: 2, range: 1.2, cd: 1.0, speed: 2.15, cost: { food: 60, gold: 25 }, time: 16, mil: true, bld: 0.7, val: 1 },
  pemanah:  { name: 'Pemanah',     hp: 60,  dmg: 7,  armor: 0, range: 6.5, cd: 1.6, speed: 2.3, cost: { food: 45, wood: 45, gold: 10 }, time: 16, mil: true, ranged: true, bld: 0.25, val: 0.9 },
  ksatria:  { name: 'Ksatria',     hp: 160, dmg: 14, armor: 3, range: 1.3, cd: 1.1, speed: 3.6, cost: { food: 90, gold: 70 }, time: 24, mil: true, age: 1, bld: 0.5, val: 1.8 },
  pendobrak: { name: 'Pendobrak',    hp: 320, dmg: 12, armor: 6, range: 1.3, cd: 2.2, speed: 1.5, cost: { wood: 160, gold: 40 }, time: 30, mil: true, siege: true, age: 1, bld: 6, val: 1.2 },
  kepala:   { name: 'Kepala Suku', hp: 200, dmg: 13, armor: 3, range: 1.2, cd: 1.0, speed: 2.2, mil: true, leader: true, bld: 0.6, val: 1.5 },
  kapalperang: { name: 'Kapal Perang', hp: 260, dmg: 9, armor: 2, range: 6.5, cd: 1.6, speed: 2.5, cost: { wood: 150, gold: 50 }, time: 26, naval: true, mil: true, ranged: true, bld: 0.6, val: 1.6, age: 1 },
  kapal:    { name: 'Kapal Angkut',   hp: 220, dmg: 0, armor: 1, speed: 2.3, cost: { wood: 140, food: 40 }, time: 24, naval: true, transport: true, cap: 12 },
  perahu:   { name: 'Perahu Nelayan', hp: 70, dmg: 0, armor: 0, speed: 2.4, cost: { wood: 50 }, time: 14, naval: true, fishing: true },
  rusa:     { name: 'Rusa',        hp: 25,  dmg: 0,  armor: 0, speed: 2.7 },
};
const AGES = [
  { name: 'Zaman Kayu' },
  { name: 'Zaman Batu', cost: { food: 450, wood: 350, stone: 150 }, time: 70, minPop: 14 },
  { name: 'Zaman Besi', cost: { food: 800, wood: 500, stone: 350, gold: 300 }, time: 100, minPop: 24 },
];
const RES_ICON = { food: '🍖', wood: '🪵', stone: '🪨', gold: '🪙' };
const CARRY_COL = { food: '#d8443a', wood: '#8a5a2b', stone: '#a0a0a8', gold: '#f2c230' };

// ---------- Waktu ----------
const dayNum = () => Math.floor(S.t / DAY) + 1;
const hourOf = () => (6 + (S.t % DAY) / DAY * 24) % 24;
const isNight = () => { const h = hourOf(); return h >= 20.5 || h < 5; };
const seasonIdx = () => Math.floor((dayNum() - 1) / SEASON_DAYS) % 4;
const yearNum = () => Math.floor((dayNum() - 1) / (SEASON_DAYS * 4)) + 1;

function chron(text, x = -1, y = -1, fid = -1) {
  S.log.push({ t: S.t, text, x, y, f: fid });
  if (S.log.length > 400) S.log.splice(0, S.log.length - 400);
  if (typeof onChronicle === 'function') onChronicle();
}
// suara: diteruskan ke js/audio.js bila dimuat (aman di Node/headless). Tanpa x,y = suara global.
// Error audio tidak boleh menghentikan simulasi.
const playSfx = (name, x, y) => { if (typeof sfx === 'function' && !(S && S.trial)) try { sfx(name, x, y); } catch (e) { /* abaikan */ } };
const hostile = (a, b) => a !== b && a >= 0 && b >= 0 && !!S.factions[a].war[b];
const canAfford = (f, cost, reserve = 0) => { for (const k in cost) if ((f.res[k] || 0) < cost[k] + (k === 'food' ? reserve : 0)) return false; return true; };
const pay = (f, cost) => { for (const k in cost) f.res[k] -= cost[k]; };

// ---------- Bentuk data entitas ----------
// make*() adalah SATU-SATUNYA tempat field entitas didefinisikan. Field baru cukup ditambahkan di sini:
// dunia lama yang dimuat dari file otomatis mendapat nilainya sebagai bawaan (fillDefaults di save.js).
function makeFaction(def, x, y, nomad, id, t) {
  const j = () => rnd(-0.12, 0.12);
  return {
    id, name: def.name, color: def.color, dark: shade(def.color, -0.35), nomad: !!nomad,
    pers: { agg: clamp(def.agg + j(), 0.1, 1), def: clamp(def.def + j(), 0.1, 1), exp: clamp(def.exp + j(), 0.1, 1), ind: clamp(def.ind + j(), 0.1, 1), amb: clamp(0.25 + def.agg * 0.5 + def.exp * 0.3 + j() * 1.6, 0.1, 1) },
    res: { food: 260, wood: 220, stone: 60, gold: 40 }, age: 0, research: null, alive: true, leader: null, leaderT: 0,
    relations: {}, war: {}, warStart: {}, peaceUntil: {}, allies: {}, warLoss: {}, grievance: {}, met: {},
    campaign: null, campaignCD: DAY * 1.5, alarm: null, threat: 0, mode: 'Mendirikan desa', want: { wood: 0, stone: 0, gold: 0 },
    stats: { born: 0, died: 0, kills: 0, built: 0, maxPop: 0, founded: t, fish: 0 }, home: { x: x + 0.5, y: y + 0.5 }, popCap: 0,
    birthT: t + 20, nextThink: rnd(0, 1), nextDiplo: rnd(0, 3), wallPlan: null, camp: null, scarce: {}, area: 0, posts: [], m: null,
    famineT: 0, born: t, declineT: 0, armyGoal: 0, areaMark: 0, expandT: 0, power: 0, badIsle: {}, badBridge: {},
  };
}
function makeBuilding(fid, age, type, x, y, id, t) {
  const D = BT[type];
  const b = { kind: 'bld', id, type, f: fid, x, y, w: D.w, h: D.h, hp: 1, maxhp: D.hp, done: false, prog: 0, cd: rnd(0, 1), queue: [], worker: null, stone: false, born: t, lastHit: -99 };
  if (type === 'tembok' && age >= 1) { b.stone = true; b.maxhp = 650; }
  if (type === 'gerbang' && age >= 1) b.maxhp = 900;
  return b;
}
function makeUnit(fid, type, x, y, id, t) {
  const U = UT[type], female = type === 'warga' || type === 'anak' ? chance(0.5) : type === 'pemanah' ? chance(0.35) : false;
  return {
    kind: 'unit', id, f: fid, type, x, y, hp: U.hp, maxhp: U.hp, state: 'idle', path: null, pi: 0, tgt: null, claimed: false,
    carry: 0, ctype: null, job: null, hunger: rnd(65, 100), born: t, female, v: rndi(0, 15) + (female ? 16 : 0),
    name: type === 'rusa' ? '' : female ? pick(NAMES_F) : pick(NAMES_M), cd: 0, face: 1, moving: false, anim: rnd(0, 10), kills: 0, wait: 0,
    home: null, hidden: false, inside: null, thinkT: rnd(0, 0.5), squad: false, atk: 0, workT: 0, post: null, lastHit: -99, stuckT: 0, gender: female,
    aboard: null, ride: null, cargo: [], mission: null, pin: null,
  };
}

// ---------- Faksi ----------
function createFaction(def, x, y, nVill, nomad) {
  const f = makeFaction(def, x, y, nomad, S.factions.length, S.t);
  for (const g of S.factions) { f.relations[g.id] = rnd(-5, 10); g.relations[f.id] = rnd(-5, 10); }
  S.factions.push(f);
  clearArea(x, y, 5);
  placeBuilding(f, 'balai', x - 1, y - 1, true);
  for (let k = 0; k < nVill; k++) spawnUnit(f, k < nVill * 0.25 ? 'anak' : 'warga', x + rnd(-3, 3), y + 2.5 + rnd(0, 2));
  const L = spawnUnit(f, 'kepala', x + 0.5, y + 2.5);
  f.leader = L.id;
  spawnUnit(f, 'prajurit', x - 1.5, y + 2.5);
  f.stats.born = 0;
  if (typeof computeTerritory === 'function') computeTerritory();
  return f;
}
function clearArea(cx, cy, r) {
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (!inB(x, y)) continue;
    const b = S.block[tI(x, y)];
    if (b >= 0) { const e = S.byId.get(b); if (e && e.kind === 'res') removeRes(e); }
  }
}

// ---------- Bangunan ----------
function canPlace(type, x, y, fid, margin = 1) {
  const D = BT[type];
  for (let yy = y - margin; yy < y + D.h + margin; yy++) for (let xx = x - margin; xx < x + D.w + margin; xx++) {
    if (!inB(xx, yy)) return false;
    const i = tI(xx, yy), inner = xx >= x && xx < x + D.w && yy >= y && yy < y + D.h, b = S.block[i];
    if (inner) {
      if (!TER_COST[S.terrain[i]] || b >= 0) return false;
      const o = S.territory[i];
      if (o >= 0 && o !== fid) return false;
    } else if (b >= 0 || (margin && !TER_COST[S.terrain[i]] && !D.wall && !D.dock)) { if (b < 0) return false; const e = S.byId.get(b); if (!e || e.kind === 'res' || !BT[e.type].wall) return false; }
  }
  return true;
}
function placeBuilding(f, type, x, y, instant) {
  const D = BT[type], b = makeBuilding(f.id, f.age, type, x, y, S.nextId++, S.t);
  for (let yy = y; yy < y + D.h; yy++) for (let xx = x; xx < x + D.w; xx++) S.block[tI(xx, yy)] = b.id;
  S.buildings.push(b); S.byId.set(b.id, b);
  if (instant) { b.prog = D.time; onBuilt(b, true); }
  S.territoryDirty = true;
  return b;
}
function wallCost(f, type) { if (type === 'tembok') return f.age >= 1 ? { stone: 5 } : { wood: 6 }; return BT[type].cost; }
function onBuilt(b, quiet) {
  const f = S.factions[b.f], D = BT[b.type];
  b.done = true; b.hp = b.maxhp;
  if (D.bridge) S.regionDirty = true;
  f.popCap = popCapOf(f);
  S.territoryDirty = true;
  if (!quiet) {
    f.stats.built++;
    if (b.type === 'benteng' || b.type === 'monumen') chron(`🏰 ${f.name} menyelesaikan ${D.name}!`, b.x + 1, b.y + 1, f.id);
    else if (b.type === 'barak' && S.buildings.filter(x => x.f === f.id && x.type === 'barak' && x.done).length === 1) chron(`⚔️ ${f.name} membangun barak pertama dan mulai melatih pasukan.`, b.x + 1, b.y + 1, f.id);
    else if (b.type === 'balai') chron(`🏛️ ${f.name} mendirikan Balai Desa baru.`, b.x + 1, b.y + 1, f.id);
    if (b.type === 'monumen') { f.res.gold += 200; }
  }
}
function popCapOf(f) { let c = 0; for (const b of S.buildings) if (b.f === f.id && b.done) c += BT[b.type].pop || 0; return Math.min(160, c); }
function destroyBuilding(b, byF) {
  if (b.dead) return;
  b.dead = true;
  const f = S.factions[b.f], D = BT[b.type];
  for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) if (S.block[tI(xx, yy)] === b.id) S.block[tI(xx, yy)] = -1;
  S.byId.delete(b.id);
  const k = S.buildings.indexOf(b); if (k >= 0) S.buildings.splice(k, 1);
  playSfx('collapse', b.x + b.w / 2, b.y + b.h / 2);
  for (let n = 0; n < 14 * b.w; n++) S.particles.push({ x: b.x + rnd(0, b.w), y: b.y + rnd(0, b.h), vx: rnd(-1, 1), vy: rnd(-2.5, -0.5), life: rnd(0.8, 1.8), col: pick(['#777', '#999', '#5a3a1e', '#f08030']), g: 3 });
  S.marks.push({ x: b.x, y: b.y, w: b.w, h: b.h, t: S.t, kind: 'puing' });
  for (const u of S.units) if (u.inside === b.id) unhide(u, b);
  if (D.bridge) { S.regionDirty = true; for (const u of S.units) if (!u.dead && Math.floor(u.x) === b.x && Math.floor(u.y) === b.y) unstick(u); } // yang berdiri di jembatan runtuh pindah ke darat
  if (b.worker) { const w = S.byId.get(b.worker); if (w) w.state = 'idle'; }
  f.popCap = popCapOf(f);
  S.territoryDirty = true;
  if (!b.done) return;
  const by = byF != null && byF >= 0 ? S.factions[byF] : null;
  if (b.type === 'balai' || b.type === 'benteng' || b.type === 'monumen') playSfx('boom', b.x + b.w / 2, b.y + b.h / 2);
  if (b.type === 'balai' || b.type === 'benteng' || b.type === 'monumen') chron(`🔥 ${D.name} milik ${f.name} dihancurkan${by ? ' oleh ' + by.name : ''}!`, b.x + 1, b.y + 1, f.id);
  else if (by && (b.type === 'barak' || b.type === 'menara') && chance(0.5)) chron(`💥 ${by.name} menghancurkan ${D.name} milik ${f.name}.`, b.x, b.y, f.id);
}
function cancelSite(b) {
  const f = S.factions[b.f], cost = BT[b.type].wall ? wallCost(f, b.type) : BT[b.type].cost;
  for (const k in cost) f.res[k] += Math.floor(cost[k] * 0.5);
  destroyBuilding(b, -1);
}
function doorTile(b, fid) {
  const cand = [];
  for (let yy = b.y - 1; yy <= b.y + b.h; yy++) for (let xx = b.x - 1; xx <= b.x + b.w; xx++) {
    if (xx >= b.x && xx < b.x + b.w && yy >= b.y && yy < b.y + b.h) continue;
    if (passableFor(xx, yy, fid)) cand.push([xx, yy, (yy === b.y + b.h ? 0 : 2) + Math.abs(xx - (b.x + b.w / 2 - 0.5)) * 0.3]);
  }
  if (!cand.length) return [b.x + b.w / 2, b.y + b.h + 0.5];
  cand.sort((a, c) => a[2] - c[2]);
  return [cand[0][0] + 0.5, cand[0][1] + 0.5];
}
// rid ≥ 0: hanya bangunan di daratan yang sama (bisa dicapai jalan kaki)
function bldReachable(b, rid) {
  if (rid < 0 || !S.region) return true;
  if (!BT[b.type].bridge) return S.region[tI(b.x, b.y)] === rid;
  for (let d = 0; d < 4; d++) { const x = b.x + DX8[d], y = b.y + DY8[d]; if (inB(x, y) && S.region[tI(x, y)] === rid) return true; }
  return false;
}
function nearestBld(f, x, y, pred, rid = -1) {
  let best = null, bd = Infinity;
  for (const b of S.buildings) if (b.f === f.id && pred(b) && bldReachable(b, rid)) { const d = dist2(b.x + b.w / 2, b.y + b.h / 2, x, y); if (d < bd) { bd = d; best = b; } }
  return best;
}
const nearestDrop = (f, x, y, rid = -1) => nearestBld(f, x, y, b => b.done && BT[b.type].drop, rid);

// ---------- Unit ----------
function spawnUnit(f, type, x, y) {
  const u = makeUnit(f ? f.id : -1, type, x, y, S.nextId++, S.t);
  const tile = UT[type].naval ? findFreeWater(x, y) : findFreeNear(x, y, u.f);
  u.x = tile[0]; u.y = tile[1];
  S.units.push(u); S.byId.set(u.id, u);
  if (f) f.stats.born++;
  return u;
}
function findFreeNear(x, y, fid) {
  const cx = Math.floor(x), cy = Math.floor(y);
  for (let r = 0; r < 8; r++) for (let yy = cy - r; yy <= cy + r; yy++) for (let xx = cx - r; xx <= cx + r; xx++) {
    if (Math.max(Math.abs(xx - cx), Math.abs(yy - cy)) !== r) continue;
    if (passableFor(xx, yy, fid)) return [xx + 0.5, yy + 0.5];
  }
  return [x, y];
}
function releaseTarget(u) {
  if (u.claimed && u.tgt && u.tgt.kind === 'res') u.tgt.claims = Math.max(0, u.tgt.claims - 1);
  u.claimed = false;
  if (u.farm) { const b = S.byId.get(u.farm); if (b && b.worker === u.id) b.worker = null; u.farm = null; }
}
function killUnit(u, killer) {
  if (u.dead) return;
  u.dead = true; u.hp = 0;
  releaseTarget(u);
  S.byId.delete(u.id);
  if (u.cargo && u.cargo.length) { // kapal tenggelam bersama penumpangnya
    const n = u.cargo.length, ids = u.cargo; u.cargo = [];
    for (const id of ids) { const p = S.byId.get(id); if (p && p.aboard === u.id) killUnit(p, killer); }
    if (u.f >= 0) chron(`🌊 Kapal ${S.factions[u.f].name} tenggelam bersama ${n} penumpang!`, u.x, u.y, u.f);
  }
  if (u.f >= 0) {
    const f = S.factions[u.f];
    f.stats.died++;
    if (killer && killer.f >= 0) {
      const kf = S.factions[killer.f]; kf.stats.kills++; killer.kills++;
      f.warLoss[killer.f] = (f.warLoss[killer.f] || 0) + (UT[u.type].mil ? 1 : 0.5);
    }
    if (!UT[u.type].naval) S.marks.push({ x: u.x, y: u.y, t: S.t, kind: 'makam' });
    if (u.type === 'kepala') {
      f.leader = null; f.leaderT = S.t + 45;
      playSfx('leader', u.x, u.y);
      chron(`👑 Kepala Suku ${u.name} dari ${f.name} gugur${killer && killer.f >= 0 ? ' di tangan pasukan ' + S.factions[killer.f].name : ''}!`, u.x, u.y, f.id);
    }
  }
  playSfx(u.f < 0 ? 'deer' : 'death', u.x, u.y);
  for (let n = 0; n < 6; n++) S.particles.push({ x: u.x, y: u.y - 0.3, vx: rnd(-1.5, 1.5), vy: rnd(-2, 0), life: rnd(0.4, 0.9), col: u.f < 0 ? '#a0522d' : '#b02020', g: 6 });
}
function unhide(u, b) {
  u.hidden = false; u.inside = null;
  const d = b ? doorTile(b, u.f) : [u.x, u.y];
  u.x = d[0] + rnd(-0.2, 0.2); u.y = d[1] + rnd(-0.2, 0.2);
  u.state = 'idle'; u.path = null;
}
function hideIn(u, b) { u.hidden = true; u.inside = b.id; u.path = null; u.x = b.x + b.w / 2; u.y = b.y + b.h - 0.3; }
function setTask(u, state, tgt) { u.state = state; u.tgt = tgt; u.path = null; u.pi = 0; }

// ---------- Pergerakan ----------
// Pencarian jalan yang buntu mahal (menjelajah sampai batas node), jadi:
// - tujuan di daratan/badan air lain langsung ditolak;
// - tujuan yang baru saja buntu diingat & tidak dicari ulang dulu (jeda berlipat 4 s → maks 30 s).
function pathTo(u, goalFn, tx, ty, breach, maxNodes) {
  const key = tx * 8192 + ty, naval = !!UT[u.type].naval;
  if (u.pfKey === key && S.t < u.pfUntil) return 'fail';
  if (!(S.region && inB(tx, ty) && unreachableArea(u, tx, ty, naval))) {
    if (S.pathBudget <= 0) { u.wait = 0.2; return 'wait'; }
    const p = findPath(Math.floor(u.x), Math.floor(u.y), goalFn, tx, ty, u.f, breach, maxNodes || 5000, naval);
    if (p) { u.path = p; u.pi = 0; u.breach = !!breach; u.pfKey = -1; u.pfN = 0; return 'ok'; }
  }
  u.pfN = u.pfKey === key ? (u.pfN || 0) + 1 : 1;
  u.pfKey = key; u.pfUntil = S.t + Math.min(30, 2 * 2 ** u.pfN);
  return 'fail';
}
// tujuan jelas di daratan (unit darat) atau badan air (kapal) yang berbeda — tak mungkin dicapai
function unreachableArea(u, tx, ty, naval) {
  const ux = clamp(Math.floor(u.x), 0, S.w - 1), uy = clamp(Math.floor(u.y), 0, S.h - 1), ti = tI(tx, ty);
  const arr = naval ? S.wregion : S.region, mine = arr[tI(ux, uy)], there = arr[ti];
  return mine >= 0 && there >= 0 && mine !== there;
}
// 0 bergerak, 1 tiba, 2 perlu cari jalan baru, 3 terhalang bangunan musuh (u.blockB)
function stepMove(u, dt) {
  if (!u.path || u.pi >= u.path.length) { u.moving = false; return 1; }
  const i = u.path[u.pi], W = S.w;
  const naval = !!UT[u.type].naval;
  if (naval ? !waterCost(i) : !tileCost(i, u.f, false)) {
    const e = S.byId.get(S.block[i]);
    if (!naval && e && e.kind === 'bld' && hostile(u.f, e.f)) { u.blockB = e; u.moving = false; return 3; }
    u.path = null; u.moving = false; return 2;
  }
  const tx = i % W + 0.5, ty = ((i / W) | 0) + 0.5;
  const cur = S.terrain[tI(clamp(Math.floor(u.x), 0, W - 1), clamp(Math.floor(u.y), 0, S.h - 1))];
  let sp = UT[u.type].speed / (naval ? 1 : TER_COST[cur] || 1) * (u.carry && !naval ? 0.9 : 1);
  if (S.weather.type === 'salju') sp *= 0.85;
  const dx = tx - u.x, dy = ty - u.y, d = Math.sqrt(dx * dx + dy * dy), step = sp * dt;
  if (Math.abs(dx) > 0.05) u.face = dx > 0 ? 1 : -1;
  u.moving = true; u.anim += dt * sp * 2.2;
  if (d <= step) { u.x = tx; u.y = ty; u.pi++; if (u.pi >= u.path.length) { u.moving = false; return 1; } }
  else { u.x += dx / d * step; u.y += dy / d * step; }
  return 0;
}
function unstick(u) {
  const x = Math.floor(u.x), y = Math.floor(u.y);
  const naval = !!UT[u.type].naval;
  if (inB(x, y) && (naval ? waterCost(tI(x, y)) : tileCost(tI(x, y), u.f, false))) return;
  const t = naval ? findFreeWater(u.x, u.y) : findFreeNear(u.x, u.y, u.f);
  u.x = t[0]; u.y = t[1]; u.path = null;
}

// ---------- Pertempuran ----------
function armorOf(u) { const f = u.f >= 0 ? S.factions[u.f] : null; return UT[u.type].armor + (f && f.age >= 2 ? 1 : 0); }
function leaderAura(u) {
  const f = S.factions[u.f]; if (!f || !f.leader || u.type === 'kepala') return 1;
  const L = S.byId.get(f.leader); return L && !L.hidden && dist2(L.x, L.y, u.x, u.y) < 36 ? 1.2 : 1;
}
function dealDamage(t, dmg, src) {
  if (t.dead) return;
  if (t.kind === 'unit') {
    const d = Math.max(1, dmg - armorOf(t));
    t.hp -= d; t.lastHit = S.t; t.lastAttacker = src ? src.id : null;
    S.particles.push({ x: t.x + rnd(-0.2, 0.2), y: t.y - 0.4, vx: rnd(-1, 1), vy: rnd(-2, -0.5), life: 0.35, col: '#c02828', g: 6 });
    if (t.f >= 0) raiseAlarm(S.factions[t.f], t.x, t.y);
    if (t.hp <= 0) killUnit(t, src);
  } else {
    const d = Math.max(1, dmg * (1 - Math.min(0.5, (BT[t.type].armor || 0) * 0.08))); // persentase, bukan potongan tetap
    t.hp -= d; t.lastHit = S.t;
    if (chance(0.4)) S.particles.push({ x: t.x + rnd(0, t.w), y: t.y + rnd(0, t.h), vx: rnd(-1, 1), vy: rnd(-2, -0.5), life: 0.5, col: '#8a7a6a', g: 5 });
    raiseAlarm(S.factions[t.f], t.x + t.w / 2, t.y + t.h / 2);
    if (t.hp <= 0) destroyBuilding(t, src ? src.f : -1);
  }
}
function raiseAlarm(f, x, y) { if (!f.alarm) f.alarm = { x, y, t: S.t }; else { f.alarm.t = S.t; f.alarm.x = x; f.alarm.y = y; } }
function attack(u, t) {
  const U = UT[u.type];
  if (u.cd > 0) return;
  u.cd = U.cd * rnd(0.9, 1.1); u.atk = 0.3;
  const tx = t.kind === 'unit' ? t.x : t.x + t.w / 2, ty = t.kind === 'unit' ? t.y : t.y + t.h / 2;
  u.face = tx > u.x ? 1 : -1;
  const f = u.f >= 0 ? S.factions[u.f] : null;
  let dmg = U.dmg * (1 + 0.15 * (f ? f.age : 0)) * leaderAura(u) * rnd(0.85, 1.15);
  if (t.kind === 'bld') dmg *= U.bld || 0.35;
  if (U.ranged) { S.projectiles.push({ x: u.x, y: u.y - 0.5, tgt: t, dmg, src: u, sf: u.f, sp: 13, life: 2 }); playSfx('bow', u.x, u.y); }
  else { playSfx('hit', tx, ty); dealDamage(t, dmg, u); }
}
function nearestHostile(u, r, milFirst) {
  if (UT[u.type].siege) return null; // pendobrak hanya untuk bangunan
  let best = null, bs = Infinity;
  const reachShips = UT[u.type].ranged || UT[u.type].naval;
  forUnitsNear(u.x, u.y, r, o => {
    if (!hostile(u.f, o.f) || o.hidden) return;
    if (UT[o.type].naval && !reachShips) return; // kapal tak terjangkau serangan jarak dekat
    let s = dist2(o.x, o.y, u.x, u.y);
    if (milFirst && UT[o.type].mil) s *= 0.5;
    if (s < bs) { bs = s; best = o; }
  });
  return best;
}
function siegeTarget(u, r) {
  let best = null, bs = Infinity;
  for (const b of S.buildings) {
    if (!hostile(u.f, b.f)) continue;
    const d = distf(b.x + b.w / 2, b.y + b.h / 2, u.x, u.y);
    if (d > r) continue;
    const s = d - (BT[b.type].wall || b.type === 'menara' || b.type === 'benteng' ? 4 : 0);
    if (s < bs) { bs = s; best = b; }
  }
  return best;
}
function nearestHostileBld(u, r) {
  let best = null, bd = r * r;
  for (const b of S.buildings) {
    if (!hostile(u.f, b.f)) continue;
    const d = dist2(b.x + b.w / 2, b.y + b.h / 2, u.x, u.y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
const tgtPos = t => t.kind === 'unit' ? [t.x, t.y] : [t.x + t.w / 2, t.y + t.h / 2];
function distToTarget(u, t) {
  if (t.kind === 'unit') return distf(u.x, u.y, t.x, t.y);
  const cx = clamp(u.x, t.x, t.x + t.w), cy = clamp(u.y, t.y, t.y + t.h);
  return distf(u.x, u.y, cx, cy);
}
// mengejar & menyerang target (unit atau bangunan). return false kalau target tidak valid
function engage(u, t, dt) {
  if (!t || t.dead || t.hidden || (t.kind === 'unit' && !S.byId.has(t.id))) return false;
  const U = UT[u.type], d = distToTarget(u, t);
  if (d > 16) return false;
  if (d <= U.range + (t.kind === 'bld' ? 0.6 : 0)) { u.path = null; u.moving = false; attack(u, t); return true; }
  if (!u.path || u.repathT <= 0 || u.pi >= u.path.length) {
    u.repathT = t.kind === 'unit' ? 0.7 : 3;
    const [tx, ty] = tgtPos(t);
    const goal = t.kind === 'unit' ? goalNear(Math.floor(tx), Math.floor(ty), U.ranged ? Math.floor(U.range - 1) : 1) : goalAdj(t.x, t.y, t.w, t.h, false);
    const r = pathTo(u, goal, Math.floor(tx), Math.floor(ty), true, 2500);
    if (r === 'fail') return false;
  }
  const m = stepMove(u, dt);
  if (m === 3) { u.tgt = u.blockB; }
  return true;
}

// ---------- Perilaku warga ----------
const GATHER_RATE = { wood: 0.75, stone: 0.5, gold: 0.45, food: 0.85 };
function carryCap(f) { return 12 + f.age * 3; } // lebih banyak per angkut = lebih sedikit bolak-balik
function updateVillager(u, f, dt) {
  // bahaya: musuh dekat → mengungsi / melawan
  if (u.thinkT <= 0) {
    u.thinkT = 0.5;
    if (!['flee', 'hide', 'fight'].includes(u.state)) {
      const e = nearestHostile(u, 6);
      if (e) {
        const shelter = nearestBld(f, u.x, u.y, b => b.done && BT[b.type].shelter, regionAt(u.x, u.y));
        const allies = countNear(u, 6, o => o.f === u.f && UT[o.type].mil);
        if (u.type === 'warga' && (!shelter || allies >= 2 || distf(u.x, u.y, e.x, e.y) < 1.5) && chance(0.6)) { releaseTarget(u); setTask(u, 'fight', e); }
        else { releaseTarget(u); setTask(u, 'flee', shelter); }
      } else if (f.alarm && dist2(u.x, u.y, f.alarm.x, f.alarm.y) < 100 && u.state !== 'sleep') { releaseTarget(u); setTask(u, 'flee', nearestBld(f, u.x, u.y, b => b.done && BT[b.type].shelter, regionAt(u.x, u.y))); }
    }
    if (isNight() && !['sleep', 'toSleep', 'flee', 'hide', 'fight'].includes(u.state) && (u.state !== 'toDrop' || !u.carry)) { releaseTarget(u); setTask(u, 'toSleep', null); }
    else if (u.hunger < 30 && S.t > (u.noFoodT || 0) && !['toEat', 'sleep', 'toSleep', 'flee', 'hide', 'fight'].includes(u.state) && f.res.food >= 8) { if (u.state !== 'toDrop') { releaseTarget(u); setTask(u, 'toEat', null); } }
  }
  switch (u.state) {
    case 'idle':
      if (u.type === 'anak') { wander(u, f, dt, 4); return; }
      if (u.carry > 0) { setTask(u, 'toDrop', null); return; }
      if (u.wait > 0) return;
      if (!assignTask(u, f)) { u.thinkT = 1.5; setTask(u, 'wander', null); }
      return;
    case 'wander': wander(u, f, dt, 5); return;
    case 'toRes': {
      const r = u.tgt;
      if (!r || r.dead || r.amt <= 0) { releaseTarget(u); u.state = 'idle'; return; }
      if (!u.path) {
        if (u.wait > 0) return;
        const res = pathTo(u, goalAdj(r.x, r.y, 1, 1, r.res === 'bangkai'), r.x, r.y, false, 4000);
        if (res === 'fail') { r.unreach[u.f] = S.t + 60; releaseTarget(u); u.state = 'idle'; }
        return;
      }
      const m = stepMove(u, dt);
      if (m === 1) { u.state = 'harvest'; u.workT = 0; }
      else if (m === 2) u.path = null;
      return;
    }
    case 'harvest': {
      const r = u.tgt;
      if (!r || r.dead || r.amt <= 0) { releaseTarget(u); if (r && !r.dead && !RES_DEF[r.res].regrow && r.amt <= 0) removeRes(r); u.state = u.carry ? 'toDrop' : 'idle'; u.path = null; return; }
      if (distf(u.x, u.y, r.x + 0.5, r.y + 0.5) > 1.8) { u.state = 'toRes'; u.path = null; return; }
      u.face = r.x + 0.5 > u.x ? 1 : -1;
      u.atk = 0.3;
      const amt = Math.min(r.amt, (r.res === 'ikan' ? 0.6 : GATHER_RATE[r.rtype]) * (1 + 0.15 * f.age) * (S.weather.type === 'hujan' ? 0.9 : 1) * dt);
      r.amt -= amt; u.carry += amt; u.ctype = r.rtype;
      if (chance(dt * 1.5) && r.rtype !== 'food') playSfx(r.rtype === 'wood' ? 'chop' : 'mine', r.x + 0.5, r.y + 0.5);
      if (chance(dt * 1.5)) S.particles.push({ x: r.x + 0.5, y: r.y + 0.3, vx: rnd(-1, 1), vy: rnd(-2, -0.5), life: 0.4, col: r.rtype === 'wood' ? '#c89a5a' : r.rtype === 'food' ? '#d8343a' : r.rtype === 'gold' ? '#f5cd3a' : '#b0b0b0', g: 6 });
      if (r.res === 'semak' && r.amt < 8) r.variant = 0;
      const keepNode = !!RES_DEF[r.res].regrow;
      if (u.carry >= carryCap(f) || r.amt <= 0) {
        const own = S.territory[tI(r.x, r.y)];
        if (own >= 0 && own !== u.f && !hostile(u.f, own)) S.factions[own].grievance[u.f] = (S.factions[own].grievance[u.f] || 0) + 1;
        if (r.amt <= 0) { releaseTarget(u); if (!keepNode) removeRes(r); }
        u.state = 'toDrop'; u.path = null;
      }
      return;
    }
    case 'toDrop': {
      if (!u.dropB || u.dropB.dead) {
        u.dropB = nearestDrop(f, u.x, u.y, regionAt(u.x, u.y));
        if (!u.dropB) { // tanpa balai/gudang: simpan di perkemahan
          if (!f.camp) f.camp = { x: u.x, y: u.y };
          if (dist2(u.x, u.y, f.camp.x, f.camp.y) > 6) { if (!u.path) { const r = pathTo(u, goalNear(Math.floor(f.camp.x), Math.floor(f.camp.y), 1), Math.floor(f.camp.x), Math.floor(f.camp.y)); if (r === 'fail') f.camp = { x: u.x, y: u.y }; } if (stepMove(u, dt) !== 2) return; u.path = null; return; }
          deposit(u, f); return;
        }
        u.path = null;
      }
      const b = u.dropB;
      if (!u.path) {
        if (u.wait > 0) return;
        const r = pathTo(u, goalAdj(b.x, b.y, b.w, b.h, false), b.x + 1, b.y + 1, false, 6000);
        if (r === 'fail') { u.dropB = null; u.wait = 1; }
        return;
      }
      const m = stepMove(u, dt);
      if (m === 1) { deposit(u, f); u.dropB = null; }
      else if (m === 2) u.path = null;
      return;
    }
    case 'toBuild': case 'build': {
      const b = u.tgt;
      if (!b || b.dead || (b.done && b.hp >= b.maxhp)) { u.state = 'idle'; u.tgt = null; return; }
      if (u.state === 'toBuild') {
        if (!u.path) {
          if (u.wait > 0) return;
          if (distToTarget(u, b) < 1.3) { u.state = 'build'; return; }
          const r = pathTo(u, goalAdj(b.x, b.y, b.w, b.h, false), b.x, b.y, false, 5000);
          if (r === 'fail') { b.unreach = S.t + 30; b.unreachN = (b.unreachN || 0) + 1; u.state = 'idle'; u.tgt = null; if (b.unreachN >= 4 && !b.done) cancelSite(b); }
          return;
        }
        const m = stepMove(u, dt);
        if (m === 1) u.state = 'build'; else if (m === 2) u.path = null;
        return;
      }
      if (distToTarget(u, b) > 1.8) { u.state = 'toBuild'; u.path = null; return; }
      u.atk = 0.3; u.face = b.x + b.w / 2 > u.x ? 1 : -1;
      if (!b.done) {
        const D = BT[b.type];
        b.prog += dt * (1 + 0.1 * f.age);
        b.hp = Math.max(b.hp, Math.round(b.maxhp * Math.min(1, b.prog / D.time)));
        if (chance(dt * 2)) playSfx('hammer', b.x + b.w / 2, b.y + b.h / 2);
        if (chance(dt * 2)) S.particles.push({ x: b.x + rnd(0, b.w), y: b.y + rnd(0, b.h), vx: rnd(-0.6, 0.6), vy: rnd(-1.5, -0.3), life: 0.5, col: '#d8c090', g: 3 });
        if (b.prog >= D.time) { onBuilt(b); u.state = 'idle'; u.tgt = null; }
      } else {
        if (f.res.wood < 1) { u.state = 'idle'; u.tgt = null; return; }
        if (S.t - b.lastHit < 4) { u.state = 'idle'; u.tgt = null; return; } // tidak memperbaiki di tengah serangan
        const add = dt * 5; b.hp = Math.min(b.maxhp, b.hp + add); f.res.wood -= add / 25;
      }
      return;
    }
    case 'toFarm': case 'farm': {
      const b = S.byId.get(u.farm);
      if (!b || b.dead || b.worker !== u.id) { releaseTarget(u); u.state = 'idle'; return; }
      if (u.state === 'toFarm') {
        if (!u.path) {
          if (u.wait > 0) return;
          const r = pathTo(u, goalAdj(b.x, b.y, b.w, b.h, true), b.x + 1, b.y + 1, false, 5000);
          if (r === 'fail') { releaseTarget(u); u.state = 'idle'; }
          return;
        }
        const m = stepMove(u, dt);
        if (m === 1) { u.state = 'farm'; u.farmT = rnd(0, 3); } else if (m === 2) u.path = null;
        return;
      }
      const sIdx = seasonIdx();
      if (sIdx === 3) { releaseTarget(u); u.state = u.carry ? 'toDrop' : 'idle'; return; }
      u.farmT -= dt;
      if (u.farmT <= 0) { // berpindah ke petak ladang lain
        u.farmT = rnd(3, 6);
        u.path = [tI(b.x + rndi(0, 2), b.y + rndi(0, 2))]; u.pi = 0;
      }
      if (u.path && u.pi < u.path.length) stepMove(u, dt); else u.atk = 0.3;
      const mult = (sIdx === 2 ? 1.25 : sIdx === 0 ? 1.0 : 1.1) * (S.weather.type === 'hujan' ? 1.15 : 1) * (1 + 0.15 * f.age);
      u.carry += dt * 0.75 * mult; u.ctype = 'food';
      if (u.carry >= carryCap(f) * 1.6) { u.state = 'toDrop'; u.path = null; u.keepFarm = true; } // petani: muatan lebih besar, lebih jarang pulang
      return;
    }
    case 'hunt': {
      const d = u.tgt;
      if (!d || d.dead) { u.state = 'idle'; u.tgt = null; return; }
      if (distf(u.x, u.y, d.x, d.y) <= 1.3) {
        u.path = null; u.atk = 0.3;
        if (u.cd <= 0) {
          u.cd = 1; d.hp -= 9; d.fleeFrom = u;
          if (d.hp <= 0) { killUnit(d, null); const c = addRes('bangkai', Math.floor(d.x), Math.floor(d.y)); if (c) { c.claims++; u.claimed = true; setTask(u, 'toRes', c); u.claimed = true; } else u.state = 'idle'; }
        }
        return;
      }
      if (!u.path || u.repathT <= 0) { u.repathT = 1; const r = pathTo(u, goalNear(Math.floor(d.x), Math.floor(d.y), 1), Math.floor(d.x), Math.floor(d.y), false, 2500); if (r === 'fail') { u.state = 'idle'; u.tgt = null; return; } }
      if (distf(u.x, u.y, d.x, d.y) > 30) { u.state = 'idle'; u.tgt = null; return; }
      stepMove(u, dt);
      return;
    }
    case 'toEat': {
      const b = u.dropB && !u.dropB.dead ? u.dropB : (u.dropB = nearestDrop(f, u.x, u.y, regionAt(u.x, u.y)));
      if (!b) { eat(u, f); return; }
      if (!u.path) { if (u.wait > 0) return; const r = pathTo(u, goalAdj(b.x, b.y, b.w, b.h, false), b.x + 1, b.y + 1, false, 6000); if (r === 'fail') { eat(u, f); } return; }
      const m = stepMove(u, dt);
      if (m === 1) eat(u, f); else if (m === 2) u.path = null;
      return;
    }
    case 'toSleep': {
      if (!isNight()) { u.state = 'idle'; return; }
      let b = u.home ? S.byId.get(u.home) : null;
      if (!b || b.dead || !b.done) b = nearestBld(f, u.x, u.y, x => x.done && (x.type === 'balai' || x.type === 'rumah'), regionAt(u.x, u.y));
      if (!b) { u.state = 'sleep'; u.moving = false; return; } // tidur di luar
      if (distToTarget(u, b) < 1.3) { hideIn(u, b); u.state = 'sleep'; return; }
      if (!u.path) { if (u.wait > 0) return; const r = pathTo(u, goalAdj(b.x, b.y, b.w, b.h, false), b.x, b.y, false, 6000); if (r === 'fail') { u.state = 'sleep'; } return; }
      const m = stepMove(u, dt);
      if (m === 1) { hideIn(u, b); u.state = 'sleep'; } else if (m === 2) u.path = null;
      return;
    }
    case 'sleep':
      if (!isNight()) { if (u.hidden) unhide(u, S.byId.get(u.inside)); u.state = 'idle'; }
      return;
    case 'flee': {
      const b = u.tgt;
      if (!b || b.dead) {
        const e = nearestHostile(u, 8);
        if (!e) { u.state = 'idle'; return; }
        if (!u.path) { const ax = clamp(Math.floor(u.x + (u.x - e.x) * 2), 0, S.w - 1), ay = clamp(Math.floor(u.y + (u.y - e.y) * 2), 0, S.h - 1); pathTo(u, goalNear(ax, ay, 2), ax, ay, false, 1500); if (!u.path) { u.state = 'fight'; u.tgt = e; } }
        if (stepMove(u, dt) !== 0) u.path = null;
        return;
      }
      if (distToTarget(u, b) < 1.3) { hideIn(u, b); u.state = 'hide'; return; }
      if (!u.path) { if (u.wait > 0) return; const r = pathTo(u, goalAdj(b.x, b.y, b.w, b.h, false), b.x, b.y, false, 6000); if (r === 'fail') { u.tgt = null; } return; }
      const m = stepMove(u, dt);
      if (m === 1) { hideIn(u, b); u.state = 'hide'; } else if (m === 2) u.path = null;
      return;
    }
    case 'hide':
      if (!f.alarm || S.t - f.alarm.t > 6) { const b = S.byId.get(u.inside); if (u.hidden) unhide(u, b); u.state = 'idle'; }
      return;
    case 'fight': {
      let t = u.tgt;
      if (!t || t.dead || t.hidden || distf(u.x, u.y, t.x, t.y) > 10) { t = nearestHostile(u, 6); u.tgt = t; }
      if (!t) { u.state = 'idle'; return; }
      if (u.hp < u.maxhp * 0.35) { setTask(u, 'flee', nearestBld(f, u.x, u.y, b => b.done && BT[b.type].shelter, regionAt(u.x, u.y))); return; }
      if (!engage(u, t, dt)) { u.state = 'idle'; u.tgt = null; }
      return;
    }
    default: u.state = 'idle';
  }
}
function countNear(u, r, pred) { let n = 0; forUnitsNear(u.x, u.y, r, o => { if (o !== u && pred(o)) n++; }); return n; }
function deposit(u, f) {
  if (u.carry > 0 && u.ctype) f.res[u.ctype] += Math.floor(u.carry);
  u.carry = 0; u.path = null;
  if (u.keepFarm && u.farm) { u.keepFarm = false; u.state = 'toFarm'; return; }
  const r = u.tgt;
  if (r && r.kind === 'res' && !r.dead && r.amt > 0 && u.claimed && u.job && RES_DEF[r.res].type === jobRes(u.job)) { u.state = 'toRes'; return; }
  releaseTarget(u); u.state = 'idle'; u.tgt = null;
}
function eat(u, f) {
  u.path = null;
  if (f.res.food >= 8) { f.res.food -= 8; u.hunger = 100; }
  else { u.noFoodT = S.t + 25; if (u.job !== 'food' && chance(0.5)) { releaseTarget(u); u.job = 'food'; } if (S.t - f.famineT > DAY * 2) { f.famineT = S.t; chron(`🌾 Kelaparan melanda ${f.name}! Lumbung kosong.`, f.home.x, f.home.y, f.id); } }
  u.state = 'idle'; u.dropB = null;
}
function wander(u, f, dt, r) {
  if (!u.path) {
    if (u.thinkT > 0 || u.wait > 0) { u.moving = false; return; }
    const hx = f.home.x, hy = f.home.y;
    const tx = clamp(Math.floor(hx + rnd(-r, r)), 0, S.w - 1), ty = clamp(Math.floor(hy + rnd(-r, r) + 2), 0, S.h - 1);
    if (!passableFor(tx, ty, u.f)) { u.thinkT = 0.5; return; }
    if (pathTo(u, goalNear(tx, ty, 0), tx, ty, false, 600) !== 'ok') { u.thinkT = 1; return; }
  }
  if (stepMove(u, dt) !== 0) { u.path = null; u.thinkT = rnd(1, 4); if (u.state === 'wander') u.state = 'idle'; }
}
const jobRes = j => j === 'food' ? 'food' : j;

// ---------- Perilaku prajurit ----------
function updateSoldier(u, f, dt) {
  const c = f.campaign && u.squad ? f.campaign : null;
  if (!c && u.squad) u.squad = false;
  // ransum: prajurit makan dari lumbung suku (jalur pasokan), kecuali sedang bertarung
  if (u.hunger < 30 && u.state !== 'engage' && f.res.food >= 8) { f.res.food -= 8; u.hunger = 100; }
  const fleeAt = u.type === 'kepala' ? 0.55 : 0.3;
  if (u.hp < u.maxhp * fleeAt && u.state !== 'retreat' && !(c && c.state === 'march' && u.type !== 'kepala' && chance(0.3))) { u.squad = false; setTask(u, 'retreat', null); }
  if (u.thinkT <= 0 && u.state !== 'retreat') {
    u.thinkT = 0.4;
    if (UT[u.type].siege) { // pendobrak: tembok, gerbang & menara lebih dulu
      const b = siegeTarget(u, c ? 9 : 5);
      if (b && (u.state !== 'engage' || u.tgt !== b)) { u.prev = u.state === 'engage' ? u.prev : u.state; setTask(u, 'engage', b); }
    } else {
      const r = u.type === 'kepala' && !c ? 4 : c ? 7 : f.alarm ? 11 : 7;
      const e = nearestHostile(u, r, true);
      if (e && (!u.tgt || u.tgt.kind !== 'unit' || u.state !== 'engage')) { u.prev = u.state === 'engage' ? u.prev : u.state; setTask(u, 'engage', e); }
      else if (!e && c && c.state === 'march' && u.state !== 'engage') {
        const b = nearestHostileBld(u, 4.5);
        if (b) { u.prev = 'march'; setTask(u, 'engage', b); }
      }
    }
  }
  switch (u.state) {
    case 'engage':
      if (!engage(u, u.tgt, dt)) { u.tgt = null; u.state = c ? (c.state === 'retreat' ? 'retreat' : c.state) : 'idle'; u.path = null; }
      return;
    case 'retreat': {
      const home = nearestBld(f, u.x, u.y, b => b.done && (b.type === 'balai' || b.type === 'benteng' || b.type === 'barak'), regionAt(u.x, u.y)) || null;
      const hx = home ? home.x + 1 : f.home.x, hy = home ? home.y + 1 : f.home.y;
      if (dist2(u.x, u.y, hx, hy) < 16) {
        u.moving = false; if (u.hunger > 0) u.hp = Math.min(u.maxhp, u.hp + dt * 4); // kelaparan: tidak bisa pulih
        if (u.hp >= u.maxhp * 0.9 && (!c || c.state === 'retreat')) { u.state = 'idle'; u.squad = false; }
        return;
      }
      if (!u.path) { if (u.wait > 0) return; if (pathTo(u, goalNear(Math.floor(hx), Math.floor(hy), 2), Math.floor(hx), Math.floor(hy), false, 8000) === 'fail') { u.hp = Math.min(u.maxhp, u.hp + dt * 2); } return; }
      if (stepMove(u, dt) >= 2) u.path = null;
      return;
    }
    case 'rally': {
      if (!c) { u.state = 'idle'; return; }
      const rx = Math.floor(c.rally.x + ((u.id % 5) - 2)), ry = Math.floor(c.rally.y + (((u.id / 5) | 0) % 5 - 2));
      if (dist2(u.x, u.y, rx, ry) < 4) { u.moving = false; return; }
      if (!u.path) { if (u.wait > 0) return; if (pathTo(u, goalNear(rx, ry, 2), rx, ry, false, 9000) === 'fail') { u.wait = 2; } return; }
      if (stepMove(u, dt) >= 2) u.path = null;
      return;
    }
    case 'march': {
      if (!c || c.state !== 'march') { u.state = c ? c.state : 'idle'; u.path = null; return; }
      const t = S.byId.get(c.target);
      if (!t) { u.moving = false; return; }
      if (distToTarget(u, t) <= UT[u.type].range + 0.6) { setTask(u, 'engage', t); u.prev = 'march'; return; }
      // kohesi: tunggu kalau terlalu jauh di depan
      if (c.center && distf(u.x, u.y, t.x, t.y) < distf(c.center.x, c.center.y, t.x, t.y) - 7 && (u.waitT = (u.waitT || 0) + dt) < 5) { u.moving = false; return; }
      u.waitT = 0;
      if (!u.path) { if (u.wait > 0) return; if (pathTo(u, goalAdj(t.x, t.y, t.w, t.h, false), t.x, t.y, true, 14000) === 'fail') { u.wait = 3; } return; }
      const m = stepMove(u, dt);
      if (m === 3) { setTask(u, 'engage', u.blockB); u.prev = 'march'; }
      else if (m === 2) u.path = null;
      else if (m === 1) { setTask(u, 'engage', t); u.prev = 'march'; }
      return;
    }
    case 'defend': {
      if (!f.alarm) { u.state = 'idle'; return; }
      const ax = Math.floor(f.alarm.x), ay = Math.floor(f.alarm.y);
      if (dist2(u.x, u.y, ax, ay) < 9) { u.state = 'guard'; return; }
      if (!u.path || u.repathT <= 0) { u.repathT = 3; if (u.wait > 0) return; if (pathTo(u, goalNear(ax, ay, 2), ax, ay, false, 8000) === 'fail') { u.state = 'guard'; } return; }
      if (stepMove(u, dt) >= 1) u.path = null;
      return;
    }
    case 'idle': case 'guard': {
      if (c) { u.state = c.state === 'retreat' ? 'retreat' : c.state; u.path = null; return; }
      if (f.alarm && u.type !== 'kepala' && dist2(u.x, u.y, f.alarm.x, f.alarm.y) < 900 && dist2(u.x, u.y, f.alarm.x, f.alarm.y) > 9) { setTask(u, 'defend', null); return; }
      const rid = regionAt(u.x, u.y), posts = f.posts.filter(p => regionAt(p[0], p[1]) === rid);
      const post = posts.length ? posts[u.id % posts.length] : regionAt(f.home.x, f.home.y) === rid ? [f.home.x, f.home.y + 3] : [u.x, u.y];
      const px = Math.floor(post[0]), py = Math.floor(post[1]);
      if (dist2(u.x, u.y, px + 0.5, py + 0.5) < 3) { u.state = 'guard'; u.moving = false; if (chance(dt * 0.05)) { u.path = null; u.state = 'patrol'; } return; }
      if (!u.path) { if (u.wait > 0) return; if (pathTo(u, goalNear(px, py, 1), px, py, false, 6000) === 'fail') { u.wait = 3; } return; }
      if (stepMove(u, dt) >= 1) u.path = null;
      return;
    }
    case 'patrol': {
      if (!u.path) {
        const b = pick(S.buildings.filter(x => x.f === f.id && x.done)) ;
        if (!b) { u.state = 'idle'; return; }
        const tx = clamp(b.x + rndi(-3, 3), 0, S.w - 1), ty = clamp(b.y + rndi(-3, 3), 0, S.h - 1);
        if (pathTo(u, goalNear(tx, ty, 1), tx, ty, false, 4000) !== 'ok') { u.state = 'idle'; return; }
      }
      if (stepMove(u, dt) >= 1) { u.path = null; u.state = 'idle'; }
      return;
    }
    default: u.state = 'idle';
  }
}

// ---------- Kapal ----------
const BOAT_CAP = 25;
const boatWr = u => S.wregion ? S.wregion[tI(clamp(Math.floor(u.x), 0, S.w - 1), clamp(Math.floor(u.y), 0, S.h - 1))] : -1;
// petak air di tepi bangunan (dermaga) pada badan air wr — atau badan air terbesar bila wr < 0
function dockWater(b, wr = -1) {
  let best = null, bs = -1;
  for (let yy = b.y - 1; yy <= b.y + b.h; yy++) for (let xx = b.x - 1; xx <= b.x + b.w; xx++) {
    if (!inB(xx, yy) || (xx >= b.x && xx < b.x + b.w && yy >= b.y && yy < b.y + b.h)) continue;
    const i = tI(xx, yy);
    if (!waterCost(i) || (wr >= 0 && S.wregion[i] !== wr)) continue;
    const s = S.wregionSize[S.wregion[i]] || 0;
    if (s > bs) { bs = s; best = [xx + 0.5, yy + 0.5]; }
  }
  return best;
}
function nearestDock(f, x, y, wr) {
  let best = null, bd = Infinity;
  for (const b of S.buildings) {
    if (b.f !== f.id || !b.done || !BT[b.type].dock || !dockWater(b, wr)) continue;
    const d = dist2(b.x + 1, b.y + 1, x, y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function updateBoat(u, f, dt) {
  if (UT[u.type].fishing) updateFishingBoat(u, f, dt);
  else if (UT[u.type].transport) updateTransport(u, f, dt);
  else if (UT[u.type].mil) updateWarship(u, f, dt);
}
// ---------- Kapal perang ----------
function warshipTarget(u) {
  const U = UT[u.type];
  let best = null, bs = Infinity;
  forUnitsNear(u.x, u.y, 10, o => {
    if (!hostile(u.f, o.f) || o.hidden) return;
    const d = dist2(o.x, o.y, u.x, u.y), naval = UT[o.type].naval;
    if (!naval && d > (U.range + 0.5) ** 2) return; // unit darat: hanya yang terjangkau dari air
    const s = d * (naval ? (UT[o.type].mil ? 0.4 : 0.7) : 1);
    if (s < bs) { bs = s; best = o; }
  });
  return best || nearestHostileBld(u, U.range + 0.5); // bangunan musuh di tepi pantai
}
function updateWarship(u, f, dt) {
  const U = UT[u.type];
  if (u.hp < u.maxhp * 0.3 && u.state !== 'repair') setTask(u, 'repair', null);
  if (u.state === 'repair') { // pulang ke dermaga untuk diperbaiki
    const r = parkAtDock(u, f, dt);
    if (r === 'here' || r === 'none') { u.hp = Math.min(u.maxhp, u.hp + dt * 5); if (u.hp >= u.maxhp * 0.9) u.state = 'idle'; }
    return;
  }
  if (u.thinkT <= 0) {
    u.thinkT = 0.5;
    const t = warshipTarget(u);
    if (t) { if (u.tgt !== t) { u.tgt = t; u.path = null; } u.state = 'engage'; }
    else if (u.state === 'engage') { u.state = 'idle'; u.tgt = null; u.path = null; }
  }
  if (u.state === 'engage') {
    const t = u.tgt;
    if (!t || t.dead || (t.kind === 'unit' && (t.hidden || !S.byId.has(t.id)))) { u.state = 'idle'; u.tgt = null; return; }
    if (distToTarget(u, t) <= U.range + (t.kind === 'bld' ? 0.6 : 0)) { u.path = null; u.moving = false; attack(u, t); return; }
    if (!u.path || u.repathT <= 0) {
      u.repathT = 1.5;
      const [tx, ty] = tgtPos(t), R2 = (U.range - 0.8) ** 2;
      if (pathTo(u, i => dist2((i % S.w) + 0.5, ((i / S.w) | 0) + 0.5, tx, ty) <= R2, Math.floor(tx), Math.floor(ty), false, 5000) === 'fail') { u.state = 'idle'; u.tgt = null; u.wait = 2; return; }
    }
    if (stepMove(u, dt) >= 1) u.path = null;
    return;
  }
  // tanpa sasaran: kawal kapal angkut penyerbu, atau berpatroli di perairan dermaga
  const esc = f.campaign && f.campaign.naval ? S.byId.get(f.campaign.ship) : null;
  if (esc && !esc.dead && boatWr(esc) === boatWr(u)) {
    if (distf(u.x, u.y, esc.x, esc.y) > 4 && (!u.path || u.repathT <= 0)) { u.repathT = 2; pathTo(u, goalNear(Math.floor(esc.x), Math.floor(esc.y), 2), Math.floor(esc.x), Math.floor(esc.y), false, 6000); }
  } else if (!u.path && u.wait <= 0) {
    const dock = nearestDock(f, u.x, u.y, boatWr(u)), dw = dock && dockWater(dock, boatWr(u));
    u.wait = rnd(6, 12);
    if (dw) { const p = findFreeWater(dw[0] + rnd(-8, 8), dw[1] + rnd(-8, 8)); pathTo(u, goalNear(Math.floor(p[0]), Math.floor(p[1]), 1), Math.floor(p[0]), Math.floor(p[1]), false, 3000); }
  }
  if (u.path && stepMove(u, dt) !== 0) u.path = null;
}
// ---------- Kapal angkut ----------
function boardShip(u, ship) {
  releaseTarget(u);
  u.hidden = true; u.aboard = ship.id; u.ride = null; u.state = 'aboard'; u.path = null; u.tgt = null; u.moving = false;
  u.x = ship.x; u.y = ship.y;
  if (!ship.cargo.includes(u.id)) ship.cargo.push(u.id);
}
function disembark(ship, lx, ly) {
  for (const id of ship.cargo) {
    const p = S.byId.get(id);
    if (!p || p.dead || p.aboard !== ship.id) continue;
    const t = findFreeNear(lx, ly, p.f);
    p.hidden = false; p.aboard = null; p.ride = null; p.state = 'idle'; p.path = null; p.squad = false;
    p.x = t[0] + rnd(-0.2, 0.2); p.y = t[1] + rnd(-0.2, 0.2); p.px = undefined;
  }
  ship.cargo = [];
}
// penumpang berjalan ke tepi dekat kapal yang sedang menunggu, lalu naik
function rideShip(u, f, dt) {
  const ship = S.byId.get(u.ride), M = ship && ship.mission;
  if (!ship || ship.dead || !M || M.state !== 'load' || !M.units.includes(u.id)) { u.ride = null; if (u.state === 'toShip') u.state = 'idle'; return false; }
  if (u.state !== 'toShip') { releaseTarget(u); setTask(u, 'toShip', null); }
  if (M.ready && distf(u.x, u.y, ship.x, ship.y) < 2.9) { boardShip(u, ship); return true; }
  if (!u.path || u.repathT <= 0) {
    if (u.wait > 0) return true;
    u.repathT = 4;
    const sx = Math.floor(ship.x), sy = Math.floor(ship.y);
    if (pathTo(u, goalNear(sx, sy, 2), sx, sy, false, 6000) === 'fail') u.wait = 2;
    return true;
  }
  if (stepMove(u, dt) !== 0) u.path = null;
  return true;
}
// misi: load (menjemput di dermaga) → sail → unload → return (pulang ke dermaga)
function updateTransport(u, f, dt) {
  const M = u.mission;
  if (!M) { u.state = 'idle'; return parkAtDock(u, f, dt); }
  u.state = M.state;
  M.t = (M.t || 0) + dt;
  if (M.state === 'load') {
    let goal, gx, gy;
    if (M.dock != null) {
      const dock = S.byId.get(M.dock);
      if (!dock || dock.dead) { abortMission(u, f); return; }
      goal = goalAdj(dock.x, dock.y, dock.w, dock.h, false); gx = dock.x; gy = dock.y;
    } else { goal = goalNear(M.pickup[0], M.pickup[1], 1); gx = M.pickup[0]; gy = M.pickup[1]; } // jemput di pantai
    if (!M.ready) { const r = sailTo(u, dt, goal, gx, gy); if (r === 'here') M.ready = true; else if (r === 'fail') abortMission(u, f); return; }
    u.moving = false;
    const live = M.units.filter(id => { const p = S.byId.get(id); return p && !p.dead; });
    M.units = live;
    const aboard = u.cargo.length;
    if (!live.length) { abortMission(u, f); return; }
    if (aboard >= live.length || (aboard > 0 && M.t > 90)) { M.state = 'sail'; M.t = 0; u.path = null; for (const id of live) { const p = S.byId.get(id); if (p && p.aboard !== u.id) p.ride = null; } }
    else if (M.t > 150) abortMission(u, f);
    return;
  }
  if (M.state === 'sail') {
    const r = sailTo(u, dt, goalNear(M.water[0], M.water[1], 1), M.water[0], M.water[1]);
    if (r === 'here') { M.state = 'unload'; M.t = 0; }
    else if (r === 'fail' || M.t > DAY * 2) abortMission(u, f);
    return;
  }
  if (M.state === 'unload') {
    const ids = u.cargo.slice();
    disembark(u, M.land[0] + 0.5, M.land[1] + 0.5);
    if (typeof onShipLanded === 'function') onShipLanded(f, u, M, ids);
    u.mission = { state: 'return', t: 0, kind: 'return' }; u.path = null;
    return;
  }
  if (M.state === 'return') { if (parkAtDock(u, f, dt) === 'here' || M.t > DAY * 2) u.mission = null; }
}
// berlayar ke tujuan; 'here' bila sudah tiba
function sailTo(u, dt, goal, tx, ty) {
  if (goal(tI(clamp(Math.floor(u.x), 0, S.w - 1), clamp(Math.floor(u.y), 0, S.h - 1)))) { u.moving = false; u.path = null; return 'here'; }
  if (!u.path) {
    if (u.wait > 0) return 'wait';
    const r = pathTo(u, goal, Math.floor(tx), Math.floor(ty), false, 16000);
    if (r === 'fail') { u.wait = 3; u.failN = (u.failN || 0) + 1; return u.failN > 4 ? 'fail' : 'wait'; }
    u.failN = 0;
    return 'go';
  }
  const m = stepMove(u, dt);
  if (m === 1) { u.path = null; return 'here'; }
  if (m === 2) u.path = null;
  return 'go';
}
function parkAtDock(u, f, dt) {
  const dock = nearestDock(f, u.x, u.y, boatWr(u));
  if (!dock) { u.moving = false; return 'none'; }
  return sailTo(u, dt, goalAdj(dock.x, dock.y, dock.w, dock.h, false), dock.x, dock.y);
}
function abortMission(u, f) {
  const M = u.mission;
  if (M && M.units) for (const id of M.units) { const p = S.byId.get(id); if (p && p.ride === u.id) p.ride = null; }
  if (u.cargo.length) { // turunkan penumpang di dermaga terdekat
    const dock = nearestDock(f, u.x, u.y, boatWr(u)), d = dock ? doorTile(dock, f.id) : findFreeNear(u.x, u.y, f.id);
    disembark(u, d[0], d[1]);
  }
  if (M && M.paid) for (const k in M.paid) f.res[k] += M.paid[k];
  if (M && typeof onShipAborted === 'function') onShipAborted(f, u, M);
  u.mission = { state: 'return', t: 0, kind: 'return' }; u.path = null;
}
function updateFishingBoat(u, f, dt) {
  const wr = boatWr(u);
  if (u.thinkT <= 0) {
    u.thinkT = 1;
    let danger = false;
    forUnitsNear(u.x, u.y, 7, o => { if (!danger && hostile(u.f, o.f) && UT[o.type].naval && UT[o.type].mil) danger = true; });
    if (danger && u.state !== 'toDrop') { releaseTarget(u); setTask(u, 'toDrop', null); } // kabur ke dermaga
  }
  switch (u.state) {
    case 'idle': {
      if (u.carry >= 1) { setTask(u, 'toDrop', null); return; }
      if (u.wait > 0) return;
      const r = nearestRes('food', u.x, u.y, f.id, 45, true, wr) || nearestRes('gold', u.x, u.y, f.id, 45, true, wr);
      if (!r) { u.wait = 4; return; }
      r.claims++; setTask(u, 'toRes', r); u.claimed = true;
      return;
    }
    case 'toRes': {
      const r = u.tgt;
      if (!r || r.dead || r.amt <= 0) { releaseTarget(u); u.state = 'idle'; return; }
      if (!u.path) {
        if (u.wait > 0) return;
        if (pathTo(u, goalAdj(r.x, r.y, 1, 1, false), r.x, r.y, false, 7000) === 'fail') { r.unreach[u.f] = S.t + 60; releaseTarget(u); u.state = 'idle'; u.wait = 2; }
        return;
      }
      const m = stepMove(u, dt);
      if (m === 1) u.state = 'harvest'; else if (m === 2) u.path = null;
      return;
    }
    case 'harvest': {
      const r = u.tgt;
      if (!r || r.dead || r.amt <= 0 || distf(u.x, u.y, r.x + 0.5, r.y + 0.5) > 1.9) { releaseTarget(u); u.state = u.carry >= 1 ? 'toDrop' : 'idle'; u.path = null; return; }
      const amt = Math.min(r.amt, (r.rtype === 'gold' ? 0.5 : 1.1) * (1 + 0.15 * f.age) * dt);
      r.amt -= amt; u.carry += amt; u.ctype = r.rtype; u.atk = 0.3; u.face = r.x + 0.5 > u.x ? 1 : -1;
      if (chance(dt * 1.5)) S.particles.push({ x: r.x + 0.5, y: r.y + 0.4, vx: rnd(-1, 1), vy: rnd(-1.8, -0.6), life: 0.4, col: r.rtype === 'gold' ? '#f5e6a0' : '#bfe4ff', g: 6 });
      if (u.carry >= BOAT_CAP || r.amt <= 0) { if (r.amt <= 0) releaseTarget(u); u.state = 'toDrop'; u.path = null; }
      return;
    }
    case 'toDrop': {
      if (!u.dropB || u.dropB.dead) { u.dropB = nearestDock(f, u.x, u.y, wr); u.path = null; }
      const b = u.dropB;
      if (!b) { u.moving = false; u.wait = 5; return; }
      if (!u.path) {
        if (u.wait > 0) return;
        if (pathTo(u, goalAdj(b.x, b.y, b.w, b.h, false), b.x, b.y, false, 9000) === 'fail') { u.dropB = null; u.wait = 3; }
        return;
      }
      const m = stepMove(u, dt);
      if (m === 1) {
        const n = Math.floor(u.carry);
        if (n > 0 && u.ctype) { f.res[u.ctype] += n; if (u.ctype === 'food') f.stats.fish = (f.stats.fish || 0) + n; }
        u.carry = 0; u.dropB = null; u.path = null;
        const r = u.tgt;
        if (r && !r.dead && r.amt > 0 && u.claimed) u.state = 'toRes'; else { releaseTarget(u); u.tgt = null; u.state = 'idle'; }
      } else if (m === 2) u.path = null;
      return;
    }
    default: u.state = 'idle';
  }
}

// ---------- Hewan ----------
function updateAnimal(u, dt) {
  if (u.thinkT <= 0) {
    u.thinkT = 0.6;
    let threat = null;
    forUnitsNear(u.x, u.y, 4, o => { if (o.f >= 0 && !threat) threat = o; });
    if (u.fleeFrom && !u.fleeFrom.dead && distf(u.x, u.y, u.fleeFrom.x, u.fleeFrom.y) < 6) threat = u.fleeFrom;
    if (threat) {
      const ax = clamp(Math.floor(u.x + (u.x - threat.x) * 2 + rnd(-2, 2)), 1, S.w - 2), ay = clamp(Math.floor(u.y + (u.y - threat.y) * 2 + rnd(-2, 2)), 1, S.h - 2);
      if (passableFor(ax, ay, -1)) { pathTo(u, goalNear(ax, ay, 1), ax, ay, false, 300); u.run = true; }
    } else if (!u.path && chance(0.15)) {
      const hx = u.hx != null ? u.hx : u.x, hy = u.hy != null ? u.hy : u.y;
      const tx = clamp(Math.floor(hx + rnd(-5, 5)), 1, S.w - 2), ty = clamp(Math.floor(hy + rnd(-5, 5)), 1, S.h - 2);
      if (passableFor(tx, ty, -1)) { pathTo(u, goalNear(tx, ty, 0), tx, ty, false, 300); u.run = false; }
    }
  }
  if (u.path) { const spd = u.run ? 1 : 0.35; const m = stepMove(u, dt * spd); if (m !== 0) u.path = null; }
}

// ---------- Pembaruan unit ----------
function updateUnit(u, dt) {
  u.cd -= dt; u.thinkT -= dt; u.atk -= dt; u.repathT = (u.repathT || 0) - dt;
  if (u.wait > 0) u.wait -= dt;
  if (u.f < 0) { updateAnimal(u, dt); return; }
  const f = S.factions[u.f];
  if (UT[u.type].naval) { u.stuckT -= dt; if (u.stuckT <= 0) { u.stuckT = 1; unstick(u); } updateBoat(u, f, dt); return; }
  // kebutuhan
  const ws = seasonIdx() === 3 ? 1.15 : 1;
  u.hunger -= dt * 100 / (DAY * 1.15) * ws * (u.hidden ? 0.6 : 1);
  if (u.hunger <= 0) { u.hunger = 0; u.hp -= dt * 0.5; if (u.hp <= 0) { killUnit(u, null); return; } }
  if (u.type === 'anak' && S.t - u.born > DAY * 1.4) {
    u.type = 'warga'; u.maxhp = UT.warga.hp; u.hp = Math.min(u.maxhp, u.hp + 25);
    if (u.v >= 16) u.v = u.v; // tetap
  }
  if (u.hidden && u.state === 'aboard') {
    const sh = S.byId.get(u.aboard);
    if (!sh || sh.dead) { killUnit(u, null); return; }
    u.x = sh.x; u.y = sh.y;
    return;
  }
  if (u.hidden) {
    if (u.state === 'sleep' && !isNight()) { unhide(u, S.byId.get(u.inside)); return; }
    if (u.state === 'hide' && (!f.alarm || S.t - f.alarm.t > 6)) { unhide(u, S.byId.get(u.inside)); return; }
    if (u.state !== 'sleep' && u.state !== 'hide') unhide(u, S.byId.get(u.inside));
    if (u.hidden && u.hp < u.maxhp && u.hunger > 0) u.hp = Math.min(u.maxhp, u.hp + dt * 1.5);
    return;
  }
  u.stuckT -= dt;
  if (u.stuckT <= 0) { u.stuckT = 1; unstick(u); }
  if (u.ride && rideShip(u, f, dt)) return;
  if (UT[u.type].mil) updateSoldier(u, f, dt);
  else updateVillager(u, f, dt);
}

// ---------- Bangunan per tick ----------
function updateBuilding(b, dt) {
  if (!b.done) return;
  const D = BT[b.type], f = S.factions[b.f];
  if (D.shoot) {
    b.cd -= dt;
    if (b.cd <= 0) {
      b.cd = 0.5;
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      let best = null, bd = D.shoot.r * D.shoot.r;
      forUnitsNear(cx, cy, D.shoot.r, o => { if (hostile(b.f, o.f) && !o.hidden) { const d = dist2(o.x, o.y, cx, cy); if (d < bd) { bd = d; best = o; } } });
      if (best) {
        b.cd = D.shoot.cd;
        playSfx('tower', cx, cy);
        S.projectiles.push({ x: cx, y: b.y - (b.type === 'menara' ? 1.2 : 0.3), tgt: best, dmg: D.shoot.dmg * (1 + 0.25 * f.age), src: { f: b.f, id: b.id, kind: 'bld' }, sf: b.f, sp: 15, life: 2 });
      }
    }
  }
  if (b.queue.length) {
    const q = b.queue[0];
    q.t -= dt;
    if (q.t <= 0) {
      b.queue.shift();
      const d = BT[b.type].dock ? dockWater(b) || doorTile(b, b.f) : doorTile(b, b.f);
      const u = spawnUnit(f, q.type, d[0], d[1]);
      u.name = (u.female ? pick(NAMES_F) : pick(NAMES_M));
    }
  }
  if (b.hp < b.maxhp * 0.35 && chance(dt * 3)) S.particles.push({ x: b.x + rnd(0.2, b.w - 0.2), y: b.y + rnd(0, b.h * 0.5), vx: rnd(-0.3, 0.3), vy: rnd(-1.6, -0.8), life: rnd(0.6, 1.2), col: pick(['#ff9a30', '#ff5a20', '#555']), g: -0.5 });
}

function updateProjectiles(dt) {
  for (const p of S.projectiles) {
    const t = p.tgt;
    p.life -= dt;
    if (!t || t.dead || t.hidden) { p.life = 0; continue; }
    const [tx, ty] = t.kind === 'unit' ? [t.x, t.y - 0.4] : [t.x + t.w / 2, t.y + t.h / 2];
    const dx = tx - p.x, dy = ty - p.y, d = Math.sqrt(dx * dx + dy * dy), step = p.sp * dt;
    p.ang = Math.atan2(dy, dx);
    if (d <= step) {
      // penembak bisa sudah tiada (mis. setelah dimuat dari file) → kemenangan tetap untuk sukunya
      const src = p.src && p.src.kind === 'bld' ? { f: p.src.f, id: p.src.id, kills: 0 } : p.src || (Number.isInteger(p.sf) ? { f: p.sf, id: -1, kills: 0 } : null);
      dealDamage(t, p.dmg, src); p.life = 0;
    }
    else { p.x += dx / d * step; p.y += dy / d * step; }
  }
  S.projectiles = S.projectiles.filter(p => p.life > 0);
}
function updateParticles(dt) {
  for (const p of S.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; }
  if (S.particles.length > 1500) S.particles.splice(0, S.particles.length - 1500);
  S.particles = S.particles.filter(p => p.life > 0);
}

// ---------- Dunia per detik ----------
let _secAcc = 0;
function worldSecond() {
  const sIdx = seasonIdx();
  if (sIdx !== S.lastSeason) {
    if (S.lastSeason >= 0) playSfx('season');
    if (S.lastSeason >= 0) chron(`${SEASON_ICON[sIdx]} ${SEASONS[sIdx]} tiba (Tahun ${yearNum()}).${sIdx === 3 ? ' Ladang berhenti berproduksi.' : sIdx === 2 ? ' Saatnya menimbun makanan.' : ''}`);
    S.lastSeason = sIdx;
  }
  // cuaca
  if (S.t > S.weather.until) {
    const w = sIdx === 3 ? ['cerah', 'salju', 'salju', 'cerah'] : sIdx === 0 ? ['cerah', 'hujan', 'cerah', 'hujan'] : sIdx === 1 ? ['cerah', 'cerah', 'cerah', 'hujan'] : ['cerah', 'hujan', 'cerah'];
    S.weather = { type: pick(w), until: S.t + rnd(DAY * 0.4, DAY * 1.3) };
  }
  // tunas pohon tumbuh kembali
  for (let k = S.saplings.length - 1; k >= 0; k--) {
    const s = S.saplings[k];
    if (S.t >= s.t) { S.saplings.splice(k, 1); if (S.block[tI(s.x, s.y)] < 0 && !unitOnTile(s.x, s.y)) addRes('pohon', s.x, s.y, s.variant); }
  }
  for (const r of S.resources) {
    if (r.res === 'semak' && sIdx !== 3 && r.amt < r.max) { r.amt = Math.min(r.max, r.amt + 0.12); if (r.amt > 15) r.variant = 1; }
    else if (r.res === 'ikan' && r.amt < r.max) r.amt = Math.min(r.max, r.amt + (sIdx === 3 ? 0.08 : 0.2));
    else if (RES_DEF[r.res].boat && r.amt < r.max) r.amt = Math.min(r.max, r.amt + RES_DEF[r.res].rate * (sIdx === 3 ? 0.4 : 1));
    else if (r.res === 'bangkai') { r.amt -= 0.15; if (r.amt <= 0 || S.t - r.born > DAY * 2) r.amt = 0; }
  }
  for (const r of S.resources.slice()) if (r.res === 'bangkai' && r.amt <= 0 && r.claims === 0) removeRes(r);
  // hewan
  const deer = S.units.filter(u => u.f < 0).length;
  if (deer < S.deerTarget && chance(0.05)) spawnHerd();
  if (S.territoryDirty) computeTerritory();
  if (S.regionDirty) computeRegions();
  S.marks = S.marks.filter(m => S.t - m.t < (m.kind === 'puing' ? DAY * 1.5 : DAY * 0.8));
}
function unitOnTile(x, y) { let r = false; forUnitsNear(x + 0.5, y + 0.5, 0.8, () => { r = true; }); return r; }
function spawnHerd() {
  for (let tries = 0; tries < 40; tries++) {
    const x = rndi(2, S.w - 3), y = rndi(2, S.h - 3), i = tI(x, y);
    if ((S.terrain[i] !== T_GRASS && S.terrain[i] !== T_FOREST) || S.block[i] >= 0 || S.territory[i] >= 0) continue;
    const n = rndi(2, 5);
    for (let k = 0; k < n; k++) { const d = spawnUnit(null, 'rusa', x + rnd(-1.5, 1.5), y + rnd(-1.5, 1.5)); d.hx = x; d.hy = y; }
    return;
  }
}

// ---------- Kelahiran & penelitian ----------
function factionSecond(f) {
  const pop = S.units.filter(u => u.f === f.id && !UT[u.type].naval).length; // kapal bukan jiwa
  f.pop = pop;
  f.stats.maxPop = Math.max(f.stats.maxPop, pop);
  const balai = nearestBld(f, f.home.x, f.home.y, b => b.done && b.type === 'balai');
  if (balai) { f.home.x = balai.x + 1.5; f.home.y = balai.y + 1.5; f.camp = null; }
  const sI = seasonIdx(), needFood = pop < 8 ? 50 + pop * 8 : 120 + pop * (sI === 2 ? 26 : sI === 3 ? 16 : 11); // suku kecil: cukup sedikit cadangan untuk tumbuh lagi
  const civ = S.units.filter(u => u.f === f.id && !UT[u.type].mil && !UT[u.type].naval).length, maxCiv = 50 + f.age * 12;
  if (balai && pop < f.popCap && civ < maxCiv && f.res.food >= needFood && S.t >= f.birthT) {
    f.res.food -= 50;
    const d = doorTile(balai, f.id);
    spawnUnit(f, 'anak', d[0], d[1]);
    f.birthT = S.t + rnd(10, 20) * (seasonIdx() === 3 ? 1.6 : 1);
  }
  if (Math.floor(S.t) % 5 === 0 && balai) {
    let traded = false;
    if (f.res.food > 1500) { f.res.food -= 60; f.res.gold += 10; traded = true; }
    if (f.res.wood > 1200) { f.res.wood -= 60; f.res.gold += 10; traded = true; }
    if (f.res.stone > 1000) { f.res.stone -= 40; f.res.gold += 10; traded = true; }
    if (traded && !f.traded) { f.traded = true; chron(`💰 ${f.name} membuka jalur dagang — hasil bumi berlebih ditukar dengan emas.`, f.home.x, f.home.y, f.id); }
  }
  if (f.research) {
    f.research.t -= 1;
    if (f.research.t <= 0) { f.age++; f.research = null; playSfx('age', f.home.x, f.home.y); chron(`📜 ${f.name} memasuki ${AGES[f.age].name}! Pekerja & pasukan menjadi lebih kuat.`, f.home.x, f.home.y, f.id); }
  }
  // kepala suku baru
  if (!f.leader && S.t > f.leaderT) {
    const cand = S.units.filter(u => u.f === f.id && (u.type === 'prajurit' || u.type === 'warga'));
    if (cand.length) {
      const c = cand.sort((a, b) => (b.kills * 50 + (S.t - b.born)) - (a.kills * 50 + (S.t - a.born)))[0];
      releaseTarget(c);
      c.type = 'kepala'; c.maxhp = UT.kepala.hp; c.hp = c.maxhp; c.state = 'idle'; c.job = null; c.carry = 0; c.female = false; c.v = c.v & 15;
      f.leader = c.id;
      chron(`👑 ${c.name} diangkat menjadi Kepala Suku baru ${f.name}.`, c.x, c.y, f.id);
    }
  }
  // musnah?
  if (pop === 0 || (!S.buildings.some(b => b.f === f.id) && !S.units.some(u => u.f === f.id && u.type === 'warga'))) { eliminateFaction(f); return; }
  if (pop <= 2) { if (!f.declineT) f.declineT = S.t; else if (S.t - f.declineT > DAY * 3) collapseFaction(f); }
  else f.declineT = 0;
}
// suku yang tinggal ≤2 jiwa terlalu lama: runtuh; sisanya bergabung dengan tetangga paling bersahabat
function collapseFaction(f) {
  let host = null, best = -Infinity;
  for (const g of S.factions) if (g.alive && g.id !== f.id && !f.war[g.id] && (f.relations[g.id] || 0) > best) { best = f.relations[g.id] || 0; host = g; }
  eliminateFaction(f, host, host ? `🍂 ${f.name} runtuh — sisa warganya bergabung dengan ${host.name}.` : `🍂 ${f.name} runtuh dan lenyap dari sejarah.`);
}
function eliminateFaction(f, absorber = null, msg = null) {
  if (!f.alive) return;
  f.alive = false;
  let conq = absorber, best = 0;
  if (!conq) for (const g of S.factions) if (g.alive && g.id !== f.id && f.war[g.id] && (f.warLoss[g.id] || 0) >= best) { best = f.warLoss[g.id] || 0; conq = g; }
  for (const u of S.units) if (u.f === f.id) {
    if (conq && u.type !== 'kepala') { releaseTarget(u); u.f = conq.id; u.state = 'idle'; u.squad = false; u.job = null; u.tgt = null; u.path = null; }
    else killUnit(u, null);
  }
  for (const b of S.buildings.slice()) if (b.f === f.id) destroyBuilding(b, conq ? conq.id : -1);
  for (const g of S.factions) { g.war[f.id] = false; g.allies[f.id] = false; if (g.campaign && g.campaign.g === f.id) g.campaign.state = 'retreat'; }
  f.war = {}; f.campaign = null;
  S.deadFactions++;
  playSfx('gong', f.home.x, f.home.y);
  chron(msg || (conq ? `💀 ${f.name} telah ditaklukkan oleh ${conq.name}! Para penyintas bergabung dengan pemenang.` : `💀 ${f.name} telah musnah dari dunia.`), f.home.x, f.home.y, f.id);
}

// ---------- Suku pengembara baru ----------
function trySpawnNomads() {
  const alive = S.factions.filter(f => f.alive).length;
  if (alive >= S.maxFactions || S.factions.length >= 14) return;
  const spot = findStartSpot(20, 22);
  if (!spot) return;
  const k = S.factions.length;
  const def = { name: NOMAD_NAMES[k % NOMAD_NAMES.length], color: NOMAD_COLORS[k % NOMAD_COLORS.length], agg: rnd(0.3, 0.9), def: rnd(0.3, 0.9), exp: rnd(0.4, 0.9), ind: rnd(0.3, 0.9) };
  if (S.factions.some(f => f.name === def.name)) def.name += ' Baru';
  const f = createFaction(def, spot[0], spot[1], 6, true);
  f.res = { food: 300, wood: 260, stone: 80, gold: 60 };
  playSfx('nomad', spot[0], spot[1]);
  chron(`🏕️ ${f.name} — suku pengembara baru — tiba dan mendirikan desa!`, spot[0], spot[1], f.id);
}
function findStartSpot(minDistTerr, minDistHome, rng = Math.random) {
  let best = null, bs = -Infinity;
  for (let tries = 0; tries < 500; tries++) {
    const x = Math.floor(6 + rng() * (S.w - 12)), y = Math.floor(6 + rng() * (S.h - 12)), i = tI(x, y);
    if (S.terrain[i] !== T_GRASS) continue;
    let ok = true;
    for (const f of S.factions) if (f.alive && distf(x, y, f.home.x, f.home.y) < minDistHome) { ok = false; break; }
    let sameIsle = 0; // sebar suku ke daratan/pulau berbeda bila memungkinkan
    if (S.region) for (const f of S.factions) if (f.alive && regionAt(f.home.x, f.home.y) === S.region[i]) sameIsle++;
    if (!ok) continue;
    let s = 0, land = 0, terr = 0;
    for (let yy = y - 8; yy <= y + 8; yy += 2) for (let xx = x - 8; xx <= x + 8; xx += 2) {
      if (!inB(xx, yy)) continue;
      const j = tI(xx, yy);
      if (S.territory[j] >= 0) terr++;
      if (TER_COST[S.terrain[j]]) land++;
      const b = S.block[j]; if (b >= 0) { const e = S.byId.get(b); if (e && e.kind === 'res') s += e.rtype === 'wood' ? 1 : 3; }
    }
    if (terr > 0 || land < 60) continue;
    for (let yy = y - 3; yy <= y + 3; yy++) for (let xx = x - 3; xx <= x + 3; xx++) if (!inB(xx, yy) || !TER_COST[S.terrain[tI(xx, yy)]]) ok = false;
    if (!ok) continue;
    s += land * 0.3 + rng() * 10 - sameIsle * 12;
    if (s > bs) { bs = s; best = [x, y]; }
  }
  return best;
}
// pastikan setiap desa awal punya sumber daya dasar di sekitarnya
function ensureStartResources(x, y) {
  const count = (kind, r) => { let n = 0; for (const e of S.resources) if (e.res === kind && distf(e.x, e.y, x, y) < r) n++; return n; };
  const scatter = (kind, n, r0, r1, cluster) => {
    for (let k = 0, tries = 0; k < n && tries < 400; tries++) {
      const a = rnd(0, Math.PI * 2), d = rnd(r0, r1);
      const cx = Math.floor(x + Math.cos(a) * d), cy = Math.floor(y + Math.sin(a) * d);
      for (let c = 0; c < cluster && k < n; c++) {
        const xx = cx + rndi(-1, 1), yy = cy + rndi(-1, 1);
        if (!inB(xx, yy) || !TER_COST[S.terrain[tI(xx, yy)]] || S.block[tI(xx, yy)] >= 0) continue;
        if (addRes(kind, xx, yy, kind === 'pohon' ? rndi(0, 1) : 0)) k++;
      }
    }
  };
  if (count('pohon', 14) < 30) scatter('pohon', 30 - count('pohon', 14), 6, 13, 5);
  if (count('semak', 10) < 6) scatter('semak', 7, 5, 10, 3);
  if (count('batu', 16) < 5) scatter('batu', 6, 8, 14, 3);
  if (count('emas', 18) < 4) scatter('emas', 5, 9, 16, 3);
}

// ---------- Tick utama ----------
function simTick(dt) {
  for (const u of S.units) { u.px = u.x; u.py = u.y; } // untuk interpolasi gambar
  for (const p of S.projectiles) { p.px = p.x; p.py = p.y; }
  S.t += dt; S.tick++;
  S.pathBudget = 30000;
  rebuildUnitGrid();
  for (const u of S.units) if (!u.dead) updateUnit(u, dt);
  for (const b of S.buildings.slice()) if (!b.dead) updateBuilding(b, dt);
  updateProjectiles(dt);
  updateParticles(dt);
  _secAcc += dt;
  if (_secAcc >= 1) {
    _secAcc -= 1;
    worldSecond();
    for (const f of S.factions) if (f.alive) factionSecond(f);
    if (Math.floor(S.t) % 60 === 0) worldPowerCheck();
    if (Math.floor(S.t) % 30 === 0) S.history.push({ t: S.t, p: S.factions.map(f => f.alive ? f.pop || 0 : 0) });
    if (Math.floor(S.t) % (DAY * 3) === 0 && S.t > DAY * 6 && chance(0.5)) trySpawnNomads();
  }
  for (const f of S.factions) {
    if (!f.alive) continue;
    f.nextThink -= dt; f.nextDiplo -= dt;
    if (f.nextThink <= 0) { f.nextThink = 1; factionThink(f); }
    if (f.nextDiplo <= 0) { f.nextDiplo = 3; diplomacy(f); }
  }
  if (S.tick % 10 === 0) S.units = S.units.filter(u => !u.dead);
}

// ---------- Dunia baru ----------
function createWorld(opts) {
  const rng = newWorldState(opts);
  S.maxFactions = opts.factions;
  computeRegions();
  const defs = FACTION_DEFS.slice().sort(() => rng() - 0.5).slice(0, opts.factions);
  const minD = Math.min(S.w, S.h) * (opts.factions > 4 ? 0.3 : 0.4);
  for (const def of defs) {
    let spot = null;
    for (let d = minD; d >= 10 && !spot; d -= 4) spot = findStartSpot(0, d, rng);
    if (!spot) continue;
    ensureStartResources(spot[0], spot[1]);
    createFaction(def, spot[0], spot[1], opts.villagers);
    chron(`🏕️ ${def.name} mendirikan desa pertamanya.`, spot[0], spot[1], S.factions.length - 1);
  }
  S.deerTarget = Math.floor(S.w * S.h / 450);
  for (let k = 0; k < S.deerTarget / 3; k++) spawnHerd();
  computeTerritory();
  for (const f of S.factions) factionThink(f);
}
