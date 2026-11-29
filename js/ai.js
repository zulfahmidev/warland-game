'use strict';
// ===================== OTAK FAKSI (AI strategis berbasis utilitas) =====================
const JOBS = ['build', 'food', 'wood', 'stone', 'gold'];
const BUSY = ['flee', 'hide', 'fight', 'sleep', 'toSleep', 'toEat'];
const anyWar = f => S.factions.some(g => g.alive && f.war[g.id]);
const minorSite = type => !!(BT[type].wall || BT[type].bridge); // situs 1 petak: 1 tukang, tidak menahan pembangunan lain

function factionMetrics(f) {
  const m = { vill: [], kids: 0, sold: [], pop: 0, blds: {}, sites: [], repairs: [], farms: [], drops: [], barracks: [], boats: [], docks: [] };
  for (const u of S.units) {
    if (u.dead || u.f !== f.id) continue;
    if (UT[u.type].naval) { m.boats.push(u); continue; } // kapal bukan jiwa
    m.pop++;
    if (UT[u.type].mil) m.sold.push(u); else if (u.type === 'anak') m.kids++; else m.vill.push(u);
  }
  for (const b of S.buildings) {
    if (b.f !== f.id) continue;
    m.blds[b.type] = (m.blds[b.type] || 0) + 1;
    if (!b.done) { m.sites.push(b); continue; }
    if (b.hp < b.maxhp * 0.75 && S.t - b.lastHit > 8) m.repairs.push(b);
    const D = BT[b.type];
    if (D.farm) m.farms.push(b);
    if (D.drop) m.drops.push(b);
    if (b.type === 'barak') m.barracks.push(b);
    if (D.dock) m.docks.push(b);
  }
  return m;
}
function factionThink(f) {
  if (!f.alive) return;
  const m = f.m = factionMetrics(f);
  if (!m.vill.length && !m.kids && m.pop > 0) toWork(f, m); // tanpa pekerja: prajurit meletakkan senjata
  updateThreat(f);
  computePosts(f);
  allocateJobs(f, m);
  planBuildings(f, m);
  planWalls(f, m);
  planBridges(f, m);
  planMilitary(f, m);
  planFleet(f, m);
  planColony(f, m);
  ageUp(f, m);
  planExpansion(f, m);
  f.power = powerOf(f);
  if (!f.homeT || S.t > f.homeT) { f.homeT = S.t + 5; assignHomes(f, m); }
  updateCampaign(f, m);
  f.mode = modeText(f, m);
}

// suku tanpa warga/anak: satu prajurit (atau kepala suku bila tinggal sendiri) beralih menjadi warga
function toWork(f, m) {
  const u = m.sold.filter(x => !x.hidden && !x.ride && x.type !== 'kepala')[0] || m.sold.find(x => !x.hidden && !x.ride);
  if (!u) return;
  if (u.type === 'kepala') { f.leader = null; f.leaderT = S.t + DAY * 2; }
  releaseTarget(u);
  u.type = 'warga'; u.maxhp = UT.warga.hp; u.hp = Math.min(u.hp, u.maxhp); u.squad = false; u.job = null; u.state = 'idle'; u.tgt = null; u.path = null;
  chron(`🌾 Tanpa warga tersisa, ${u.name} meletakkan senjata dan menjadi warga ${f.name} agar suku tetap hidup.`, u.x, u.y, f.id);
}

// ---------- Ancaman ----------
function updateThreat(f) {
  let n = 0, sx = 0, sy = 0, str = 0;
  for (const u of S.units) {
    if (u.dead || u.hidden || u.f < 0 || !hostile(f.id, u.f)) continue;
    const i = tI(clamp(Math.floor(u.x), 0, S.w - 1), clamp(Math.floor(u.y), 0, S.h - 1));
    if (S.territory[i] === f.id) { n++; sx += u.x; sy += u.y; str += UT[u.type].val || 0.3; }
  }
  f.threat = str;
  if (n > 0) raiseAlarm(f, sx / n, sy / n);
  else if (f.alarm && S.t - f.alarm.t > 8) f.alarm = null;
}
function computePosts(f) {
  const p = [];
  for (const b of S.buildings) {
    if (b.f !== f.id || !b.done) continue;
    if (b.type === 'balai' || b.type === 'benteng') { p.push([b.x - 1, b.y + b.h], [b.x + b.w, b.y + b.h], [b.x + 1, b.y + b.h + 1], [b.x - 1, b.y - 1]); }
    else if (b.type === 'menara') p.push([b.x, b.y + 1]);
    else if (b.type === 'gerbang') p.push([b.x, b.y + (b.y > f.home.y ? -1 : 1)]);
  }
  f.posts = p.filter(([x, y]) => passableFor(x, y, f.id));
}

// ---------- Pembagian kerja ----------
function allocateJobs(f, m) {
  const V = m.vill, n = V.length;
  if (!n) return;
  const sIdx = seasonIdx();
  let siteNeed = 0;
  for (const b of m.sites) if (!b.unreach || b.unreach < S.t) siteNeed += minorSite(b.type) ? 1 : Math.min(3, 1 + Math.floor(BT[b.type].time / 25));
  siteNeed += Math.min(2, m.repairs.length);
  const builders = siteNeed ? Math.min(siteNeed, Math.max(1, Math.round(n * 0.35))) : 0;
  const rest = n - builders;
  const foodDays = f.res.food / Math.max(1, m.pop * 7);
  f.foodDays = foodDays;
  const target = sIdx === 2 ? 7 : sIdx === 1 ? 4 : 3; // hari cadangan yang diinginkan (menimbun sebelum musim dingin)
  let wF = foodDays < 1 ? 0.7 : foodDays < target ? 0.55 : foodDays > target * 2.5 ? 0.18 : 0.32;
  if (sIdx === 3) wF = Math.max(wF, 0.5);
  const lvl = (have, lo, hi) => have < lo ? 1 : have < hi ? 0.5 : 0.15;
  let wW = f.want.wood > 0 ? 0.38 : 0.28 * lvl(f.res.wood, 250, 700);
  let wS = f.want.stone > 0 ? 0.25 : (f.age >= 1 ? 0.12 : 0.05) * lvl(f.res.stone, 150, 450);
  let wG = f.want.gold > 0 ? 0.22 : (m.barracks.length ? 0.1 : 0.03) * lvl(f.res.gold, 150, 450);
  const tot = wF + wW + wS + wG;
  const want = { build: builders, food: Math.round(rest * wF / tot), stone: Math.round(rest * wS / tot), gold: Math.round(rest * wG / tot), wood: 0 };
  if (m.pop < 6 && f.res.food < 140) { want.food = rest; want.stone = 0; want.gold = 0; } // bertahan hidup: semua cari makan supaya bisa lahir lagi
  want.wood = Math.max(0, rest - want.food - want.stone - want.gold);
  const have = { build: 0, food: 0, wood: 0, stone: 0, gold: 0 };
  for (const u of V) if (u.job && have[u.job] != null) have[u.job]++;
  const deficit = () => { let b = null, bv = 0; for (const j of JOBS) { const v = want[j] - have[j]; if (v > bv) { bv = v; b = j; } } return b; };
  const surplus = () => { let b = null, bv = 0; for (const j of JOBS) { const v = have[j] - want[j]; if (v > bv) { bv = v; b = j; } } return b; };
  for (const u of V) if (!u.job || have[u.job] == null) { const j = deficit() || 'wood'; u.job = j; have[j]++; }
  for (let s = 0; s < 3; s++) {
    const from = surplus(), to = deficit();
    if (!from || !to) break;
    const u = V.find(x => x.job === from && !x.carry && !BUSY.includes(x.state) && !x.pin && !x.ride && !x.hidden);
    if (!u) break;
    releaseTarget(u);
    u.job = to; u.state = 'idle'; u.tgt = null; u.path = null;
    have[from]--; have[to]++;
  }
}
function pickSite(f, u) {
  const counts = new Map();
  for (const o of S.units) if (o.f === f.id && o.tgt && (o.state === 'toBuild' || o.state === 'build')) counts.set(o.tgt.id, (counts.get(o.tgt.id) || 0) + 1);
  let best = null, bs = Infinity;
  const m = f.m || factionMetrics(f);
  for (const b of m.sites.concat(m.repairs)) {
    if (b.dead || (b.unreach && b.unreach > S.t) || !bldReachable(b, regionAt(u.x, u.y))) continue;
    const lim = minorSite(b.type) ? 1 : 3;
    if ((counts.get(b.id) || 0) >= lim) continue;
    const s = distf(u.x, u.y, b.x, b.y) + (b.done ? 8 : 0) + (BT[b.type].wall ? 4 : 0);
    if (s < bs) { bs = s; best = b; }
  }
  return best;
}
function assignTask(u, f) {
  if (u.pin) { // warga koloni: bangun balai desa barunya dulu
    const b = S.byId.get(u.pin);
    if (b && !b.dead && !b.done) { setTask(u, 'toBuild', b); return true; }
    u.pin = null;
  }
  const j = u.job;
  if (j === 'build') {
    const t = pickSite(f, u);
    if (!t) { u.job = null; return false; }
    setTask(u, 'toBuild', t); return true;
  }
  const take = r => { setTask(u, 'toRes', r); r.claims++; u.claimed = true; return true; };
  const rid = regionAt(u.x, u.y); // hanya yang bisa dicapai jalan kaki dari daratan ini
  if (j === 'food') {
    if (seasonIdx() !== 3) {
      const farm = nearestBld(f, u.x, u.y, b => b.done && BT[b.type].farm && !b.worker, rid);
      if (farm) { farm.worker = u.id; u.farm = farm.id; setTask(u, 'toFarm', null); return true; }
    }
    const r = nearestRes('food', u.x, u.y, f.id, 28, true, -1, rid);
    if (r) return take(r);
    let deer = null, bd = 26 * 26;
    for (const d of S.units) {
      if (d.f >= 0 || d.dead || regionAt(d.x, d.y) !== rid) continue;
      const dd = dist2(d.x, d.y, u.x, u.y);
      if (dd < bd) { bd = dd; deer = d; }
    }
    if (deer) { setTask(u, 'hunt', deer); return true; }
    f.scarce.food = S.t;
    const w = nearestRes('wood', u.x, u.y, f.id, 30, true, -1, rid);
    return w ? take(w) : false;
  }
  if (j === 'wood' || j === 'stone' || j === 'gold') {
    const r = nearestRes(j, u.x, u.y, f.id, 48, true, -1, rid);
    if (!r) { f.scarce[j] = S.t; u.job = null; return false; }
    return take(r);
  }
  return false;
}
function assignHomes(f) {
  const houses = S.buildings.filter(b => b.f === f.id && b.done && (b.type === 'rumah' || b.type === 'balai'));
  const cap = new Map(houses.map(b => [b.id, b.type === 'balai' ? 8 : 4]));
  const res = S.units.filter(u => u.f === f.id && !UT[u.type].mil);
  for (const u of res) { if (u.home && cap.has(u.home) && cap.get(u.home) > 0) cap.set(u.home, cap.get(u.home) - 1); else u.home = null; }
  for (const u of res) {
    if (u.home) continue;
    let best = null, bd = Infinity;
    for (const b of houses) { if (cap.get(b.id) <= 0) continue; const d = dist2(b.x, b.y, u.x, u.y); if (d < bd) { bd = d; best = b; } }
    if (best) { u.home = best.id; cap.set(best.id, cap.get(best.id) - 1); }
  }
}

// ---------- Perencanaan bangunan ----------
function addWant(f, cost) { for (const k of ['wood', 'stone', 'gold']) { const d = (cost[k] || 0) - f.res[k]; if (d > 0) f.want[k] += d; } }
function needGudang(f, m) {
  if ((m.blds.gudang || 0) >= 2 + Math.floor(m.pop / 12) || m.sites.some(b => b.type === 'gudang')) return false;
  const groups = {};
  for (const u of m.vill) {
    const r = u.tgt;
    if (!r || r.kind !== 'res' || !['toRes', 'harvest', 'toDrop'].includes(u.state) || r.rtype === 'food') continue;
    const g = groups[r.rtype] || (groups[r.rtype] = { n: 0, sx: 0, sy: 0, d: 0 });
    const drop = nearestDrop(f, r.x, r.y);
    g.n++; g.sx += r.x; g.sy += r.y; g.d += drop ? distf(drop.x + 1, drop.y + 1, r.x, r.y) : 30;
  }
  let best = null, bv = 9; // gudang baru bila rata-rata jarak setor > 9 petak
  for (const k in groups) { const g = groups[k]; if (g.n < 2) continue; const avg = g.d / g.n; if (avg > bv) { bv = avg; best = { x: g.sx / g.n, y: g.sy / g.n }; } }
  if (best) { f.gAnchor = best; return true; }
  return false;
}
function nearestEnemyHome(f) {
  let best = null, bd = Infinity;
  for (const g of S.factions) { if (!g.alive || g.id === f.id) continue; const d = dist2(g.home.x, g.home.y, f.home.x, f.home.y) * (f.war[g.id] ? 0.3 : 1); if (d < bd) { bd = d; best = g; } }
  return best;
}
function findSpot(f, type) {
  const D = BT[type], hx = f.home.x, hy = f.home.y;
  let ax = hx, ay = hy, r0 = 3, r1 = 12, allowNeutral = false;
  let score = (x, y) => -distf(x + D.w / 2, y + D.h / 2, hx, hy);
  const enemy = nearestEnemyHome(f);
  const dir = enemy ? (() => { const dx = enemy.home.x - hx, dy = enemy.home.y - hy, d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; })() : [rnd(-1, 1), rnd(-1, 1)];
  switch (type) {
    case 'rumah': r0 = 3; r1 = 11 + Math.sqrt(f.m.pop); score = (x, y) => -distf(x, y, hx, hy) + rnd(0, 2); break;
    case 'ladang': r0 = 4; r1 = 14 + Math.sqrt(f.m.pop); score = (x, y) => { const d = nearestDrop(f, x, y); return -(d ? distf(d.x, d.y, x, y) : 20) - distf(x, y, hx, hy) * 0.3 + rnd(0, 2); }; break;
    case 'gudang': ax = f.gAnchor.x; ay = f.gAnchor.y; r0 = 1; r1 = 6; allowNeutral = true; score = (x, y) => -distf(x + 1, y + 1, ax, ay); break;
    case 'barak': r0 = 5; r1 = 13; score = (x, y) => -Math.abs(distf(x, y, hx, hy) - 7) + rnd(0, 2); break;
    case 'menara': {
      const towers = S.buildings.filter(b => b.f === f.id && b.type === 'menara');
      const R = 9 + Math.random() * 4;
      const ang = Math.atan2(dir[1], dir[0]) + rnd(-1.4, 1.4);
      ax = hx + Math.cos(ang) * R; ay = hy + Math.sin(ang) * R; r0 = 0; r1 = 5; allowNeutral = true;
      score = (x, y) => { let s = -distf(x, y, ax, ay); for (const t of towers) if (distf(t.x, t.y, x, y) < 6) s -= 10; return s; };
      break;
    }
    case 'benteng': ax = hx + dir[0] * 7; ay = hy + dir[1] * 7; r0 = 0; r1 = 7; score = (x, y) => -distf(x, y, ax, ay); break;
    case 'monumen': r0 = 4; r1 = 13; break;
    case 'dermaga': r0 = 2; r1 = 16 + Math.sqrt(f.m.pop); allowNeutral = true; score = (x, y) => -distf(x, y, hx, hy) + rnd(0, 2); break;
    case 'balai': {
      const us = S.units.filter(u => u.f === f.id);
      if (us.length) { ax = us.reduce((s, u) => s + u.x, 0) / us.length; ay = us.reduce((s, u) => s + u.y, 0) / us.length; }
      r0 = 0; r1 = 12; allowNeutral = true; score = (x, y) => -distf(x, y, ax, ay);
      break;
    }
  }
  const ring = f.wallPlan ? f.wallPlan.set : null;
  let best = null, bs = -Infinity;
  for (let k = 0; k < 360 && !(k >= 150 && best) && !(k >= 250 && best); k++) {
    const pass = k < 150 ? 0 : k < 250 ? 1 : 2, sc = [1, 1.6, 2.3][pass];
    if (pass > 0 && type !== 'menara' && type !== 'benteng') allowNeutral = true;
    const a = rnd(0, Math.PI * 2), r = rnd(r0, r1 * sc);
    const x = Math.floor(ax + Math.cos(a) * r - D.w / 2), y = Math.floor(ay + Math.sin(a) * r - D.h / 2);
    if (!canPlace(type, x, y, f.id, 1)) continue;
    if (D.dock && !dockOk(x, y, D)) continue;
    const ci = tI(clamp(x + (D.w >> 1), 0, S.w - 1), clamp(y + (D.h >> 1), 0, S.h - 1)), own = S.territory[ci];
    if (own !== f.id && !(allowNeutral && own === -1)) continue;
    if (ring) { let bad = false; for (let yy = y - 1; yy <= y + D.h && !bad; yy++) for (let xx = x - 1; xx <= x + D.w; xx++) if (ring.has(yy * S.w + xx)) { bad = true; break; } if (bad) continue; }
    const s = score(x, y);
    if (s > bs) { bs = s; best = [x, y]; }
  }
  return best;
}
// dermaga: minimal 2 petak air di tepinya yang termasuk laut/danau cukup luas
function dockOk(x, y, D) {
  let n = 0;
  for (let yy = y - 1; yy <= y + D.h; yy++) for (let xx = x - 1; xx <= x + D.w; xx++) {
    if (!inB(xx, yy) || (xx >= x && xx < x + D.w && yy >= y && yy < y + D.h)) continue;
    const i = tI(xx, yy);
    if (waterCost(i) && (S.wregionSize[S.wregion[i]] || 0) >= 60) n++;
  }
  return n >= 2;
}
function siteReachable(f, type, s) {
  const D = BT[type], hb = nearestBld(f, f.home.x, f.home.y, b => b.done && BT[b.type].drop);
  if (!hb) return true;
  const d = doorTile(hb, f.id);
  const p = findPath(Math.floor(d[0]), Math.floor(d[1]), goalAdj(s[0], s[1], D.w, D.h, false), s[0], s[1], f.id, false, 4000);
  return !!p;
}
function planBuildings(f, m) {
  f.want = { wood: 0, stone: 0, gold: 0 };
  const has = t => m.blds[t] || 0, pop = m.pop;
  let nonWall = m.sites.filter(b => !minorSite(b.type)).length;
  const maxSites = 1 + Math.floor(m.vill.length / 7);
  const plans = [];
  if (!has('balai')) plans.push('balai');
  const free = f.popCap - pop;
  if (free < 3 + Math.floor(pop * 0.08) && f.popCap < 160) plans.push('rumah');
  const farmsWant = Math.floor(pop / 4.5) + ((f.foodDays || 9) < 2 ? 1 : 0);
  if (has('ladang') < farmsWant && seasonIdx() !== 3) plans.push('ladang');
  if (needGudang(f, m)) plans.push('gudang');
  if (m.pop >= 10 && (m.blds.dermaga || 0) < (m.pop >= 45 ? 2 : 1) && !m.sites.some(b => b.type === 'dermaga') && S.t > (f.noDockT || 0)) plans.push('dermaga');
  if (!has('barak') && pop >= 9) plans.push('barak');
  if (has('barak') < 1 + Math.floor(pop / 40) && pop >= 35) plans.push('barak');
  const towersWant = pop >= 12 ? 1 + Math.floor(pop / 14) + Math.round(f.pers.def * 2) + (f.threat > 0 || anyWar(f) ? 2 : 0) : 0;
  if (has('menara') < towersWant) plans.push('menara');
  if (f.age >= 1 && !has('benteng') && pop >= 24 && (anyWar(f) || f.pers.def > 0.65)) plans.push('benteng');
  if (f.age >= 2 && !has('monumen') && pop >= 30 && (f.pers.ind > 0.55 || !anyWar(f))) plans.push('monumen');
  if (free < 8 && pop > 20 && f.res.wood > 300) plans.push('rumah');
  let blocked = false, placed = 0;
  for (const type of plans) {
    if (nonWall >= maxSites && type !== 'balai') break;
    if (placed >= 2) break;
    const D = BT[type];
    if (D.age && f.age < D.age) continue;
    if (blocked && type !== 'rumah' && type !== 'ladang') continue;
    if (!canAfford(f, D.cost, type === 'balai' ? 0 : 40)) { addWant(f, D.cost); blocked = true; continue; }
    let spot = null;
    for (let tries = 0; tries < 3 && !spot; tries++) { const s = findSpot(f, type); if (!s) break; if (siteReachable(f, type, s)) spot = s; }
    if (!spot) { if (type === 'dermaga') f.noDockT = S.t + 90; continue; } // tidak ada pantai yang cocok: coba lagi nanti
    pay(f, D.cost);
    placeBuilding(f, type, spot[0], spot[1]);
    nonWall++; placed++;
  }
}
function makeWallPlan(f) {
  const hx = f.home.x, hy = f.home.y;
  const core = S.buildings.filter(b => b.f === f.id && !BT[b.type].wall && b.type !== 'menara' && distf(b.x, b.y, hx, hy) < 15);
  if (!core.length) return null;
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const b of core) { minx = Math.min(minx, b.x); miny = Math.min(miny, b.y); maxx = Math.max(maxx, b.x + b.w - 1); maxy = Math.max(maxy, b.y + b.h - 1); }
  minx = clamp(minx - 2, 1, S.w - 2); miny = clamp(miny - 2, 1, S.h - 2); maxx = clamp(maxx + 2, 1, S.w - 2); maxy = clamp(maxy + 2, 1, S.h - 2);
  const tiles = [], mx = (minx + maxx) >> 1, my = (miny + maxy) >> 1;
  const isGate = (x, y) => (y === miny || y === maxy) ? Math.abs(x - mx) % 12 === 0 : Math.abs(y - my) % 12 === 0;
  for (let x = minx; x <= maxx; x++) { tiles.push({ x, y: miny, gate: isGate(x, miny) }); tiles.push({ x, y: maxy, gate: isGate(x, maxy) }); }
  for (let y = miny + 1; y < maxy; y++) { tiles.push({ x: minx, y, gate: isGate(minx, y) }); tiles.push({ x: maxx, y, gate: isGate(maxx, y) }); }
  tiles.sort((a, b) => distf(a.x, a.y, hx, hy) - distf(b.x, b.y, hx, hy));
  return { tiles, set: new Set(tiles.map(t => t.y * S.w + t.x)), made: S.t, done: false };
}
function planWalls(f, m) {
  if (f.wallPlan && S.t - f.wallPlan.made > DAY * 10) f.wallPlan = null; // perluas tembok mengikuti desa
  if (!f.wallPlan) {
    if ((f.age >= 1 || f.pers.def > 0.75) && m.pop >= 18 && (f.threat > 0 || anyWar(f) || f.pers.def > 0.6)) {
      f.wallPlan = makeWallPlan(f);
      if (f.wallPlan) chron(`🧱 ${f.name} mulai membangun tembok mengelilingi desanya.`, f.home.x, f.home.y, f.id);
    }
    return;
  }
  const active = m.sites.filter(b => BT[b.type].wall).length;
  if (active >= 4) return;
  let placed = 0, remaining = 0;
  for (const w of f.wallPlan.tiles) {
    const i = tI(w.x, w.y);
    if (S.block[i] >= 0 || !TER_COST[S.terrain[i]]) continue;
    if (S.territory[i] >= 0 && S.territory[i] !== f.id) continue;
    remaining++;
    if (placed >= 2 || unitOnTile(w.x, w.y)) continue;
    const type = w.gate ? 'gerbang' : 'tembok', cost = wallCost(f, type);
    if (!canAfford(f, cost, 30)) { addWant(f, cost); break; }
    pay(f, cost);
    placeBuilding(f, type, w.x, w.y);
    placed++;
  }
  if (!remaining) f.wallPlan.done = true;
}

// ---------- Jembatan ----------
const BRIDGE_MAX = 5; // panjang maksimum (petak air dangkal)
function planBridges(f, m) {
  const P = f.bridgePlan;
  if (P) { // bangun petak demi petak dari tepi sendiri, supaya tukang selalu bisa mencapai petak berikutnya
    const cur = P.site != null ? S.byId.get(P.site) : null;
    if (P.site != null && (!cur || cur.dead)) { // dibatalkan (tak terjangkau) atau dihancurkan: ingat titiknya
      f.badBridge = f.badBridge || {}; if (P.key) f.badBridge[P.key] = S.t + DAY * 4;
      f.bridgePlan = null; return;
    }
    if (cur && !cur.done) return;
    if (P.i >= P.tiles.length) {
      f.bridgePlan = null; f.stats.bridges = (f.stats.bridges || 0) + 1;
      const t = P.tiles[P.tiles.length >> 1];
      chron(`🌉 ${f.name} menyelesaikan jembatan menyeberangi sungai.`, t % S.w, (t / S.w) | 0, f.id);
      return;
    }
    const ti = P.tiles[P.i], x = ti % S.w, y = (ti / S.w) | 0;
    if (S.terrain[ti] !== T_SHAL || S.block[ti] >= 0 || (S.territory[ti] >= 0 && S.territory[ti] !== f.id && !hostile(f.id, S.territory[ti]))) { f.bridgePlan = null; return; }
    if (unitOnTile(x, y)) return;
    const cost = BT.jembatan.cost;
    if (!canAfford(f, cost, 30)) { addWant(f, cost); return; }
    pay(f, cost);
    P.site = placeBuilding(f, 'jembatan', x, y).id; P.i++;
    return;
  }
  if (m.pop < 10 || (m.blds.rumah || 0) < 2 || f.res.wood < 120 || S.t < (f.bridgeT || 0) || !S.region) return; // desa dasar dulu, baru menyeberang
  f.bridgeT = S.t + 20;
  const tiles = findBridgeSpot(f);
  if (!tiles) return;
  f.bridgePlan = { tiles, i: 0, site: null, key: (tiles[0] % S.w) + ',' + ((tiles[0] / S.w) | 0) };
  const t = tiles[tiles.length >> 1];
  chron(`🌉 ${f.name} mulai membangun jembatan.`, t % S.w, (t / S.w) | 0, f.id);
}
// titik awal jembatan: dekat bangunan sendiri (≤22 petak) di daratan yang sama — tukang bisa mencapainya
function bridgeStartOk(f, x, y) {
  const r = regionAt(x, y);
  return S.buildings.some(b => b.f === f.id && b.done && !BT[b.type].bridge && !BT[b.type].wall && regionAt(b.x, b.y) === r && Math.abs(b.x - x) <= 22 && Math.abs(b.y - y) <= 22 && distf(b.x, b.y, x, y) <= 22);
}
// ruas air dangkal terpendek & paling berharga dari daratan rumah ke daratan lain
function findBridgeSpot(f) {
  const W = S.w, H = S.h, reg = S.region, home = regionAt(f.home.x, f.home.y);
  if (home < 0) return null;
  let best = null, bs = Infinity;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (S.territory[i] !== f.id || reg[i] !== home || !TER_COST[S.terrain[i]] || S.block[i] >= 0 || !bridgeStartOk(f, x, y)) continue;
    for (let d = 0; d < 4; d++) {
      const dx = DX8[d], dy = DY8[d];
      if (S.terrain[i + dy * W + dx] !== T_SHAL) continue;
      const tiles = []; let end = -1;
      for (let k = 1; k <= BRIDGE_MAX + 1; k++) {
        const xx = x + dx * k, yy = y + dy * k;
        if (!inB(xx, yy)) break;
        const j = yy * W + xx;
        if (S.terrain[j] === T_SHAL && S.block[j] < 0) { tiles.push(j); continue; }
        if (TER_COST[S.terrain[j]] && reg[j] >= 0) end = j;
        break;
      }
      if (end < 0 || !tiles.length || tiles.length > BRIDGE_MAX || reg[end] === home || S.regionSize[reg[end]] < 40) continue;
      if (f.badBridge && f.badBridge[(tiles[0] % W) + ',' + ((tiles[0] / W) | 0)] > S.t) continue; // baru saja gagal di sini
      const ex = end % W, ey = (end / W) | 0, own = S.territory[end];
      if (own >= 0 && own !== f.id && !hostile(f.id, own) && f.relations[own] > 20) continue; // jangan menjembatani ke tetangga yang bersahabat tanpa alasan
      let val = 0;
      for (const r of S.resources) if (Math.abs(r.x - ex) <= 7 && Math.abs(r.y - ey) <= 7) val++;
      const s = tiles.length * 4 + distf(x, y, f.home.x, f.home.y) * 0.3 - Math.min(val, 20) * 0.6;
      if (s < bs) { bs = s; best = tiles; }
    }
  }
  return best;
}

// ---------- Armada ----------
function planFleet(f, m) {
  if (!m.docks.length) return;
  const fishers = m.boats.filter(u => UT[u.type].fishing).length;
  const queued = m.docks.reduce((s, b) => s + b.queue.filter(q => q.type === 'perahu').length, 0);
  if (fishers + queued >= Math.min(6, 1 + Math.floor(m.pop / 10))) { const d = m.docks.find(b => b.queue.length < 2); if (d) planWarships(f, m, d); return; }
  const dock = m.docks.find(b => b.queue.length < 2);
  if (!dock) return;
  planWarships(f, m, dock);
  const cost = UT.perahu.cost;
  if (canAfford(f, cost, 30)) { pay(f, cost); dock.queue.push({ type: 'perahu', t: UT.perahu.time }); }
  else addWant(f, cost);
}

// kapal perang: saat berperang (atau suku defensif berzaman batu) — dari dermaga yang antreannya longgar
function planWarships(f, m, dock) {
  if (f.age < 1) return;
  const war = anyWar(f);
  const want = war ? Math.min(4, 1 + Math.floor(m.pop / 25)) : f.pers.def > 0.7 ? 1 : 0;
  const have = m.boats.filter(u => u.type === 'kapalperang').length + m.docks.reduce((s, b) => s + b.queue.filter(q => q.type === 'kapalperang').length, 0);
  if (have >= want || dock.queue.length >= 2) return;
  const cost = UT.kapalperang.cost;
  if (canAfford(f, cost, 50)) { pay(f, cost); dock.queue.push({ type: 'kapalperang', t: UT.kapalperang.time }); }
  else addWant(f, cost);
}
// rencana penyerbuan laut ke daratan tR: dermaga + kapal angkut kosong + titik pendaratan terdekat ke sasaran
function navalPlan(f, m, tR, tb) {
  let best = null;
  for (const dock of m.docks) {
    const dw = dockWater(dock);
    if (!dw) continue;
    const wr = S.wregion[tI(Math.floor(dw[0]), Math.floor(dw[1]))];
    let land = null, water = null, bd = Infinity;
    for (let i = 0; i < S.w * S.h; i++) {
      if (S.region[i] !== tR || !TER_COST[S.terrain[i]] || S.block[i] >= 0) continue;
      const x = i % S.w, y = (i / S.w) | 0, dd = dist2(x, y, tb.x, tb.y);
      if (dd >= bd) continue;
      for (let d = 0; d < 4; d++) {
        const xx = x + DX8[d], yy = y + DY8[d];
        if (!inB(xx, yy)) continue;
        const j = tI(xx, yy);
        if (S.wregion[j] === wr && waterCost(j)) { bd = dd; land = [x, y]; water = [xx, yy]; break; }
      }
    }
    if (!land) continue;
    const ship = m.boats.find(u => UT[u.type].transport && !u.mission && !u.cargo.length && boatWr(u) === wr);
    if (ship) return { dock, ship, land, water };
    if (!best) best = { dock, ship: null, land, water };
  }
  return best;
}
function invasionLanded(f, ship, M, ids) {
  const c = f.campaign;
  if (!c || c.ship !== ship.id) return;
  c.state = 'march'; c.t = 0; c.landed = true;
  const us = ids.map(id => S.byId.get(id)).filter(u => u && !u.dead);
  for (const u of us) { u.squad = true; u.state = 'march'; u.path = null; }
  c.start = unitsStrength(us);
  chron(`⚓ ${f.name} mendaratkan pasukan di pantai ${S.factions[c.g].name}!`, M.land[0], M.land[1], f.id);
}

// ---------- Koloni lewat laut ----------
function planColony(f, m) {
  if (f.colonyMission) {
    const sh = S.byId.get(f.colonyMission.ship);
    if (sh && !sh.dead && sh.mission && sh.mission.kind === 'colony') return;
    f.colonyMission = null;
  }
  if (!m.docks.length || m.pop < 18 || S.t < (f.colonyT || 0)) return;
  const homeR = regionAt(f.home.x, f.home.y);
  const colonies = S.buildings.filter(b => b.f === f.id && b.type === 'balai' && regionAt(b.x, b.y) !== homeR).length;
  if (colonies >= Math.min(3, 1 + Math.floor(m.pop / 30))) return;
  f.colonyT = S.t + 30;
  const target = findColonyTarget(f, m);
  if (!target) { f.colonyT = S.t + 120; return; }
  const ship = m.boats.find(u => UT[u.type].transport && !u.mission && !u.cargo.length && boatWr(u) === target.wr);
  if (!ship) { // butuh kapal angkut dulu
    if (!m.boats.some(u => UT[u.type].transport) && !target.dock.queue.some(q => q.type === 'kapal')) {
      const cost = UT.kapal.cost;
      if (canAfford(f, cost, 40)) { pay(f, cost); target.dock.queue.push({ type: 'kapal', t: UT.kapal.time }); } else addWant(f, cost);
    }
    f.colonyT = S.t + 10;
    return;
  }
  const cost = BT.balai.cost;
  if (!canAfford(f, cost, 60)) { addWant(f, cost); return; }
  const vill = m.vill.filter(u => u.type === 'warga' && !u.carry && !u.ride && !u.hidden && !u.pin && !BUSY.includes(u.state) && regionAt(u.x, u.y) === homeR)
    .sort((a, b) => dist2(a.x, a.y, target.dock.x, target.dock.y) - dist2(b.x, b.y, target.dock.x, target.dock.y)).slice(0, 5);
  if (vill.length < 4) return;
  const guard = m.sold.length > 3 ? m.sold.find(u => u.type !== 'kepala' && !u.squad && !u.ride && !u.hidden && regionAt(u.x, u.y) === homeR) : null;
  const crew = guard ? vill.concat([guard]) : vill;
  pay(f, cost);
  ship.mission = { kind: 'colony', state: 'load', dock: target.dock.id, units: crew.map(u => u.id), water: target.water, land: target.land, region: target.region, paid: Object.assign({}, cost), t: 0, ready: false };
  for (const u of crew) { releaseTarget(u); u.ride = ship.id; u.state = 'toShip'; u.path = null; u.tgt = null; }
  f.colonyMission = { ship: ship.id };
  chron(`⛵ ${f.name} mengirim ekspedisi ${crew.length} orang ke pulau seberang.`, target.land[0], target.land[1], f.id);
}
// daratan lain (≥150 petak, hampir kosong) yang pantainya bisa dicapai dari dermaga sendiri
function findColonyTarget(f, m) {
  const W = S.w, N = W * S.h, home = regionAt(f.home.x, f.home.y), R = S.regionSize.length;
  let best = null, bs = Infinity;
  for (const dock of m.docks) {
    const dw = dockWater(dock);
    if (!dw) continue;
    const wr = S.wregion[tI(Math.floor(dw[0]), Math.floor(dw[1]))];
    const others = new Int32Array(R), mine = new Int32Array(R), landing = new Array(R).fill(null);
    for (let i = 0; i < N; i++) {
      const r = S.region[i];
      if (r < 0) continue;
      const o = S.territory[i];
      if (o >= 0) { if (o === f.id) mine[r]++; else others[r]++; }
      if (!TER_COST[S.terrain[i]] || S.block[i] >= 0) continue;
      const x = i % W, y = (i / W) | 0;
      for (let d = 0; d < 4; d++) {
        const xx = x + DX8[d], yy = y + DY8[d];
        if (!inB(xx, yy)) continue;
        const j = tI(xx, yy);
        if (S.wregion[j] !== wr || !waterCost(j)) continue;
        const dd = dist2(x, y, dock.x, dock.y);
        if (!landing[r] || dd < landing[r].d) landing[r] = { d: dd, land: [x, y], water: [xx, yy] };
        break;
      }
    }
    const settled = new Set(S.buildings.filter(b => b.f === f.id && b.type === 'balai').map(b => regionAt(b.x + 1, b.y + 1)));
    const cands = [];
    for (let r = 0; r < R; r++) {
      if (r === home || !landing[r] || S.regionSize[r] < 150 || others[r] > S.regionSize[r] * 0.15 || mine[r] > S.regionSize[r] * 0.3) continue;
      if (settled.has(r) || (f.badIsle && f.badIsle[r] > S.t)) continue; // sudah ada desa sendiri / baru saja gagal
      cands.push({ s: Math.sqrt(landing[r].d) - Math.sqrt(S.regionSize[r]) * 0.8, r });
    }
    cands.sort((a, b) => a.s - b.s);
    for (const { s, r } of cands.slice(0, 4)) { // pastikan pendaratan punya tempat untuk desa
      if (s >= bs) break;
      if (!findColonySpot(f, landing[r].land, r)) { f.badIsle = f.badIsle || {}; f.badIsle[r] = S.t + DAY * 6; continue; }
      bs = s; best = { region: r, land: landing[r].land, water: landing[r].water, dock, wr }; break;
    }
  }
  return best;
}
// dipanggil kapal saat menurunkan penumpang (lihat updateTransport)
function onShipLanded(f, ship, M, ids) {
  if (M.kind === 'colony') colonyLanded(f, M, ids);
  else if (M.kind === 'invade' && typeof invasionLanded === 'function') invasionLanded(f, ship, M, ids);
}
function onShipAborted(f, ship, M) {
  if (M.kind === 'colony') { f.colonyMission = null; f.colonyT = S.t + 90; }
}
function colonyLanded(f, M, ids) {
  f.colonyMission = null;
  const [lx, ly] = M.land, spot = findColonySpot(f, M.land, M.region);
  if (!spot) {
    f.badIsle = f.badIsle || {}; f.badIsle[M.region] = S.t + DAY * 6; // jangan dituju lagi untuk sementara
    chron(`🏝️ Ekspedisi ${f.name} mendarat, tetapi tidak menemukan tanah untuk desa.`, lx, ly, f.id);
    return;
  }
  for (const r of spot.clear) if (!r.dead) removeRes(r); // buka hutan untuk lahan desa
  const site = placeBuilding(f, 'balai', spot.x, spot.y);
  for (const id of ids) { const u = S.byId.get(id); if (u && !UT[u.type].mil) { u.pin = site.id; u.job = 'build'; } }
  f.stats.colonies = (f.stats.colonies || 0) + 1;
  chron(`🏝️ ${f.name} tiba di pulau seberang${spot.clear.length ? ', membuka hutan,' : ''} dan mulai mendirikan desa baru.`, spot.x + 1, spot.y + 1, f.id);
}
// tempat balai di dekat pendaratan; pohon & semak boleh ditebang. Hasil: { x, y, clear: [sumber daya yang ditebang] }
function findColonySpot(f, land, region) {
  const [lx, ly] = land, halls = S.buildings.filter(b => b.f === f.id && b.type === 'balai');
  const cands = [];
  for (let r = 2; r <= 20; r++) for (let k = 0; k < 36; k++) { // sampai 20 petak: pendaratan bisa di ujung tanjung
    const a = rnd(0, Math.PI * 2), x = Math.floor(lx + Math.cos(a) * r) - 1, y = Math.floor(ly + Math.sin(a) * r) - 1;
    if (regionAt(x + 1, y + 1) !== region || halls.some(b => distf(b.x, b.y, x, y) < 16)) continue;
    const clear = clearableSpot('balai', x, y, f.id);
    if (clear) cands.push({ x, y, clear, s: -clear.length - r * 0.4 });
  }
  // hutan rapat bisa mengurung lahan: pastikan warga yang mendarat bisa berjalan sampai dekat lahan
  cands.sort((a, b) => b.s - a.s);
  const st = findFreeNear(lx + 0.5, ly + 0.5, f.id), sx = Math.floor(st[0]), sy = Math.floor(st[1]);
  for (const cd of cands.slice(0, 8)) if (findPath(sx, sy, goalNear(cd.x + 1, cd.y + 1, 3), cd.x + 1, cd.y + 1, f.id, false, 6000)) return cd;
  return null;
}
// seperti canPlace, tetapi pohon/semak di lahan (dan tepinya) dianggap bisa ditebang; null bila tidak bisa
function clearableSpot(type, x, y, fid) {
  const D = BT[type], clear = [];
  for (let yy = y - 1; yy < y + D.h + 1; yy++) for (let xx = x - 1; xx < x + D.w + 1; xx++) {
    if (!inB(xx, yy)) return null;
    const i = tI(xx, yy), inner = xx >= x && xx < x + D.w && yy >= y && yy < y + D.h, b = S.block[i];
    if (!TER_COST[S.terrain[i]]) return null;
    if (inner) { const o = S.territory[i]; if (o >= 0 && o !== fid) return null; }
    if (b >= 0) { const e = S.byId.get(b); if (!e || e.kind !== 'res' || (e.res !== 'pohon' && e.res !== 'semak')) return null; clear.push(e); }
  }
  return clear;
}

// ---------- Militer ----------
function planMilitary(f, m) {
  if (!m.barracks.length || m.pop >= Math.max(f.popCap, 0) + 12) return;
  const war = anyWar(f);
  const rich = Math.floor(Math.min(f.res.food / 4, f.res.gold) / 120);
  let desired = Math.round(m.pop * (0.1 + 0.22 * f.pers.agg + (war ? 0.15 : 0))) + (f.threat > 0 ? 3 : 0) + Math.min(rich, 25);
  desired = Math.max(desired, f.armyGoal || 0); // kampanye butuh pasukan lebih besar
  desired = Math.min(desired, Math.max(0, m.pop - 8));
  const queued = m.barracks.reduce((s, b) => s + b.queue.length, 0);
  if (m.sold.length + queued >= desired) return;
  const bar = m.barracks.filter(b => b.queue.length < 2).sort((a, b) => a.queue.length - b.queue.length)[0];
  if (!bar) return;
  const rams = m.sold.filter(u => UT[u.type].siege).length + m.barracks.reduce((s, b) => s + b.queue.filter(q => q.type === 'pendobrak').length, 0);
  const fortified = war && S.buildings.some(b => f.war[b.f] && b.done && (BT[b.type].wall || b.type === 'menara' || b.type === 'benteng'));
  const type = f.age >= 1 && fortified && rams < 2 + Math.floor(m.sold.length / 12) && chance(0.35) ? 'pendobrak' : f.age >= 1 && chance(0.3) ? 'ksatria' : chance(0.42) ? 'pemanah' : 'prajurit';
  const cost = UT[type].cost;
  if (canAfford(f, cost, 40 + m.pop * 3)) { pay(f, cost); bar.queue.push({ type, t: UT[type].time }); }
  else addWant(f, cost);
}
function ageUp(f, m) {
  if (f.research || f.age >= 2) return;
  const A = AGES[f.age + 1];
  if (m.pop < A.minPop * 0.8) return;
  if (m.pop >= A.minPop && canAfford(f, A.cost, 60) && m.blds.balai) {
    pay(f, A.cost);
    f.research = { t: A.time, total: A.time };
    chron(`📜 ${f.name} mulai menuju ${A.name}...`, f.home.x, f.home.y, f.id);
  } else addWant(f, A.cost);
}
function unitsStrength(units) { let s = 0; for (const u of units) if (u && !u.dead) s += (UT[u.type].val || 0) * u.hp / u.maxhp; return s; }
function milStrength(f) {
  let s = 0;
  for (const u of S.units) if (!u.dead && u.f === f.id && UT[u.type].mil) s += UT[u.type].val * u.hp / u.maxhp;
  for (const b of S.buildings) if (b.f === f.id && b.done) s += b.type === 'menara' ? 0.8 : b.type === 'benteng' ? 3 : 0;
  return s;
}

// ---------- Kampanye perang ----------
function updateCampaign(f, m) {
  const enemies = S.factions.filter(g => g.alive && f.war[g.id]);
  if (!f.campaign) {
    if (!enemies.length || S.t < f.campaignCD) return;
    const homeR = regionAt(f.home.x, f.home.y);
    const avail = m.sold.filter(u => (u.type !== 'kepala' || f.pers.agg > 0.7) && u.hp > u.maxhp * 0.6 && u.state !== 'retreat' && !u.ride && !u.hidden && regionAt(u.x, u.y) === homeR);
    const keep = Math.min(2, Math.floor(avail.length * 0.25));
    avail.sort((a, b) => dist2(a.x, a.y, f.home.x, f.home.y) - dist2(b.x, b.y, f.home.x, f.home.y));
    const army = avail.slice(keep);
    const minArmy = Math.max(5, Math.round(4 + f.pers.agg * 4));
    if (army.length < minArmy) return;
    let g = null, bs = Infinity;
    for (const e of enemies) { const s = distf(e.home.x, e.home.y, f.home.x, f.home.y) * (0.5 + milStrength(e) / Math.max(1, unitsStrength(army))); if (s < bs) { bs = s; g = e; } }
    let tb = null, bd = Infinity;
    for (const b of S.buildings) if (b.f === g.id && !BT[b.type].bridge) { const d = distf(b.x, b.y, f.home.x, f.home.y) - (b.type === 'balai' ? 25 : 0) + (BT[b.type].wall ? 6 : 0); if (d < bd) { bd = d; tb = b; } }
    if (!tb) return;
    // menyerang hanya bila cukup kuat melawan pertahanan sasaran (prajurit + menara/benteng; tembok tanpa pendobrak lebih berat)
    const def = defenseStrength(g, tb), rams = army.some(u => UT[u.type].siege);
    const need = def.s * 1.3 * (def.walls > 6 && !rams ? 1.4 : 1);
    f.armyGoal = Math.ceil(need) + 2;
    if (unitsStrength(army) < need && army.length < 40) { f.campaignCD = S.t + 20; return; }
    const tR = regionAt(tb.x, tb.y);
    if (tR !== homeR && tR >= 0) { // sasaran di seberang laut
      const plan = navalPlan(f, m, tR, tb);
      if (!plan) { f.campaignCD = S.t + 60; return; }
      if (!plan.ship) {
        if (!m.boats.some(u => UT[u.type].transport && !u.mission) && !plan.dock.queue.some(q => q.type === 'kapal')) {
          const cost = UT.kapal.cost;
          if (canAfford(f, cost, 40)) { pay(f, cost); plan.dock.queue.push({ type: 'kapal', t: UT.kapal.time }); } else addWant(f, cost);
        }
        f.campaignCD = S.t + 15; return;
      }
      const fleet = army.slice(0, UT.kapal.cap);
      plan.ship.mission = { kind: 'invade', state: 'load', dock: plan.dock.id, units: fleet.map(u => u.id), water: plan.water, land: plan.land, region: tR, t: 0, ready: false };
      f.campaign = { g: g.id, units: fleet.map(u => u.id), state: 'embark', naval: true, ship: plan.ship.id, rally: { x: plan.dock.x, y: plan.dock.y }, target: tb.id, t: 0, start: unitsStrength(fleet), center: null, land: plan.land, water: plan.water, region: tR };
      for (const u of fleet) { releaseTarget(u); u.squad = true; u.ride = plan.ship.id; u.state = 'toShip'; u.path = null; u.tgt = null; }
      chron(`⚓ ${f.name} memberangkatkan ${fleet.length} pasukan lewat laut untuk menyerbu ${g.name}!`, plan.dock.x, plan.dock.y, f.id);
      return;
    }
    const rx = lerp(f.home.x, tb.x, 0.35), ry = lerp(f.home.y, tb.y, 0.35);
    const rp = findFreeNear(rx, ry, f.id);
    f.campaign = { g: g.id, units: army.map(u => u.id), state: 'rally', rally: { x: rp[0], y: rp[1] }, target: tb.id, t: 0, start: unitsStrength(army), center: null };
    for (const u of army) { releaseTarget(u); u.squad = true; u.state = 'rally'; u.path = null; u.tgt = null; }
    chron(`⚔️ ${f.name} mengerahkan ${army.length} pasukan untuk menyerang ${g.name}!`, rx, ry, f.id);
    return;
  }
  const c = f.campaign;
  c.t += 1;
  const units = c.units.map(id => S.byId.get(id)).filter(u => u && !u.dead && u.squad);
  c.units = units.map(u => u.id);
  const g = S.factions[c.g];
  if (units.length) c.center = { x: units.reduce((s, u) => s + u.x, 0) / units.length, y: units.reduce((s, u) => s + u.y, 0) / units.length };
  const str = unitsStrength(units);
  if (!units.length) { endCampaign(f, `💀 Seluruh pasukan ${f.name} yang menyerang ${g.name} gugur.`); return; }
  if (c.state === 'embark') { // pasukan sedang naik / di kapal
    const sh = S.byId.get(c.ship);
    if (!sh || sh.dead || !sh.mission || sh.mission.kind !== 'invade' || !f.war[c.g] || !g.alive || c.t > DAY * 3) {
      if (sh && !sh.dead && sh.mission && sh.mission.kind === 'invade') abortMission(sh, f);
      endCampaign(f, `🏳️ Penyerbuan laut ${f.name} ke ${g.name} batal.`);
    }
    return;
  }
  if (!f.war[c.g] || !g.alive) { c.state = 'retreat'; }
  if (!c.naval && (c.state === 'rally' || c.state === 'march') && c.t % 3 === 0) reinforce(f, m, c);
  if (c.state === 'rally') {
    const arrived = units.filter(u => dist2(u.x, u.y, c.rally.x, c.rally.y) < 36).length;
    if (arrived >= units.length * 0.7 || c.t > 50) { c.state = 'march'; c.start = str; for (const u of units) { u.state = 'march'; u.path = null; } }
  } else if (c.state === 'march') {
    let tb = S.byId.get(c.target);
    if (!tb || tb.dead || tb.f !== c.g) {
      tb = null; let bd = 40 * 40;
      for (const b of S.buildings) if (b.f === c.g) { const d = dist2(b.x, b.y, c.center.x, c.center.y) + (BT[b.type].wall ? 60 : 0); if (d < bd) { bd = d; tb = b; } }
      if (!tb) { for (const b of S.buildings) if (b.f === c.g) { tb = b; break; } }
      if (!tb) { c.state = 'retreat'; chron(`🏳️ Pasukan ${f.name} tidak menemukan sasaran lagi dan pulang.`, c.center.x, c.center.y, f.id); }
      else { c.target = tb.id; for (const u of units) if (u.state === 'march') u.path = null; }
    }
    const local = localEnemyStrength(f, c.center, 12);
    if ((str < local * 0.6 && str < c.start * 0.6) || str < c.start * 0.2 || c.t > DAY * 4) { // mundur hanya bila benar-benar kalah kuat
      c.state = 'retreat';
      chron(`🏳️ Serangan ${f.name} ke ${g.name} gagal — pasukan mundur.`, c.center.x, c.center.y, f.id);
    }
  }
  if (c.state === 'retreat') {
    if (c.naval && c.landed && !c.evac) { // jemput pasukan yang masih di pulau musuh
      const sh = S.byId.get(c.ship), dock = nearestDock(f, f.home.x, f.home.y, sh ? boatWr(sh) : -1);
      const stranded = units.filter(u => !u.hidden && regionAt(u.x, u.y) === c.region);
      if (sh && !sh.dead && dock && stranded.length && (!sh.mission || sh.mission.kind === 'return')) {
        const dw = dockWater(dock, boatWr(sh)), door = doorTile(dock, f.id);
        sh.mission = { kind: 'evac', state: 'load', pickup: c.water, units: stranded.map(u => u.id).slice(0, UT.kapal.cap), water: [Math.floor(dw[0]), Math.floor(dw[1])], land: [Math.floor(door[0]), Math.floor(door[1])], t: 0, ready: false };
        for (const u of stranded.slice(0, UT.kapal.cap)) { u.ride = sh.id; u.path = null; }
        c.evac = true;
        chron(`⛵ Kapal ${f.name} kembali menjemput pasukan yang mundur.`, c.water[0], c.water[1], f.id);
      }
    }
    for (const u of units) if (u.state !== 'retreat' && !u.ride && !u.hidden) { u.state = 'retreat'; u.path = null; u.tgt = null; }
    const home = units.filter(u => dist2(u.x, u.y, f.home.x, f.home.y) < 225).length;
    if (home >= units.length * 0.8 || c.t > DAY * 3.5) endCampaign(f);
  }
}
// kekuatan pertahanan di sekitar sasaran: seluruh prajurit lawan (mereka akan datang membela) + menara/benteng/balai dekat sasaran
function defenseStrength(g, tb) {
  let s = 0, walls = 0;
  for (const u of S.units) if (!u.dead && u.f === g.id && UT[u.type].mil && !UT[u.type].naval) s += UT[u.type].val * u.hp / u.maxhp;
  for (const b of S.buildings) {
    if (b.f !== g.id || !b.done || distf(b.x, b.y, tb.x, tb.y) > 14) continue;
    s += b.type === 'menara' ? 1.2 : b.type === 'benteng' ? 3.5 : b.type === 'balai' ? 1 : 0;
    if (BT[b.type].wall) walls++;
  }
  return { s, walls };
}
function localEnemyStrength(f, at, r) {
  if (!at) return 0;
  let s = 0;
  forUnitsNear(at.x, at.y, r, o => { if (hostile(f.id, o.f) && UT[o.type].mil) s += UT[o.type].val * o.hp / o.maxhp; });
  for (const b of S.buildings) if (b.done && hostile(f.id, b.f) && dist2(b.x, b.y, at.x, at.y) < r * r) s += b.type === 'menara' ? 1.2 : b.type === 'benteng' ? 3.5 : b.type === 'balai' ? 1 : 0;
  return s;
}
// prajurit baru yang menganggur di rumah menyusul kampanye darat (tetap sisakan 2 penjaga)
function reinforce(f, m, c) {
  const homeR = regionAt(f.home.x, f.home.y);
  const idle = m.sold.filter(u => !u.squad && u.type !== 'kepala' && !u.hidden && !u.ride && u.hp > u.maxhp * 0.7 && regionAt(u.x, u.y) === homeR && dist2(u.x, u.y, f.home.x, f.home.y) < 400);
  for (const u of idle.slice(0, Math.max(0, Math.min(3, idle.length - 2)))) {
    releaseTarget(u); u.squad = true; u.state = c.state; u.path = null; u.tgt = null;
    c.units.push(u.id); c.start += UT[u.type].val;
  }
}
function endCampaign(f, msg) {
  if (msg) chron(msg, f.home.x, f.home.y, f.id);
  if (f.campaign) for (const id of f.campaign.units) { const u = S.byId.get(id); if (u) { u.squad = false; if (u.state !== 'retreat' && u.state !== 'aboard' && u.state !== 'toShip') u.state = 'idle'; } }
  f.campaign = null; f.armyGoal = 0;
  f.campaignCD = S.t + 45 + (1 - f.pers.agg) * 60;
}

// ---------- Diplomasi ----------
function declareWar(f, g, reason) {
  if (f.war[g.id]) return;
  f.war[g.id] = g.war[f.id] = true;
  f.warStart[g.id] = g.warStart[f.id] = S.t;
  f.warLoss[g.id] = 0; g.warLoss[f.id] = 0;
  f.relations[g.id] -= 30; g.relations[f.id] -= 40;
  f.allies[g.id] = g.allies[f.id] = false;
  playSfx('war', f.home.x, f.home.y);
  chron(`⚔️ ${f.name} menyatakan PERANG terhadap ${g.name}${reason ? ' (' + reason + ')' : ''}!`, (f.home.x + g.home.x) / 2, (f.home.y + g.home.y) / 2, f.id);
  for (const a of S.factions) {
    if (!a.alive || a === f || a === g) continue;
    if (a.allies[g.id] && !a.war[f.id] && chance(0.6)) { a.war[f.id] = f.war[a.id] = true; a.warStart[f.id] = f.warStart[a.id] = S.t; a.warLoss[f.id] = f.warLoss[a.id] = 0; chron(`🛡️ ${a.name} membela sekutunya ${g.name} dan ikut berperang melawan ${f.name}!`, a.home.x, a.home.y, a.id); }
  }
}
function makePeace(f, g) {
  f.war[g.id] = g.war[f.id] = false;
  f.peaceUntil[g.id] = g.peaceUntil[f.id] = S.t + DAY * 2.5;
  f.relations[g.id] = Math.max(f.relations[g.id], -5); g.relations[f.id] = Math.max(g.relations[f.id], -5);
  for (const x of [f, g]) if (x.campaign && (x.campaign.g === f.id || x.campaign.g === g.id)) x.campaign.state = 'retreat';
  playSfx('peace', f.home.x, f.home.y);
  chron(`🕊️ ${f.name} dan ${g.name} sepakat berdamai.`, (f.home.x + g.home.x) / 2, (f.home.y + g.home.y) / 2, f.id);
}
function diplomacy(f) {
  if (!f.alive || !S.contact) return;
  const pop = f.m ? f.m.pop : 0;
  coalitionStep(f);
  for (const g of S.factions) {
    if (!g.alive || g.id === f.id) continue;
    const contact = (S.contact[f.id] && S.contact[f.id][g.id]) || 0;
    const homeD = distf(f.home.x, f.home.y, g.home.x, g.home.y);
    const meetD = (S.mapType === 'benua' ? 45 : 85) + (S.t / DAY) * 6; // kabar dari penjelajah & pedagang menyebar seiring waktu
    if (!f.met[g.id]) { if (contact > 0 || homeD < meetD) { f.met[g.id] = g.met[f.id] = true; chron(`👀 ${f.name} dan ${g.name} saling bertemu untuk pertama kali.`, (f.home.x + g.home.x) / 2, (f.home.y + g.home.y) / 2, f.id); } else continue; }
    let rel = f.relations[g.id] || 0;
    rel -= Math.min(contact, 40) * 0.02 * (0.5 + f.pers.agg);
    rel += f.war[g.id] ? -0.05 : 0.3 * (1.1 - f.pers.agg) * (1 - 0.6 * (f.pers.amb || 0)); // suku ambisius tidak mudah bersahabat
    if (f.grievance[g.id]) { rel -= f.grievance[g.id] * 1.5; f.grievance[g.id] = 0; }
    if (homeD < 30) rel -= 0.3 * f.pers.agg;
    rel = clamp(rel, -100, 100);
    f.relations[g.id] = rel;
    const myS = milStrength(f), thS = milStrength(g), ratio = myS / Math.max(1, thS);
    if (!f.war[g.id] && !f.allies[g.id] && S.t > (f.peaceUntil[g.id] || 0) && S.t > DAY * 2 && pop >= 8 && f.m && f.m.sold.length >= 3) {
      const scarce = ['wood', 'stone', 'gold', 'food'].filter(k => f.scarce[k] && S.t - f.scarce[k] < DAY).length / 4;
      if (Math.random() < warChance(f, g, scarce)) declareWar(f, g, contact > 20 ? 'sengketa perbatasan' : scarce > 0.25 ? 'perebutan sumber daya' : rel < -30 ? 'permusuhan lama' : 'ambisi menaklukkan');
    }
    if (f.war[g.id] && S.t - (f.warStart[g.id] || 0) > DAY * 1.5) {
      const weary = (f.warLoss[g.id] || 0) / Math.max(4, pop);
      f.peaceAsk = f.peaceAsk || {};
      if (S.t - (f.peaceAsk[g.id] || -1e9) > DAY * 0.5 && wantsPeace(f, ratio, weary)) {
        f.peaceAsk[g.id] = S.t;
        const gr = thS / Math.max(1, myS), gw = (g.warLoss[f.id] || 0) / Math.max(4, g.m ? g.m.pop : 4);
        if (peaceAccepted(g, gr, gw)) makePeace(f, g);
        else if (chance(0.25)) chron(`😤 ${g.name} menolak tawaran damai dari ${f.name}.`, g.home.x, g.home.y, g.id);
      }
    }
    if (!f.war[g.id] && !f.allies[g.id] && rel > 45 && (g.relations[f.id] || 0) > 45) {
      const common = S.factions.some(e => e.alive && f.war[e.id] && g.war[e.id]);
      if (common || chance(0.01)) { f.allies[g.id] = g.allies[f.id] = true; playSfx('ally', f.home.x, f.home.y); chron(`🤝 ${f.name} dan ${g.name} membentuk persekutuan!`, (f.home.x + g.home.x) / 2, (f.home.y + g.home.y) / 2, f.id); }
    }
    if (f.allies[g.id] && rel < 5) { f.allies[g.id] = g.allies[f.id] = false; chron(`💔 Persekutuan ${f.name} dan ${g.name} bubar.`, f.home.x, f.home.y, f.id); }
  }
}

// ---------- Kekuatan, ambisi & koalisi ----------
function powerOf(f) {
  if (!f.alive) return 0;
  const m = f.m || factionMetrics(f);
  return m.pop + milStrength(f) * 3 + (f.area || 0) / 40 + f.age * 10;
}
// suku yang terlalu kuat (>35% kekuatan dunia & >1,6× rata-rata lainnya); butuh ≥3 suku hidup
function dominantFaction() {
  const ps = S.factions.filter(f => f.alive).map(f => [f, powerOf(f)]);
  if (ps.length < 3) return null;
  const total = ps.reduce((s, x) => s + x[1], 0);
  ps.sort((a, b) => b[1] - a[1]);
  const rest = (total - ps[0][1]) / (ps.length - 1);
  return ps[0][1] > total * 0.35 && ps[0][1] > rest * 1.6 ? ps[0][0] : null;
}
// peluang (tiap 3 detik) f menyatakan perang pada g
function warChance(f, g, scarce) {
  const rel = f.relations[g.id] || 0, ratio = milStrength(f) / Math.max(1, milStrength(g));
  let p = (rel < -35 ? 0.04 : rel < -15 ? 0.012 : 0.0015) * (0.4 + f.pers.agg * 1.2) * (ratio > 1.3 ? 1.6 : ratio < 0.8 ? 0.25 : 1) * (1 + scarce * 2);
  const amb = f.pers.amb || 0, pr = powerOf(f) / Math.max(1, powerOf(g));
  if (amb > 0.5 && pr > 1.15) p += 0.006 * amb * Math.min(3, pr - 1 + 0.15); // ambisi: yang lebih kuat mengincar yang lemah
  if (anyWar(f)) p *= amb > 0.6 && pr > 1.5 ? 0.6 : 0.25;
  return p;
}
// f ingin berdamai? (ratio = kekuatan f / lawan; weary = kerugian perang relatif)
function wantsPeace(f, ratio, weary) {
  if (ratio < 0.6 || weary > 0.6) return true;
  const amb = f.pers.amb || 0;
  if (ratio > 1.2 && amb > 0.5) return false; // menang & berambisi: lanjut menaklukkan
  return chance(0.02 * (1.2 - amb));
}
// g menerima tawaran damai? (gr = kekuatan g / pemohon; gw = kerugian perang g)
function peaceAccepted(g, gr, gw) {
  if (gw > 0.5 || gr < 1.2) return true;
  const amb = g.pers.amb || 0;
  if (gr > 1.6 && amb > 0.5) return false; // jauh lebih kuat & berambisi: tolak, taklukkan
  return gr < 1.6 || chance(0.25 * (1 - amb));
}
// suku lain mencurigai yang dominan dan mudah bersekutu menghadapinya
function coalitionStep(f) {
  const d = dominantFaction();
  if (!d || d === f || !f.met[d.id]) return;
  f.relations[d.id] = Math.max(-100, (f.relations[d.id] || 0) - 0.4);
  for (const g of S.factions) {
    if (!g.alive || g === f || g === d || f.allies[g.id] || f.war[g.id] || !f.met[g.id]) continue;
    if ((f.relations[g.id] || 0) > 15 && (g.relations[f.id] || 0) > 15 && chance(0.03)) {
      f.allies[g.id] = g.allies[f.id] = true; playSfx('ally', f.home.x, f.home.y);
      chron(`🛡️ ${f.name} dan ${g.name} bersekutu menghadapi kekuatan ${d.name}.`, (f.home.x + g.home.x) / 2, (f.home.y + g.home.y) / 2, f.id);
    }
  }
}
// kronik dominasi: tonggak wilayah & kekuatan terbesar dunia
function worldPowerCheck() {
  const land = S.regionSize && S.regionSize.length ? S.regionSize.reduce((a, b) => a + b, 0) : S.w * S.h;
  for (const f of S.factions) {
    if (!f.alive) continue;
    const share = (f.area || 0) / Math.max(1, land), mark = share >= 0.6 ? 60 : share >= 0.4 ? 40 : share >= 0.25 ? 25 : 0;
    if (mark > (f.areaMark || 0)) { f.areaMark = mark; chron(`🗺️ ${f.name} kini menguasai ${mark}% daratan dunia.`, f.home.x, f.home.y, f.id); }
  }
  const d = dominantFaction();
  if (d && S.topPower !== d.id) { S.topPower = d.id; chron(`👑 ${d.name} kini menjadi kekuatan terbesar di dunia.`, d.home.x, d.home.y, d.id); }
}

// ---------- Desa kedua (ekspansi di daratan yang sama) ----------
function planExpansion(f, m) {
  if (S.t < (f.expandT || 0)) return;
  f.expandT = S.t + 40;
  const homeR = regionAt(f.home.x, f.home.y);
  const halls = S.buildings.filter(b => b.f === f.id && b.type === 'balai' && regionAt(b.x + 1, b.y + 1) === homeR);
  if (m.pop < ((f.pers.amb || 0) > 0.7 ? 25 : 30) || halls.length >= Math.min(3, 1 + Math.floor((m.pop - 10) / 25)) || halls.some(b => !b.done)) return;
  const cost = BT.balai.cost;
  if (!canAfford(f, cost, 80)) { addWant(f, cost); return; }
  const spot = findExpansionSpot(f, homeR, halls);
  if (!spot) { f.expandT = S.t + 120; return; }
  const vill = m.vill.filter(u => u.type === 'warga' && !u.pin && !u.ride && !u.hidden && !u.carry && regionAt(u.x, u.y) === homeR)
    .sort((a, b) => dist2(a.x, a.y, spot[0], spot[1]) - dist2(b.x, b.y, spot[0], spot[1])).slice(0, 4);
  if (vill.length < 3) return;
  pay(f, cost);
  const site = placeBuilding(f, 'balai', spot[0], spot[1]);
  for (const u of vill) { releaseTarget(u); u.pin = site.id; u.job = 'build'; u.state = 'idle'; u.path = null; u.tgt = null; }
  chron(`🏘️ ${f.name} membuka desa baru untuk memperluas wilayahnya.`, spot[0] + 1, spot[1] + 1, f.id);
}
// tanah lapang 18–34 petak dari rumah, belum dikuasai suku lain, jauh dari balai sendiri, kaya sumber daya
function findExpansionSpot(f, homeR, halls) {
  let best = null, bs = -Infinity;
  for (let k = 0; k < 300; k++) {
    const a = rnd(0, Math.PI * 2), r = rnd(18, 34), x = Math.floor(f.home.x + Math.cos(a) * r) - 1, y = Math.floor(f.home.y + Math.sin(a) * r) - 1;
    if (!inB(x + 1, y + 1) || regionAt(x + 1, y + 1) !== homeR || halls.some(b => distf(b.x, b.y, x, y) < 16)) continue;
    const own = S.territory[tI(x + 1, y + 1)];
    if ((own >= 0 && own !== f.id) || !canPlace('balai', x, y, f.id, 1)) continue;
    let val = 0;
    for (const res of S.resources) if (Math.abs(res.x - x) <= 8 && Math.abs(res.y - y) <= 8) val++;
    const s = Math.min(val, 30) - (own === f.id ? 6 : 0) + rnd(0, 3);
    if (s > bs) { bs = s; best = [x, y]; }
  }
  return best && siteReachable(f, 'balai', best) ? best : null;
}

// ---------- Teks status ----------
function modeText(f, m) {
  if (f.campaign) {
    const g = S.factions[f.campaign.g];
    return { embark: `Memberangkatkan pasukan lewat laut ke ${g.name}`, rally: `Mengumpulkan pasukan untuk menyerang ${g.name}`, march: `Menyerbu wilayah ${g.name}`, retreat: `Pasukan mundur dari ${g.name}` }[f.campaign.state];
  }
  if (f.alarm) return 'Bertahan dari serangan!';
  if (anyWar(f)) return 'Berperang — memperkuat pasukan';
  if ((f.foodDays || 9) < 1.5) return 'Krisis pangan — mencari makanan';
  if (f.research) return `Menuju ${AGES[f.age + 1].name}`;
  if (f.wallPlan && !f.wallPlan.done && m.sites.some(b => BT[b.type].wall)) return 'Membangun tembok pertahanan';
  if (seasonIdx() === 2) return 'Menimbun makanan untuk musim dingin';
  if (seasonIdx() === 3) return 'Bertahan melewati musim dingin';
  const s = m.sites.find(b => !BT[b.type].wall);
  if (s) return `Membangun ${BT[s.type].name}`;
  return 'Mengembangkan ekonomi';
}
