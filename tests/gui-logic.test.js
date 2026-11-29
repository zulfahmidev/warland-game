const assert = require('assert'); const { loadFiles } = require('./load');
const c = loadFiles(['util', 'world', 'sim', 'ai', 'save']);
const P = code => JSON.parse(c.run('JSON.stringify(' + code + ')'));

// 1) kamera tidak boleh menampilkan area di luar dunia
// dunia 1600x1000 px, layar 800x600, zoom 1 → pusat x ∈ [400,1200], y ∈ [300,700]
assert.deepStrictEqual(P('clampCamPos(0, 0, 1, 800, 600, 1600, 1000)'), [400, 300]);
assert.deepStrictEqual(P('clampCamPos(5000, 5000, 1, 800, 600, 1600, 1000)'), [1200, 700]);
assert.deepStrictEqual(P('clampCamPos(900, 500, 1, 800, 600, 1600, 1000)'), [900, 500]);
// zoom jauh: tampilan lebih besar dari dunia → dunia di tengah
assert.deepStrictEqual(P('clampCamPos(0, 0, 0.3, 800, 600, 1600, 1000)'), [800, 500]);

// 2) panah yang penembaknya sudah hilang tetap memberi kemenangan ke sukunya
c.run('createWorld({factions:2,w:120,h:84,villagers:6,seed:9}); for(let i=0;i<50;i++) simTick(0.1); declareWar(S.factions[0], S.factions[1], "uji");');
const credited = c.run(`(() => {
  const t = S.units.find(u => u.f === 1 && u.type === 'warga'); t.hp = 1;
  const before = S.factions[0].stats.kills;
  S.projectiles.push({ x: t.x, y: t.y - 0.4, tgt: t, dmg: 50, src: null, sf: 0, sp: 15, life: 2 });
  updateProjectiles(0.1);
  return t.dead && S.factions[0].stats.kills === before + 1;
})()`);
assert(credited, 'arrow without shooter must still credit its faction');
// panah baru mencatat suku penembak
c.run(`(() => { const a = S.units.find(u => u.f === 0 && !u.dead), t = S.units.find(u => u.f === 1 && !u.dead); a.type = 'pemanah'; a.cd = 0; attack(a, t); })()`);
assert(c.run('S.projectiles.length > 0 && S.projectiles.every(p => Number.isInteger(p.sf))'), 'projectiles record shooter faction');

// 3) batas ukuran file sebelum dibaca
assert.strictEqual(c.run('saveFileProblem(1024 * 1024)'), null);
assert.match(c.run('saveFileProblem(50 * 1024 * 1024)'), /terlalu besar/);
assert.match(c.run('saveFileProblem(0)'), /kosong/);
assert.match(c.run('saveFileProblem(25.3 * 1024 * 1024)'), /25\.3 MB/, 'size shown with one decimal');
// 4) ruang tambahan supaya tepi dunia bisa dibawa keluar dari bawah panel HUD
assert.deepStrictEqual(P('clampCamPos(0, 0, 1, 800, 600, 1600, 1000, 300, 100)'), [100, 200]);
assert.deepStrictEqual(P('clampCamPos(9999, 9999, 1, 800, 600, 1600, 1000, 300, 100)'), [1500, 800]);
console.log('gui-logic OK');
// pencarian jalan buntu tidak diulang terus-menerus (performa)
{
  const p = loadFiles(['util', 'world', 'sim', 'ai']);
  p.run("createWorld({ factions: 2, w: 120, h: 84, villagers: 6, seed: 4, map: 'kepulauan' }); globalThis.U = S.units.find(u => u.f === 0 && u.type === 'warga');");
  // tujuan di pulau lain: ditolak tanpa mencari
  p.run("S.pathBudget = 1e9; globalThis.OT = S.factions[1].home; globalThis.calls = 0; const of = findPath; findPath = function () { calls++; return of.apply(this, arguments); };");
  assert.strictEqual(p.run("pathTo(U, goalNear(Math.floor(OT.x), Math.floor(OT.y), 1), Math.floor(OT.x), Math.floor(OT.y), false, 8000)"), 'fail');
  assert.strictEqual(p.run('calls'), 0, 'cross-island target rejected without searching');
  // tujuan buntu di daratan sendiri: dicari sekali, lalu diingat
  p.run("globalThis.BAD = i => false; globalThis.HX = Math.floor(U.x) + 2;");
  p.run("pathTo(U, BAD, HX, Math.floor(U.y), false, 3000); pathTo(U, BAD, HX, Math.floor(U.y), false, 3000); pathTo(U, BAD, HX, Math.floor(U.y), false, 3000);");
  assert.strictEqual(p.run('calls'), 1, 'repeated dead-end searches are remembered');
}
console.log('path-memory OK');
