// Kompatibilitas dunia lama: setiap versi format simpanan harus tetap bisa dibuka & dijalankan oleh kode terbaru.
const assert = require('assert'), fs = require('fs'), path = require('path'); const { loadFiles } = require('./load');
const files = ['util', 'world', 'sim', 'ai', 'save'];
const FIX = path.join(__dirname, 'fixtures');
const fresh = () => { const c = loadFiles(files); c.run('createWorld({factions:2,w:120,h:84,villagers:6,seed:1})'); return c; };
const load = (c, obj) => c.run(`(() => { const p = parseSave(${JSON.stringify(JSON.stringify(obj))}); applySave(p); return p.notes; })()`);
const V = fresh().run('SAVE_VERSION');

// 1) ada file contoh untuk setiap versi 1..SAVE_VERSION (wajib menambah file contoh saat menaikkan versi)
for (let v = 1; v <= V; v++) assert(fs.existsSync(path.join(FIX, `save-v${v}.json`)), `missing fixture tests/fixtures/save-v${v}.json`);
assert(V >= 2, 'format v2 (projectile shooter faction) expected');

// 2) setiap file contoh terbuka & dunia berjalan 2 hari
for (const f of fs.readdirSync(FIX).filter(n => /^save-v\d+\.json$/.test(n))) {
  const c = fresh(), obj = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
  const notes = load(c, obj);
  assert(Array.isArray(notes), f + ': notes array');
  if (obj.v < V) assert(notes.some(n => /versi/i.test(n)), f + ': upgrade must be reported');
  c.run('for (let i = 0; i < DAY * 10 * 2; i++) simTick(0.1);');
  assert(c.run('S.units.some(u => u.f >= 0 && !u.dead)'), f + ': world still alive');
}

// 3) migrasi v1 → v2: panah lama mendapat suku penembak
{
  const c = fresh(), obj = JSON.parse(fs.readFileSync(path.join(FIX, 'save-v1.json'), 'utf8'));
  assert(obj.data.projectiles.length > 0 && obj.data.projectiles.every(p => !('sf' in p)), 'fixture v1 has old projectiles');
  load(c, obj);
  assert(c.run('S.projectiles.length > 0 && S.projectiles.every(p => Number.isInteger(p.sf))'), 'v1 projectiles migrated');
}

// 4) file dari versi game yang lebih baru ditolak dengan jelas
assert.throws(() => fresh().run('parseSave(JSON.stringify({ game: "dunia-suku", v: SAVE_VERSION + 1, data: {} }))'), /lebih baru/);

// 5) nilai bawaan: field yang tidak ada di file lama diisi otomatis
{
  const c = fresh(), obj = JSON.parse(fs.readFileSync(path.join(FIX, 'save-v1.json'), 'utf8'));
  for (const u of obj.data.units) delete u.hunger;
  for (const b of obj.data.buildings) delete b.queue;
  for (const f of obj.data.factions) { delete f.scarce; delete f.stats.kills; }
  delete obj.data.saplings;
  load(c, obj);
  assert(c.run('S.units.every(u => typeof u.hunger === "number")'), 'unit default filled');
  assert(c.run('S.buildings.every(b => Array.isArray(b.queue))'), 'building default filled');
  assert(c.run('S.factions.every(f => f.scarce && typeof f.stats.kills === "number")'), 'faction defaults filled (nested too)');
  assert(c.run('Array.isArray(S.saplings)'), 'world default filled');
  c.run('for (let i = 0; i < DAY * 10; i++) simTick(0.1);');
}
assert.deepStrictEqual(JSON.parse(fresh().run('JSON.stringify(fillDefaults({ a: 1, n: { x: 1 } }, { a: 2, b: 3, n: { x: 0, y: 5 }, arr: [1] }))')), { a: 1, n: { x: 1, y: 5 }, b: 3, arr: [1] });

// 6) jenis yang tidak dikenal lagi disesuaikan otomatis (dengan catatan), bukan menolak dunia
{
  const c = fresh(), obj = JSON.parse(fs.readFileSync(path.join(FIX, 'save-v1.json'), 'utf8'));
  const civ = obj.data.units.find(u => u.f >= 0 && u.type === 'warga'); civ.type = 'naga';
  const deer = obj.data.units.find(u => u.f < 0); if (deer) deer.type = 'kelinci';
  const bld = obj.data.buildings.find(b => b.type === 'rumah'); bld.type = 'istana';
  const res = obj.data.resources.find(r => r.res === 'batu'); res.res = 'kristal';
  const notes = load(c, obj);
  assert(notes.some(n => /naga/.test(n)) && notes.some(n => /istana/.test(n)) && notes.some(n => /kristal/.test(n)), 'adjustments reported: ' + notes.join(' | '));
  assert.strictEqual(c.run(`S.byId.get(${civ.id}).type`), 'warga', 'unknown villager type → warga');
  assert.strictEqual(c.run(`S.byId.has(${bld.id})`), false, 'unknown building removed');
  assert.strictEqual(c.run(`Array.from(S.block).includes(${bld.id})`), false, 'removed building frees its tiles');
  assert.strictEqual(c.run(`Array.from(S.block).includes(${res.id})`), false, 'removed resource frees its tile');
  c.run('for (let i = 0; i < DAY * 10; i++) simTick(0.1);');
}
// 7) daftar ganti-nama: jenis lama dipetakan ke jenis baru
{
  const c = fresh(), obj = JSON.parse(fs.readFileSync(path.join(FIX, 'save-v1.json'), 'utf8'));
  const sol = obj.data.units.find(u => u.type === 'prajurit'); sol.type = 'serdadu';
  c.run('SAVE_RENAMES.unit.serdadu = "prajurit"');
  const notes = load(c, obj);
  assert.strictEqual(c.run(`S.byId.get(${sol.id}).type`), 'prajurit');
  assert(notes.some(n => /serdadu/.test(n)), 'rename reported');
}
console.log('compat OK');
