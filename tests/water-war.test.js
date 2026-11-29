// Tahap 4 dunia berair: kapal perang, pertempuran di laut, penyerbuan lewat laut.
const assert = require('assert'); const { loadFiles } = require('./load');
const files = ['util', 'world', 'sim', 'ai', 'save'];

// 1) kapal perang menyerang kapal musuh; prajurit jarak dekat tidak mengejar kapal
{
  const c = loadFiles(files);
  c.run(`createWorld({ factions: 2, w: 160, h: 110, villagers: 8, seed: 5, map: 'kepulauan' });
    globalThis.A = S.factions[0]; globalThis.B = S.factions[1];
    declareWar(A, B, 'uji');
    const w = findFreeWater(A.home.x, A.home.y);
    globalThis.WS = spawnUnit(A, 'kapalperang', w[0], w[1]);
    globalThis.FB = spawnUnit(B, 'perahu', w[0] + 3, w[1]);`);
  assert(c.run("UT.kapalperang.naval && UT.kapalperang.mil && UT.kapalperang.ranged"), 'warship type');
  c.run('for (let i = 0; i < 400 && !FB.dead; i++) simTick(0.1);');
  assert(c.run('FB.dead || FB.hp < FB.maxhp'), 'warship attacked the enemy boat');
  c.run(`globalThis.M = S.units.find(u => u.f === B.id && u.type === 'prajurit') || spawnUnit(B, 'prajurit', B.home.x, B.home.y + 2);
    M.x = WS.x; M.y = WS.y; // berdiri tepat di dekat kapal (anggap di pantai)`);
  assert(c.run("(() => { const e = nearestHostile(M, 12, true); return !e || !UT[e.type].naval; })()"), 'melee soldier ignores ships');
}

// 2) AI membuat kapal perang saat berperang dan menyerbu pulau musuh lewat laut
const c = loadFiles(files);
c.run(`createWorld({ factions: 2, w: 160, h: 110, villagers: 10, seed: 5, map: 'kepulauan' });
  globalThis.A = S.factions[0]; globalThis.B = S.factions[1];
  for (const f of S.factions) { f.res.wood += 6000; f.res.stone += 1500; f.res.food += 6000; f.res.gold += 3000; f.age = 1; f.pers.agg = 0.95; }
  for (let k = 0; k < 10; k++) spawnUnit(A, 'prajurit', A.home.x + (k % 4), A.home.y + 3);
  A.met[B.id] = B.met[A.id] = true; declareWar(A, B, 'uji');`);
assert(c.run('regionAt(A.home.x, A.home.y) !== regionAt(B.home.x, B.home.y)'), 'tribes start on different islands');
let landed = false, warships = false, midInvasion = null, chronLanding = false;
for (let step = 0; step < 18 * 60 && !(chronLanding && landed); step++) {
  c.run('for (let i = 0; i < 20; i++) simTick(0.1); if (!A.war[B.id]) declareWar(A, B, "uji");');
  warships = warships || c.run("S.units.some(u => u.type === 'kapalperang' && !u.dead)");
  if (!midInvasion && c.run("S.units.some(u => u.type === 'kapal' && u.mission && u.mission.kind === 'invade' && u.cargo.length > 0)")) midInvasion = c.run('serializeWorld()');
  // pasukan berdiri di daratan lain (bukan pulaunya sendiri) yang berisi bangunan musuh
  chronLanding = chronLanding || c.run("S.log.some(e => /mendaratkan pasukan/.test(e.text))");
  // setelah pendaratan tercatat: pasukan penyerbu berdiri di daratan lain yang berisi bangunan musuh
  if (chronLanding) landed = landed || c.run("S.units.some(u => !u.dead && !u.hidden && u.squad && UT[u.type].mil && !UT[u.type].naval && regionAt(u.x, u.y) >= 0 && regionAt(u.x, u.y) !== regionAt(S.factions[u.f].home.x, S.factions[u.f].home.y) && S.buildings.some(b => b.f !== u.f && hostile(u.f, b.f) && regionAt(b.x, b.y) === regionAt(u.x, u.y)))");
}
assert(warships, 'AI built a warship during the war');
assert(chronLanding, 'landing chronicled: ' + c.run("JSON.stringify(S.log.slice(-12).map(e => e.text))"));
assert(landed, 'the invading army stood on the enemy island');

// 3) simpan di tengah penyerbuan, muat, lanjut
assert(midInvasion, 'captured a save while an invasion fleet sailed');
const d = loadFiles(files); d.run('createWorld({ factions: 2, w: 120, h: 84, villagers: 6, seed: 9 })');
d.run(`applySave(parseSave(${JSON.stringify(midInvasion)})); for (let i = 0; i < DAY * 10 * 2; i++) simTick(0.1);`);
assert(d.run('S.units.filter(u => u.state === "aboard" && !u.dead).every(u => S.byId.get(u.aboard))'), 'no orphaned passengers after load');
console.log('water-war OK');
