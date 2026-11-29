// Tahap 3 dunia berair: kapal angkut (naik/turun), koloni di pulau lain, AI sadar wilayah daratan.
const assert = require('assert'); const { loadFiles } = require('./load');
const files = ['util', 'world', 'sim', 'ai', 'save'];

// 1) naik, ikut berlayar, turun; kapal tenggelam = penumpang ikut tenggelam
{
  const c = loadFiles(files);
  c.run(`createWorld({ factions: 2, w: 160, h: 110, villagers: 8, seed: 5, map: 'kepulauan' });
    globalThis.F = S.factions[0];
    const w = findFreeWater(F.home.x, F.home.y);
    globalThis.SHIP = spawnUnit(F, 'kapal', w[0], w[1]);
    globalThis.P = S.units.filter(u => u.f === F.id && u.type === 'warga').slice(0, 3);
    for (const u of P) boardShip(u, SHIP);`);
  assert(c.run('P.every(u => u.hidden && u.aboard === SHIP.id) && SHIP.cargo.length === 3'), 'passengers aboard');
  c.run('SHIP.x += 3; for (let i = 0; i < 3; i++) simTick(0.1);');
  assert(c.run('P.every(u => Math.abs(u.x - SHIP.x) < 0.01 && Math.abs(u.y - SHIP.y) < 0.01)'), 'passengers move with the ship');
  c.run('globalThis.L = [Math.floor(F.home.x), Math.floor(F.home.y) + 3]; disembark(SHIP, L[0], L[1]);');
  assert(c.run('P.every(u => !u.hidden && !u.aboard && tileCost(tI(Math.floor(u.x), Math.floor(u.y)), u.f, false) > 0) && SHIP.cargo.length === 0'), 'disembark onto land');
  c.run('for (const u of P) boardShip(u, SHIP); killUnit(SHIP, null);');
  assert(c.run('P.every(u => u.dead)'), 'sinking ship drowns passengers');
}

// 2) AI mendirikan koloni di pulau lain, dan warga hanya mengincar yang bisa dicapai jalan kaki
const c = loadFiles(files);
c.run(`createWorld({ factions: 3, w: 160, h: 110, villagers: 10, seed: 5, map: 'kepulauan' });
  for (const f of S.factions) { f.res.wood += 4000; f.res.stone += 800; f.res.food += 3000; f.res.gold += 300; }`);
let colony = false, midTrip = null, badTargets = 0;
for (let day = 0; day < 16 && !colony; day++) {
  for (let k = 0; k < 10; k++) {
    for (let j = 0; j < 6; j++) {
      c.run('for (let i = 0; i < 20; i++) simTick(0.1);');
      if (!midTrip && c.run("S.units.some(u => u.type === 'kapal' && !u.dead && u.cargo.length > 0)")) midTrip = c.run('serializeWorld()');
    }
    badTargets += c.run(`S.units.filter(u => !u.dead && !u.hidden && u.f >= 0 && !UT[u.type].naval && u.tgt && u.tgt.kind === 'res' && !u.tgt.dead && !landCanReach(u.tgt, regionAt(u.x, u.y))).length`);
  }
  colony = c.run("S.buildings.some(b => b.type === 'balai' && b.done && regionAt(b.x + 1, b.y + 3) !== regionAt(S.factions[b.f].home.x, S.factions[b.f].home.y) && regionAt(b.x + 1, b.y + 3) >= 0)");
}
assert(colony, 'a tribe founded a colony on another island: ' + c.run("JSON.stringify(S.log.filter(e => /ekspedisi|desa baru|Kapal/.test(e.text)).map(e => e.text))"));
assert(c.run("S.log.some(e => /desa baru/.test(e.text))"), 'colony chronicled');
assert(badTargets === 0, 'villagers only target resources reachable on foot (bad samples: ' + badTargets + ')');

// 3) simpan di tengah pelayaran, muat, dan lanjut
assert(midTrip, 'captured a save while a ship carried passengers');
const d = loadFiles(files); d.run('createWorld({ factions: 2, w: 120, h: 84, villagers: 6, seed: 9 })');
d.run(`applySave(parseSave(${JSON.stringify(midTrip)}))`);
assert(d.run("S.units.some(u => u.type === 'kapal' && u.cargo.length > 0 && u.cargo.every(id => S.byId.get(id) && S.byId.get(id).aboard === u.id))"), 'cargo survives save/load');
d.run('for (let i = 0; i < DAY * 10 * 2; i++) simTick(0.1);');
assert(d.run('S.units.filter(u => u.state === "aboard" && !u.dead).every(u => S.byId.get(u.aboard))'), 'no orphaned passengers');
console.log('water-colony OK');
