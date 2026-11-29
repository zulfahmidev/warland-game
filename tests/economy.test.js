// Ekonomi lebih efisien: lebih sedikit bolak-balik (angkut lebih banyak, petani lebih lama di ladang). Ringan.
const assert = require('assert'); const { loadFiles } = require('./load');
const c = loadFiles(['util', 'world', 'sim', 'ai']);
c.run("createWorld({ factions: 2, w: 120, h: 84, villagers: 8, seed: 3 }); globalThis.F = S.factions[0];");
assert.strictEqual(c.run('carryCap(F)'), 12, 'base carry capacity');
c.run('F.age = 2;'); assert.strictEqual(c.run('carryCap(F)'), 18, 'capacity grows with age'); c.run('F.age = 0;');
// petani baru pulang setelah membawa 1,6× kapasitas biasa
c.run(`globalThis.FARM = placeBuilding(F, 'ladang', Math.floor(F.home.x) + 5, Math.floor(F.home.y) + 5, true);
  globalThis.U = S.units.find(u => u.f === F.id && u.type === 'warga'); releaseTarget(U);
  FARM.worker = U.id; U.farm = FARM.id; U.x = FARM.x + 1.5; U.y = FARM.y + 1.5; U.state = 'farm'; U.farmT = 99; U.carry = 13; U.ctype = 'food';
  S.lastSeason = 0; for (let i = 0; i < 5; i++) simTick(0.1);`);
assert.strictEqual(c.run('U.state'), 'farm', 'farmer keeps farming past the normal capacity');
c.run('U.carry = carryCap(F) * 1.6; simTick(0.1);');
assert.strictEqual(c.run('U.state'), 'toDrop', 'farmer delivers once the larger load is full');
console.log('economy OK');
