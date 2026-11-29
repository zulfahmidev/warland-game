'use strict';
// ===================== SIMPAN / MUAT DUNIA (file JSON) =====================
// Rujukan antar-entitas (u.tgt, p.src, u.dropB, ...) disimpan sebagai {$r:id} lalu disambung lagi saat dimuat.
// Walker generik: field baru di kemudian hari ikut tersimpan tanpa perlu mengubah file ini.
// Versi FORMAT file. Naikkan HANYA bila bentuk data berubah dengan cara yang tidak bisa ditangani nilai bawaan
// (mis. arti field berubah) — lalu tambah SAVE_MIGRATIONS[versi lama] dan file contoh tests/fixtures/save-v<baru>.json.
// Panduan lengkap: docs/kompatibilitas-simpanan.md
const SAVE_VERSION = 2;
const SAVE_GAME = 'dunia-suku';
const SAVE_ENTITY = { unit: 1, bld: 1, res: 1 };
const SAVE_TYPED = { Uint8Array, Int16Array, Int32Array, Uint32Array, Float32Array };
const SAVE_SKIP = { byId: 1, ugrid: 1, rgrid: 1, borderPaths: 1, particles: 1, region: 1, wregion: 1, regionSize: 1, wregionSize: 1 }; // dibangun ulang saat dimuat
const isEntity = v => v !== null && typeof v === 'object' && SAVE_ENTITY[v.kind] === 1 && typeof v.id === 'number';
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const SAVE_TRIAL_TICKS = 31; // > 3 detik: mencakup otak suku (1 s), diplomasi (3 s) & tiap-detik
const saveCorrupt = why => new Error('File simpanan rusak' + (why ? ': ' + why : '') + '.');

// ---------- Kodek ----------
function typedToB64(ta) {
  const u8 = new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function b64ToTyped(name, b64) {
  const C = hasOwn(SAVE_TYPED, name) ? SAVE_TYPED[name] : null;
  if (!C || typeof b64 !== 'string') throw saveCorrupt('data biner tidak dikenal');
  const s = atob(b64), u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return new C(u8.buffer);
}
// nilai yang dirujuk dari tempat lain: entitas → {$r:id}
const encRef = v => (v === null || typeof v !== 'object') ? v : isEntity(v) ? { $r: v.id } : encDeep(v);
// isi objek ditulis lengkap (dipakai untuk entitas di daftar induknya & struktur biasa)
function encDeep(v, skip) {
  if (ArrayBuffer.isView(v)) return { $t: v.constructor.name, b: typedToB64(v) };
  if (v instanceof Set) return { $s: Array.from(v, encRef) };
  if (v instanceof Map) return null;
  if (Array.isArray(v)) return v.map(encRef);
  const o = {};
  for (const k in v) {
    if (skip && skip[k]) continue;
    const x = v[k];
    if (x === undefined || typeof x === 'function') continue;
    o[k] = encRef(x);
  }
  return o;
}
// teks dari file tidak boleh membawa HTML (file bisa berasal dari orang lain)
const cleanStr = s => s.replace(/[<>"'`]/g, '');
function decVal(v) {
  if (typeof v === 'string') return cleanStr(v);
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(decVal);
  if ('$t' in v) return b64ToTyped(v.$t, v.b);
  if ('$s' in v) return new Set((v.$s || []).map(decVal));
  if ('$r' in v) return v; // penanda; disambung di resolveRefs setelah semua entitas ada
  const o = {};
  for (const k in v) o[k] = decVal(v[k]);
  return o;
}
// ganti penanda {$r} dengan entitasnya. Hasil decode masih berupa pohon (tanpa siklus); entitas pengganti tidak ditelusuri lagi.
function resolveRefs(c, byId) {
  const fix = x => {
    if (x === null || typeof x !== 'object' || ArrayBuffer.isView(x)) return x;
    if ('$r' in x && Object.keys(x).length === 1) return byId.get(x.$r) || null; // entitas yang sudah mati → null
    if (x instanceof Set) return new Set(Array.from(x, fix));
    resolveRefs(x, byId);
    return x;
  };
  if (Array.isArray(c)) { for (let i = 0; i < c.length; i++) c[i] = fix(c[i]); }
  else for (const k in c) c[k] = fix(c[k]);
}

// ---------- API ----------
function serializeWorld(extra = {}) {
  const data = {};
  for (const k in S) {
    if (SAVE_SKIP[k]) continue;
    const v = S[k];
    if (k === 'units' || k === 'buildings' || k === 'resources') data[k] = v.filter(e => !e.dead).map(e => encDeep(e));
    else if (k === 'factions') data[k] = v.map(f => Object.assign(encDeep(f, { m: 1 }), { m: null }));
    else data[k] = encRef(v);
  }
  data.particles = [];
  const meta = { year: yearNum(), day: dayNum(), factions: S.factions.filter(f => f.alive).length, pop: S.units.filter(u => !u.dead && u.f >= 0).length, w: S.w, h: S.h };
  return JSON.stringify({ game: SAVE_GAME, v: SAVE_VERSION, savedAt: new Date().toISOString(), meta, data, extra: Object.assign({}, extra, { secAcc: _secAcc }) });
}
function parseSave(text) {
  let o = null;
  try { o = JSON.parse(text); } catch (e) { /* ditangani di bawah */ }
  if (!o || typeof o !== 'object' || o.game !== SAVE_GAME) throw new Error('Ini bukan file simpanan Dunia Suku.');
  if (!Number.isInteger(o.v) || o.v < 1) throw new Error('File simpanan ini memakai versi yang tidak dikenal.');
  if (o.v > SAVE_VERSION) throw new Error(`File ini dibuat oleh versi game yang lebih baru (format ${o.v}); game ini baru mendukung sampai format ${SAVE_VERSION}. Perbarui game-nya dulu.`);
  const notes = [];
  if (o.v < SAVE_VERSION) {
    const from = o.v;
    try {
      while (o.v < SAVE_VERSION) {
        const step = SAVE_MIGRATIONS[o.v];
        if (!step) throw new Error('langkah hilang');
        step(o); o.v++;
      }
    } catch (e) { throw saveCorrupt(`gagal memperbarui dari versi ${from}`); }
    notes.push(`File diperbarui otomatis dari versi ${from} ke versi ${SAVE_VERSION}.`);
  }
  const m = o.meta && typeof o.meta === 'object' ? o.meta : {}, num = x => (Number.isFinite(+x) ? Math.floor(+x) : 0);
  const meta = { year: num(m.year), day: num(m.day), factions: num(m.factions), pop: num(m.pop), w: num(m.w), h: num(m.h) };
  return { meta, data: o.data, extra: o.extra && typeof o.extra === 'object' ? o.extra : {}, notes };
}
// diperiksa sebelum file dibaca
const SAVE_MAX_BYTES = 25 * 1024 * 1024;
function saveFileProblem(size) {
  if (!(size > 0)) return 'File kosong.';
  if (size > SAVE_MAX_BYTES) return `File terlalu besar (${(size / 1048576).toFixed(1)} MB) — file dunia biasanya di bawah 3 MB.`;
  return null;
}

// ---------- Kompatibilitas dunia lama ----------
// 1) Migrasi berantai: SAVE_MIGRATIONS[n] mengubah objek simpanan MENTAH (JSON, sebelum decode) dari versi n ke n+1.
const SAVE_MIGRATIONS = {
  // v1 → v2: proyektil menyimpan suku penembak (sf) supaya kemenangan tetap tercatat walau penembaknya sudah tiada
  1: o => {
    const d = o.data || {}, owner = new Map();
    for (const e of [].concat(d.units || [], d.buildings || [])) if (e && Number.isInteger(e.id)) owner.set(e.id, e.f);
    for (const p of Array.isArray(d.projectiles) ? d.projectiles : []) {
      if (!p || p.sf !== undefined || !p.src || typeof p.src !== 'object') continue;
      const f = Number.isInteger(p.src.f) ? p.src.f : owner.get(p.src.$r);
      if (Number.isInteger(f)) p.sf = f;
    }
  },
};
// 2) Ganti nama jenis: bila jenis unit/bangunan/sumber daya diganti namanya di kode, catat "namaLama: 'namaBaru'" di sini.
const SAVE_RENAMES = { unit: {}, bld: {}, res: {} };
// 3) Nilai bawaan: field yang tidak ada di file lama diisi dari bentuk entitas terbaru (make* di sim.js/world.js).
function fillDefaults(obj, tpl) {
  for (const k in tpl) {
    const t = tpl[k];
    if (obj[k] === undefined) obj[k] = cloneDefault(t);
    else if (isPlain(t) && isPlain(obj[k])) fillDefaults(obj[k], t);
  }
  return obj;
}
const isPlain = v => v !== null && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v);
const cloneDefault = v => Array.isArray(v) ? v.map(cloneDefault) : isPlain(v) ? fillDefaults({}, v) : v;
let _saveTemplates = null;
function saveTemplates() { // dibuat sekali; memakai id/waktu netral karena hanya field yang hilang yang diisi
  return _saveTemplates || (_saveTemplates = {
    world: worldDefaults(),
    faction: makeFaction(FACTION_DEFS[0], 0, 0, false, 0, 0),
    unit: makeUnit(0, 'warga', 0, 0, 0, 0),
    bld: makeBuilding(0, 0, 'rumah', 0, 0, 0, 0),
    res: makeRes('pohon', 0, 0, 0, 0, 0),
  });
}
function applyDefaults(ns) {
  const T = saveTemplates(), each = (arr, tpl) => { if (Array.isArray(arr)) for (const e of arr) if (isPlain(e)) fillDefaults(e, tpl); };
  fillDefaults(ns, T.world);
  each(ns.factions, T.faction); each(ns.units, T.unit); each(ns.buildings, T.bld); each(ns.resources, T.res);
}
// 4) Jenis yang tidak dikenal lagi: diganti/dihapus dengan catatan, bukan menolak seluruh dunia.
const SOLDIER_STATES = new Set(['engage', 'rally', 'march', 'retreat', 'guard', 'patrol', 'defend']);
function adjustWorld(ns, notes) {
  const count = new Map(), note = k => count.set(k, (count.get(k) || 0) + 1);
  const freeTiles = id => { if (ns.block instanceof Int32Array) for (let i = 0; i < ns.block.length; i++) if (ns.block[i] === id) ns.block[i] = -1; };
  const rename = (kind, e, key) => {
    if (!isPlain(e) || typeof e[key] !== 'string') return 'skip';
    const table = kind === 'unit' ? UT : kind === 'bld' ? BT : RES_DEF;
    if (hasOwn(table, e[key])) return 'ok';
    const to = hasOwn(SAVE_RENAMES[kind], e[key]) ? SAVE_RENAMES[kind][e[key]] : null;
    if (to && hasOwn(table, to)) { note(`jenis "${e[key]}" sekarang bernama "${to}"`); e[key] = to; return 'ok'; }
    return 'unknown';
  };
  if (Array.isArray(ns.units)) ns.units = ns.units.filter(u => {
    if (rename('unit', u, 'type') !== 'unknown') return true;
    const old = u.type;
    if (!(u.f >= 0)) { note(`hewan jenis "${old}" tidak dikenal lagi dan dihapus`); return false; }
    u.type = SOLDIER_STATES.has(u.state) || u.squad ? 'prajurit' : 'warga';
    u.maxhp = UT[u.type].hp; u.hp = okNum(u.hp) ? Math.min(u.hp, u.maxhp) : u.maxhp;
    note(`unit jenis "${old}" tidak dikenal lagi → diganti "${u.type}"`);
    return true;
  });
  if (Array.isArray(ns.buildings)) ns.buildings = ns.buildings.filter(b => {
    if (rename('bld', b, 'type') !== 'unknown') return true;
    note(`bangunan jenis "${b.type}" tidak dikenal lagi dan dihapus`); freeTiles(b.id); return false;
  });
  if (Array.isArray(ns.resources)) ns.resources = ns.resources.filter(r => {
    if (rename('res', r, 'res') !== 'unknown') return true;
    note(`sumber daya jenis "${r.res}" tidak dikenal lagi dan dihapus`); freeTiles(r.id); return false;
  });
  if (ns.terrain instanceof Uint8Array) {
    let n = 0;
    for (let i = 0; i < ns.terrain.length; i++) if (ns.terrain[i] > T_MOUNT) { ns.terrain[i] = T_GRASS; n++; }
    if (n) notes.push(`${n} petak medan tidak dikenal → padang rumput`);
  }
  for (const [k, n] of count) notes.push(n > 1 ? `${k} (${n}×)` : k);
}

// ---------- Validasi isi file ----------
const okNum = v => typeof v === 'number' && Number.isFinite(v);
function validateWorld(ns) {
  const bad = why => { throw saveCorrupt(why); };
  if (!Number.isInteger(ns.w) || !Number.isInteger(ns.h) || ns.w < 20 || ns.h < 20 || ns.w > 600 || ns.h > 600) bad('ukuran peta tidak wajar');
  const N = ns.w * ns.h, inMap = (x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < ns.w && y < ns.h;
  if (!(ns.terrain instanceof Uint8Array) || ns.terrain.length !== N || !(ns.block instanceof Int32Array) || ns.block.length !== N || !(ns.territory instanceof Int16Array) || ns.territory.length !== N) bad('ukuran peta tidak cocok');
  if (!okNum(ns.t) || ns.t < 0) bad('waktu dunia tidak valid');
  const F = ns.factions.length;
  if (!F || F > 64) bad('jumlah suku tidak wajar');
  ns.factions.forEach((f, i) => {
    if (!f || typeof f !== 'object' || f.id !== i || !f.home || !okNum(f.home.x) || !okNum(f.home.y) || !f.res || typeof f.res !== 'object') bad('data suku');
    if (typeof f.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(f.color)) f.color = '#888888';
    f.dark = shade(f.color, -0.35);
    if (typeof f.name !== 'string' || !f.name) f.name = 'Suku ' + (i + 1);
  });
  let maxId = 0;
  const ent = (e, kind) => { if (!e || typeof e !== 'object' || e.kind !== kind || !Number.isInteger(e.id) || e.id <= 0) bad('data entitas'); maxId = Math.max(maxId, e.id); };
  for (const u of ns.units) {
    ent(u, 'unit');
    if (!hasOwn(UT, u.type) || !okNum(u.x) || !okNum(u.y) || !okNum(u.hp) || !okNum(u.maxhp) || !Number.isInteger(u.f) || u.f < -1 || u.f >= F) bad('data unit');
    if (u.x < 0 || u.y < 0 || u.x > ns.w || u.y > ns.h) bad('unit di luar peta');
  }
  for (const b of ns.buildings) { ent(b, 'bld'); if (!hasOwn(BT, b.type) || !inMap(b.x, b.y) || !Number.isInteger(b.f) || b.f < 0 || b.f >= F || !Array.isArray(b.queue)) bad('data bangunan'); }
  for (const r of ns.resources) { ent(r, 'res'); if (!hasOwn(RES_DEF, r.res) || !inMap(r.x, r.y) || !okNum(r.amt)) bad('data sumber daya'); }
  for (const k of ['projectiles', 'log', 'history', 'marks', 'saplings']) if (!Array.isArray(ns[k])) ns[k] = [];
  const okF = f => Number.isInteger(f) && f >= -1 && f < F;
  for (const p of ns.projectiles) {
    if (!p || !okNum(p.x) || !okNum(p.y)) bad('data proyektil');
    if (p.sf !== undefined && !okF(p.sf)) bad('data proyektil');
    if (p.src && typeof p.src === 'object' && !('$r' in p.src) && !okF(p.src.f)) bad('data proyektil'); // sumber semu menara
  }
  for (const e of ns.log) {
    if (!e || typeof e !== 'object' || typeof e.text !== 'string') bad('data kronik');
    e.x = okNum(e.x) ? e.x : -1; e.y = okNum(e.y) ? e.y : -1; e.t = okNum(e.t) ? e.t : 0;
    if (!Number.isInteger(e.f) || e.f < -1 || e.f >= F) e.f = -1;
  }
  if (!ns.weather || !['cerah', 'hujan', 'salju'].includes(ns.weather.type)) ns.weather = { type: 'cerah', until: 0, int: 0 };
  ns.nextId = Math.max(Number.isInteger(ns.nextId) ? ns.nextId : 0, maxId + 1);
}
// decode → validasi → sambung rujukan → bangun indeks (belum dipasang ke S)
function buildWorld(d, notes = []) {
  const ns = decVal(d);
  adjustWorld(ns, notes);
  applyDefaults(ns);
  validateWorld(ns);
  const byId = new Map();
  for (const e of ns.units.concat(ns.buildings, ns.resources)) byId.set(e.id, e);
  resolveRefs(ns, byId);
  ns.byId = byId;
  ns.gw = Math.ceil(ns.w / CELL); ns.gh = Math.ceil(ns.h / CELL);
  ns.ugrid = Array.from({ length: ns.gw * ns.gh }, () => []);
  ns.rgrid = Array.from({ length: ns.gw * ns.gh }, () => []);
  ns.particles = []; ns.borderPaths = null;
  return ns;
}
function attachWorld(ns, secAcc) {
  S = ns;
  for (const r of S.resources) S.rgrid[((r.y / CELL) | 0) * S.gw + ((r.x / CELL) | 0)].push(r);
  rebuildUnitGrid();
  computeRegions();
  for (const f of S.factions) f.m = f.alive ? factionMetrics(f) : null;
  _secAcc = secAcc;
}
// mengganti dunia yang berjalan; bila gagal, dunia lama dikembalikan utuh.
// Salinan uji dijalankan beberapa tick dulu (tanpa suara) supaya file yang "lolos bentuk" tapi merusak simulasi ditolak.
function applySave(p) {
  const d = p && p.data;
  if (!d || typeof d !== 'object' || !['units', 'buildings', 'resources', 'factions'].every(k => Array.isArray(d[k])) || !d.terrain || !(d.w > 0 && d.h > 0)) throw saveCorrupt('data dunia tidak lengkap');
  const oldS = S, oldSec = _secAcc;
  const sec = p.extra && okNum(p.extra.secAcc) && p.extra.secAcc >= 0 && p.extra.secAcc < 1 ? p.extra.secAcc : 0;
  try {
    const trial = buildWorld(d, []);
    trial.trial = true;
    attachWorld(trial, sec);
    for (let i = 0; i < SAVE_TRIAL_TICKS; i++) simTick(0.1);
    const adjust = [];
    attachWorld(buildWorld(d, adjust), sec);
    p.notes = (Array.isArray(p.notes) ? p.notes : []).concat(adjust);
    return p.extra || {};
  } catch (e) {
    S = oldS; _secAcc = oldSec;
    throw /rusak|versi/.test(e.message) ? e : saveCorrupt('simulasi gagal berjalan');
  }
}
