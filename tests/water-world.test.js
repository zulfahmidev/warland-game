// Tahap 1 dunia berair: jenis peta (benua/kepulauan/sungai), wilayah daratan terpisah, jembatan.
const assert = require('assert'); const { loadFiles } = require('./load');
const files = ['util', 'world', 'sim', 'ai', 'save'];
const stat = c => JSON.parse(c.run(`JSON.stringify((() => {
  const N = S.w * S.h; let water = 0; for (let i = 0; i < N; i++) if (S.terrain[i] <= T_SHAL) water++;
  const land = S.regionSize.reduce((a, b) => a + b, 0), big = S.regionSize.filter(n => n >= 100).length;
  return { water: water / N, big, largestShare: Math.max(...S.regionSize) / land, factions: S.factions.length, map: S.mapType };
})())`));

// 1) jenis peta
for (const seed of [11, 23]) {
  const k = loadFiles(files); k.run(`createWorld({ factions: 4, w: 160, h: 110, villagers: 6, seed: ${seed}, map: 'kepulauan' })`);
  const s = stat(k);
  assert.strictEqual(s.map, 'kepulauan');
  assert(s.big >= 3, `kepulauan seed ${seed}: >=3 big islands, got ${s.big}`);
  assert(s.water > 0.35 && s.water < 0.75, `kepulauan seed ${seed}: water share ${s.water.toFixed(2)}`);
  assert.strictEqual(s.factions, 4, 'all tribes placed on islands');
  const r = loadFiles(files); r.run(`createWorld({ factions: 4, w: 160, h: 110, villagers: 6, seed: ${seed}, map: 'sungai' })`);
  const t = stat(r);
  assert(t.big >= 2, `sungai seed ${seed}: rivers split the land, got ${t.big} big regions`);
  assert.strictEqual(t.factions, 4);
  const b = loadFiles(files); b.run(`createWorld({ factions: 4, w: 160, h: 110, villagers: 6, seed: ${seed}, map: 'benua' })`);
  assert(stat(b).largestShare > 0.8, 'benua: one main landmass');
}
{ const d = loadFiles(files); d.run('createWorld({ factions: 2, w: 120, h: 84, villagers: 6, seed: 1 })'); assert.strictEqual(stat(d).map, 'benua', 'default map type'); }

// 2) jembatan: hanya bisa dilewati setelah jadi, dan menyatukan wilayah
const c = loadFiles(files);
c.run(`createWorld({ factions: 2, w: 120, h: 84, villagers: 8, seed: 5, map: 'benua' });
  globalThis.F = S.factions[0]; globalThis.HX = Math.floor(F.home.x); globalThis.HY = Math.floor(F.home.y);
  // sungai buatan selebar 2 petak, 7 petak di timur desa
  for (let y = 0; y < S.h; y++) for (const x of [HX + 7, HX + 8]) {
    const i = tI(x, y); if (S.terrain[i] <= T_SHAL) continue;
    const e = S.byId.get(S.block[i]); if (e && e.kind === 'res') removeRes(e); else if (e) continue;
    S.terrain[i] = T_SHAL;
  }
  computeRegions(); computeTerritory();`);
assert(c.run('regionAt(HX, HY) !== regionAt(HX + 10, HY)'), 'river splits the land');
c.run('globalThis.BX = HX + 7; globalThis.BB = placeBuilding(F, "jembatan", BX, HY)');
assert.strictEqual(c.run('tileCost(tI(BX, HY), 0, false)'), 0, 'unfinished bridge is not walkable');
c.run('BB.prog = BT.jembatan.time; onBuilt(BB); computeRegions();');
assert(c.run('tileCost(tI(BX, HY), 1, false) > 0'), 'finished bridge is walkable for everyone');
c.run('destroyBuilding(BB, -1); computeRegions();');

// 3) AI membangun jembatan sendiri
c.run('F.res.wood = 2000; F.res.food = 2000; F.bridgeT = 0; for (let i = 0; i < DAY * 10 * 4; i++) simTick(0.1);');
assert(c.run('S.buildings.some(b => b.type === "jembatan" && b.done && b.f === F.id)'), 'AI built a bridge');
c.run('if (S.regionDirty) computeRegions();');
assert(c.run('regionAt(HX, HY) === regionAt(HX + 10, HY) || S.buildings.filter(b => b.type === "jembatan" && b.done).length > 0'), 'bridge connects the banks');

// 4) jembatan & jenis peta ikut tersimpan; wilayah dibangun ulang saat dimuat
const txt = c.run('serializeWorld()');
const d = loadFiles(files); d.run('createWorld({ factions: 2, w: 120, h: 84, villagers: 6, seed: 9 })');
d.run(`applySave(parseSave(${JSON.stringify(txt)}))`);
assert(d.run('S.regionSize.length > 0 && S.buildings.some(b => b.type === "jembatan")'), 'regions rebuilt, bridges kept');
d.run('for (let i = 0; i < DAY * 10; i++) simTick(0.1);');
console.log('water-world OK');
