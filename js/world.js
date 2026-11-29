'use strict';
// ===================== DUNIA: medan, sumber daya, jalur, indeks spasial =====================
const T_DEEP = 0, T_SHAL = 1, T_SAND = 2, T_GRASS = 3, T_FOREST = 4, T_HILL = 5, T_MOUNT = 6;
const TER_NAME = ['Laut dalam', 'Perairan dangkal', 'Pasir', 'Padang rumput', 'Tanah hutan', 'Perbukitan', 'Pegunungan'];
const TER_COST = [0, 0, 1, 1, 1.15, 1.6, 0];
const CELL = 8; // ukuran sel indeks spasial (petak)

let S = null; // state simulasi global

const tI = (x, y) => y * S.w + x;
const inB = (x, y) => x >= 0 && y >= 0 && x < S.w && y < S.h;

// ---------- Generasi ----------
function genTerrain(W, H, rng) {
  const n1 = makeNoise(rng, 26, W, H), n2 = makeNoise(rng, 11, W, H), n3 = makeNoise(rng, 4.5, W, H);
  const m1 = makeNoise(rng, 18, W, H), m2 = makeNoise(rng, 6, W, H);
  const N = W * H, e = new Float32Array(N), m = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    let v = n1(x, y) * 0.55 + n2(x, y) * 0.3 + n3(x, y) * 0.15;
    const ex = Math.min(x, W - 1 - x) / (W * 0.12), ey = Math.min(y, H - 1 - y) / (H * 0.12);
    const edge = Math.min(1, ex, ey);
    e[i] = v * (0.6 + 0.4 * edge) - (1 - edge) * 0.25;
    m[i] = m1(x, y) * 0.7 + m2(x, y) * 0.3;
  }
  const sorted = Array.from(e).sort((a, b) => a - b);
  const q = p => sorted[Math.floor(N * p)];
  const deep = q(0.13), shal = q(0.19), sand = q(0.225), hill = q(0.88), mount = q(0.955);
  const ter = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const v = e[i];
    ter[i] = v < deep ? T_DEEP : v < shal ? T_SHAL : v < sand ? T_SAND : v >= mount ? T_MOUNT : v >= hill ? T_HILL : (m[i] > 0.56 ? T_FOREST : T_GRASS);
  }
  return { ter, moist: m, elev: e };
}

// field dunia di luar peta & daftar entitas. Field baru ditambahkan di sini → dunia lama mendapat nilai bawaannya.
function worldDefaults() {
  return {
    t: 0, nextId: 1, tick: 0, projectiles: [], particles: [], marks: [], saplings: [], log: [], history: [],
    weather: { type: 'cerah', until: 0, int: 0 }, territoryDirty: true, terrVersion: 0, borderPaths: null, contact: null,
    pathBudget: 0, deadFactions: 0, lastSeason: -1, maxFactions: 0, deerTarget: 0,
  };
}
function newWorldState(opts) {
  const seed = opts.seed >>> 0, rng = mulberry32(seed);
  const W = opts.w, H = opts.h;
  S = {
    seed, w: W, h: H, ...worldDefaults(),
    terrain: null, block: new Int32Array(W * H).fill(-1), territory: new Int16Array(W * H).fill(-1),
    byId: new Map(), units: [], buildings: [], resources: [], factions: [], ugrid: null, rgrid: null,
  };
  const gw = Math.ceil(W / CELL), gh = Math.ceil(H / CELL);
  S.gw = gw; S.gh = gh;
  S.ugrid = Array.from({ length: gw * gh }, () => []);
  S.rgrid = Array.from({ length: gw * gh }, () => []);
  const g = genTerrain(W, H, rng);
  S.terrain = g.ter;
  // sumber daya
  const stoneN = makeNoise(rng, 9, W, H), goldN = makeNoise(rng, 7, W, H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, t = S.terrain[i], r = rng();
    if (t === T_FOREST) { if (r < 0.5) addRes('pohon', x, y, g.elev[i] > 0.55 || rng() < 0.3 ? 1 : 0); }
    else if (t === T_GRASS) { if (r < 0.025) addRes('pohon', x, y, 0); else if (r < 0.037) addRes('semak', x, y); }
    else if (t === T_HILL) {
      if (goldN(x, y) > 0.72 && r < 0.35) addRes('emas', x, y);
      else if (stoneN(x, y) > 0.55 && r < 0.4) addRes('batu', x, y);
      else if (r < 0.04) addRes('pohon', x, y, 1);
    } else if (t === T_SAND && r < 0.01) addRes('batu', x, y);
    else if (t === T_SHAL && r < 0.08) { let land = false; for (let d = 0; d < 8; d++) if (TER_COST[S.terrain[(y + DY8[d]) * W + x + DX8[d]]]) land = true; if (land) addRes('ikan', x, y); }
  }
  return rng;
}

// ---------- Entitas dasar ----------
const RES_DEF = {
  pohon:   { name: 'Pohon',        type: 'wood',  amt: [60, 110], claims: 2 },
  batu:    { name: 'Batu',         type: 'stone', amt: [180, 260], claims: 3 },
  emas:    { name: 'Bijih Emas',   type: 'gold',  amt: [150, 220], claims: 3 },
  semak:   { name: 'Semak Beri',   type: 'food',  amt: [60, 90], claims: 2, regrow: true },
  ikan:    { name: 'Tempat Ikan',  type: 'food',  amt: [160, 240], claims: 2, regrow: true },
  bangkai: { name: 'Hasil Buruan', type: 'food',  amt: [90, 110], claims: 3, decay: true },
};
function addRes(kind, x, y, variant = 0) {
  const i = tI(x, y);
  if (S.block[i] >= 0) return null;
  const r = makeRes(kind, x, y, variant, S.nextId++, S.t);
  S.resources.push(r); S.byId.set(r.id, r);
  if (kind !== 'bangkai') S.block[i] = r.id;
  S.rgrid[((y / CELL) | 0) * S.gw + ((x / CELL) | 0)].push(r);
  return r;
}
// bentuk data sumber daya (lihat catatan make* di sim.js)
function makeRes(kind, x, y, variant, id, t) {
  const D = RES_DEF[kind];
  const r = { kind: 'res', id, res: kind, rtype: D.type, x, y, amt: rndi(D.amt[0], D.amt[1]), variant: kind === 'semak' ? 1 : variant, claims: 0, max: 0, unreach: {}, born: t };
  r.max = r.amt;
  return r;
}
function removeRes(r) {
  r.dead = true;
  const i = tI(r.x, r.y);
  if (S.block[i] === r.id) S.block[i] = -1;
  S.byId.delete(r.id);
  const k = S.resources.indexOf(r); if (k >= 0) S.resources.splice(k, 1);
  const cell = S.rgrid[((r.y / CELL) | 0) * S.gw + ((r.x / CELL) | 0)], j = cell.indexOf(r); if (j >= 0) cell.splice(j, 1);
  if (r.res === 'pohon') S.saplings.push({ x: r.x, y: r.y, t: S.t + rnd(500, 900), variant: r.variant });
}

// ---------- Keterlewatan ----------
// mengembalikan biaya (0 = tertutup) untuk unit faksi fid. breach: dinding/bangunan musuh dianggap bisa dilewati (untuk diserang)
function tileCost(i, fid, breach) {
  const t = S.terrain[i], base = TER_COST[t];
  if (!base) return 0;
  const b = S.block[i];
  if (b < 0) return base;
  const e = S.byId.get(b);
  if (!e) return base;
  if (e.kind === 'res') return 0;
  const D = BT[e.type];
  if (D.walk) return base;
  if (D.wall && !e.done) return base * 1.5;
  if (D.gate && e.f === fid) return base;
  if (breach && e.f !== fid && fid >= 0 && hostile(fid, e.f)) return base + (D.wall ? 10 : 25);
  return 0;
}
const passableFor = (x, y, fid) => inB(x, y) && tileCost(tI(x, y), fid, false) > 0;

// ---------- A* ----------
const DX8 = [1, -1, 0, 0, 1, 1, -1, -1], DY8 = [0, 0, 1, -1, 1, -1, 1, -1], DC8 = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];
let _gScore = null, _from = null, _stamp = null, _closed = null, _curStamp = 0;
const _heap = new Heap();
function findPath(sx, sy, goal, tx, ty, fid, breach, maxNodes = 5000) {
  const W = S.w, N = W * S.h;
  if (!_gScore || _gScore.length !== N) { _gScore = new Float32Array(N); _from = new Int32Array(N); _stamp = new Uint32Array(N); _closed = new Uint32Array(N); _curStamp = 0; }
  _curStamp++;
  const st = _curStamp, start = tI(sx, sy);
  const h = i => { const dx = Math.abs(i % W - tx), dy = Math.abs(((i / W) | 0) - ty); return (dx + dy) + (1.4142 - 2) * Math.min(dx, dy); };
  _heap.clear();
  _stamp[start] = st; _gScore[start] = 0; _from[start] = -1;
  _heap.push(h(start), start);
  let found = -1, nodes = 0, best = start, bestH = h(start);
  while (_heap.size) {
    const cur = _heap.pop();
    if (_closed[cur] === st) continue;
    _closed[cur] = st;
    if (goal(cur)) { found = cur; break; }
    if (++nodes > maxNodes) break;
    const cx = cur % W, cy = (cur / W) | 0, gc = _gScore[cur];
    const hc = h(cur); if (hc < bestH) { bestH = hc; best = cur; }
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX8[d], ny = cy + DY8[d];
      if (nx < 0 || ny < 0 || nx >= W || ny >= S.h) continue;
      const n = ny * W + nx;
      if (_closed[n] === st) continue;
      const c = tileCost(n, fid, breach);
      if (!c) continue;
      if (d >= 4 && (!tileCost(cy * W + nx, fid, breach) || !tileCost(ny * W + cx, fid, breach))) continue;
      const ng = gc + c * DC8[d];
      if (_stamp[n] !== st || ng < _gScore[n]) { _stamp[n] = st; _gScore[n] = ng; _from[n] = cur; _heap.push(ng + h(n) * 1.05, n); }
    }
  }
  S.pathBudget -= nodes + 10;
  if (found < 0) return null;
  const path = [];
  for (let x = found; x !== start; x = _from[x]) path.push(x);
  path.reverse();
  return path;
}
// tujuan: petak di sekitar persegi (bangunan/sumber daya)
function goalAdj(x0, y0, w, h, inside) {
  return i => {
    const x = i % S.w, y = (i / S.w) | 0;
    if (x < x0 - 1 || x > x0 + w || y < y0 - 1 || y > y0 + h) return false;
    const inn = x >= x0 && x < x0 + w && y >= y0 && y < y0 + h;
    return inside ? inn : !inn;
  };
}
const goalNear = (tx, ty, r) => i => { const x = i % S.w, y = (i / S.w) | 0; return Math.abs(x - tx) <= r && Math.abs(y - ty) <= r; };

// ---------- Indeks spasial unit ----------
function rebuildUnitGrid() {
  for (const c of S.ugrid) c.length = 0;
  for (const u of S.units) {
    if (u.hidden) continue;
    const gx = clamp((u.x / CELL) | 0, 0, S.gw - 1), gy = clamp((u.y / CELL) | 0, 0, S.gh - 1);
    S.ugrid[gy * S.gw + gx].push(u);
  }
}
function forUnitsNear(x, y, r, fn) {
  const g0x = clamp(((x - r) / CELL) | 0, 0, S.gw - 1), g1x = clamp(((x + r) / CELL) | 0, 0, S.gw - 1);
  const g0y = clamp(((y - r) / CELL) | 0, 0, S.gh - 1), g1y = clamp(((y + r) / CELL) | 0, 0, S.gh - 1);
  const r2 = r * r;
  for (let gy = g0y; gy <= g1y; gy++) for (let gx = g0x; gx <= g1x; gx++) {
    for (const u of S.ugrid[gy * S.gw + gx]) if (!u.dead && dist2(u.x, u.y, x, y) <= r2) fn(u);
  }
}
// sumber daya terdekat bertipe rtype
function nearestRes(rtype, x, y, fid, maxR, avoidTerr) {
  let best = null, bd = Infinity;
  const gx = (x / CELL) | 0, gy = (y / CELL) | 0, maxRing = Math.ceil(maxR / CELL);
  for (let ring = 0; ring <= maxRing; ring++) {
    if (best && (ring - 1) * CELL > Math.sqrt(bd)) break;
    for (let yy = gy - ring; yy <= gy + ring; yy++) for (let xx = gx - ring; xx <= gx + ring; xx++) {
      if (Math.max(Math.abs(xx - gx), Math.abs(yy - gy)) !== ring || xx < 0 || yy < 0 || xx >= S.gw || yy >= S.gh) continue;
      for (const r of S.rgrid[yy * S.gw + xx]) {
        if (r.rtype !== rtype || r.amt <= 0 || r.claims >= RES_DEF[r.res].claims) continue;
        if (r.unreach[fid] && r.unreach[fid] > S.t) continue;
        let d = dist2(r.x + 0.5, r.y + 0.5, x, y);
        const own = S.territory[tI(r.x, r.y)];
        if (own >= 0 && own !== fid) { if (avoidTerr && !hostile(fid, own)) continue; d *= 2.5; }
        if (d < bd && d <= maxR * maxR) { bd = d; best = r; }
      }
    }
  }
  return best;
}

// ---------- Wilayah ----------
function computeTerritory() {
  const N = S.w * S.h, F = S.factions.length;
  const inf = new Float32Array(N * Math.max(1, F));
  for (const b of S.buildings) {
    if (!b.done && b.type !== 'balai') continue;
    const D = BT[b.type], r = D.influence || 0;
    if (!r) continue;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(S.h - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(S.w - 1, Math.ceil(cx + r)); x++) {
        const d = distf(x + 0.5, y + 0.5, cx, cy);
        if (d > r) continue;
        inf[(y * S.w + x) * F + b.f] += 1 - d / r + 0.25;
      }
  }
  const terr = S.territory;
  for (let i = 0; i < N; i++) {
    let best = -1, bv = 0.35;
    for (let f = 0; f < F; f++) { const v = inf[i * F + f]; if (v > bv) { bv = v; best = f; } }
    terr[i] = TER_COST[S.terrain[i]] || S.terrain[i] === T_SHAL ? best : (best >= 0 && S.terrain[i] !== T_DEEP ? best : -1);
  }
  // kontak perbatasan antar faksi
  const contact = Array.from({ length: F }, () => new Array(F).fill(0));
  for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w - 1; x++) {
    const a = terr[y * S.w + x], b = terr[y * S.w + x + 1];
    if (a >= 0 && b >= 0 && a !== b) { contact[a][b]++; contact[b][a]++; }
  }
  for (let y = 0; y < S.h - 1; y++) for (let x = 0; x < S.w; x++) {
    const a = terr[y * S.w + x], b = terr[(y + 1) * S.w + x];
    if (a >= 0 && b >= 0 && a !== b) { contact[a][b]++; contact[b][a]++; }
  }
  S.contact = contact;
  S.territoryDirty = false;
  S.terrVersion++;
  for (const f of S.factions) f.area = 0;
  for (let i = 0; i < N; i++) if (terr[i] >= 0) S.factions[terr[i]].area++;
}
