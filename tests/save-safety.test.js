// Regresi review akhir fitur simpan/buka file.
const assert = require('assert'); const { loadFiles } = require('./load');
const files = ['util', 'world', 'sim', 'ai', 'save'];
const A = loadFiles(files);
A.run('createWorld({factions:3,w:120,h:84,villagers:8,seed:21}); for(let i=0;i<DAY*10*2;i++) simTick(0.1); declareWar(S.factions[0], S.factions[1], "uji");');
const base = JSON.parse(A.run('serializeWorld()'));
const calls = [];
const B = loadFiles(files, { sfx: () => calls.push(1) });
B.run('createWorld({factions:2,w:120,h:84,villagers:6,seed:1}); globalThis.__old = S;');
const load = obj => B.run(`applySave(parseSave(${JSON.stringify(JSON.stringify(obj))}))`);
const edit = fn => { const o = JSON.parse(JSON.stringify(base)); fn(o); return o; };
const keepsWorld = (obj, re, why) => {
  assert.throws(() => load(obj), re, why);
  assert(B.run('S === __old'), why + ': running world must stay');
};

// 1) tidak ada HTML dari file
assert.throws(() => B.run(`parseSave('{"game":"dunia-suku","v":"<img src=x onerror=alert(1)>"}')`), e => !/[<>]/.test(e.message), 'version in message must be escaped');
assert.strictEqual(typeof B.run(`parseSave(JSON.stringify({game:"dunia-suku",v:1,meta:{year:"<b>1</b>",day:"x",factions:{},pop:null},data:{}})).meta.year`), 'number');
load(edit(o => {
  o.data.factions[0].name = '<img src=x onerror=alert(1)>Suku';
  o.data.factions[0].color = 'red" onmouseover="alert(1)';
  o.data.log.push({ t: 1, text: '<script>alert(1)</script>', x: '1);alert(1', y: 2, f: 0 });
  o.data.units[0].name = '"><svg onload=alert(1)>';
}));
assert(!/[<>"']/.test(B.run('S.factions[0].name')), 'faction name sanitized');
assert(/^#[0-9a-f]{6}$/i.test(B.run('S.factions[0].color')), 'faction color must be a hex colour');
assert(!/[<>]/.test(B.run('S.log[S.log.length-1].text')), 'log text sanitized');
assert.strictEqual(typeof B.run('S.log[S.log.length-1].x'), 'number', 'log coordinates numeric');
assert(!/[<>"]/.test(B.run('S.units[0].name')), 'unit name sanitized');
B.run('globalThis.__old = S');

// 2) file yang lolos bentuk tapi merusak dunia → ditolak, dunia lama utuh
keepsWorld(edit(o => { o.data.units[0] = 5; }), /rusak/, 'non-object unit');
keepsWorld(edit(o => { const d = o.data.units.find(u => u.f < 0) || o.data.units[0]; d.type = 'naga'; }), /rusak/, 'unknown unit type');
keepsWorld(edit(o => { o.data.buildings[0].type = 'istana'; }), /rusak/, 'unknown building type');
keepsWorld(edit(o => { o.data.units[1].x = 'jauh'; }), /rusak/, 'non-numeric position');
keepsWorld(edit(o => { o.data.terrain = { $t: 'constructor', b: '' }; }), /rusak/, 'prototype typed tag');
keepsWorld(edit(o => { o.data.factions[0].campaign = { g: 1, units: 5, state: 'march', rally: { x: 1, y: 1 }, target: 1, t: 0, start: 1, center: null }; }), /rusak/, 'crashes in first ticks');
{ // byte medan di luar jenis yang dikenal
  const o = edit(() => {}); const bin = Buffer.from(o.data.terrain.b, 'base64'); bin[5] = 9; o.data.terrain.b = bin.toString('base64');
  keepsWorld(o, /rusak/, 'unknown terrain byte');
}

keepsWorld(edit(o => { o.data.projectiles.push({ x: 5, y: 5, tgt: null, dmg: 1, src: null, sf: 50, sp: 1, life: 1 }); }), /rusak/, 'projectile faction out of range');
keepsWorld(edit(o => { o.data.projectiles.push({ x: 5, y: 5, tgt: null, dmg: 1, src: { f: 50, id: 1, kind: 'x' }, sp: 1, life: 1 }); }), /rusak/, 'projectile source faction out of range');

// 3) nilai berbahaya dinormalkan
load(edit(o => { o.extra.secAcc = 1e300; o.data.nextId = 3; }));
assert(B.run('_secAcc >= 0 && _secAcc < 1'), 'secAcc clamped');
assert(B.run('S.nextId > Math.max(...S.units.map(u=>u.id), ...S.buildings.map(b=>b.id), ...S.resources.map(r=>r.id))'), 'nextId above every id');

// 4) uji coba saat memuat tidak membunyikan suara
calls.length = 0; load(edit(() => {}));
assert.strictEqual(calls.length, 0, 'trial ticks must be silent');
B.run('for(let i=0;i<300;i++) simTick(0.1)'); // dunia hasil muat tetap jalan

// 5) panah tidak pernah teleport → tanpa batas lompatan
assert.deepStrictEqual(JSON.parse(B.run('JSON.stringify(interpPos(0, 0, 1.5000001, 0, 0.5, Infinity))')), [0.75000005, 0]);
assert.deepStrictEqual(JSON.parse(B.run('JSON.stringify(interpPos(0, 0, 1.6, 0, 0.5))')), [1.6, 0], 'default threshold unchanged');
console.log('save-safety OK');
