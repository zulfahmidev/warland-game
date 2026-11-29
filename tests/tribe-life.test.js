// Suku kecil tidak boleh "macet abadi": prajurit makan, kelaparan tidak bisa dipulihkan dengan mundur,
// suku tanpa pekerja beralih bekerja, dan suku yang tak bisa pulih akhirnya runtuh. Dunia kecil, ringan.
const assert = require('assert'); const { loadFiles } = require('./load');
const files = ['util', 'world', 'sim', 'ai'];
const setup = keepTypes => {
  const c = loadFiles(files);
  c.run(`createWorld({ factions: 2, w: 120, h: 84, villagers: 8, seed: 3 }); for (let i = 0; i < 600; i++) simTick(0.1);
    globalThis.F = S.factions[1];
    const mine = S.units.filter(u => u.f === F.id && !u.dead), keep = [];
    for (const t of ${JSON.stringify(keepTypes)}) { const u = mine.find(x => x.type === t && !keep.includes(x)); if (u) keep.push(u); }
    for (const u of mine) if (!keep.includes(u)) killUnit(u, null);
    globalThis.KEEP = keep;`);
  return c;
};

// 1) prajurit makan dari lumbung saat lapar di dekat desanya
{
  const c = setup(['kepala', 'prajurit']);
  c.run('F.res.food = 100; const s = KEEP[1]; s.hunger = 10; s.state = "guard"; s.x = F.home.x; s.y = F.home.y + 3; for (let i = 0; i < 30; i++) simTick(0.1);');
  assert(c.run('KEEP[1].hunger > 50'), 'soldier ate');
  assert(c.run('F.res.food <= 92'), 'eating used the food store');
}
// 2) prajurit yang kelaparan tidak pulih hanya dengan mundur
{
  const c = setup(['kepala', 'prajurit']);
  c.run('F.res.food = 0; const s = KEEP[1]; s.hunger = 0; s.hp = 60; s.x = F.home.x; s.y = F.home.y + 2; s.state = "retreat"; globalThis.HP0 = s.hp; for (let i = 0; i < 300; i++) simTick(0.1);');
  assert(c.run('KEEP[1].dead || KEEP[1].hp < HP0'), 'starving soldier keeps losing health');
}
// 3) suku tanpa pekerja: prajurit beralih menjadi warga dan ekonomi berjalan lagi
{
  const c = setup(['kepala', 'prajurit']);
  c.run('F.res.food = 60; for (let i = 0; i < DAY * 10; i++) simTick(0.1);');
  assert(c.run("!F.alive || S.units.some(u => u.f === F.id && !u.dead && (u.type === 'warga' || u.type === 'anak'))"), 'a worker appears (soldier turns villager)');
  assert(c.run("S.log.some(e => e.f === F.id && /menjadi warga|bekerja/.test(e.text)) || !F.alive"), 'chronicled');
}
// 3b) suku kecil yang masih punya balai & ladang berusaha pulih: utamakan makanan → lahir lagi
{
  const c = setup(['kepala', 'prajurit']);
  c.run('F.res.food = 60; for (let d = 0; d < 4; d++) for (let i = 0; i < DAY * 10; i++) simTick(0.1);');
  assert(c.run("F.alive && S.units.filter(u => u.f === F.id && !u.dead && !UT[u.type].naval).length >= 3"), 'small tribe with a village recovers: ' + c.run("JSON.stringify({ alive: F.alive, food: Math.floor(F.res.food), units: S.units.filter(u => u.f === F.id && !u.dead).map(u => u.type + ':' + u.job + ':' + u.state) })"));
}
// 4) suku yang tak bisa pulih runtuh (tidak macet selamanya)
{
  const c = setup(['kepala']);
  c.run(`F.res.food = 0; F.res.wood = 0;
    for (const b of S.buildings.filter(b => b.f === F.id)) destroyBuilding(b, -1);
    for (let d = 0; d < 6 && F.alive; d++) for (let i = 0; i < DAY * 10; i++) simTick(0.1);`);
  assert.strictEqual(c.run('F.alive'), false, 'hopeless tribe collapses');
  assert(c.run("S.log.some(e => /runtuh|musnah|ditaklukkan/.test(e.text) && e.f === F.id)"), 'collapse chronicled');
}
console.log('tribe-life OK');
