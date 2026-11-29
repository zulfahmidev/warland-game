// Ambisi & ekspansi: skor kekuatan, niat menaklukkan, tidak berdamai saat menang, koalisi, desa kedua, kronik dominasi.
// Ringan: dunia kecil, fungsi diuji langsung tanpa simulasi panjang.
const assert = require('assert'); const { loadFiles } = require('./load');
const c = loadFiles(['util', 'world', 'sim', 'ai']);
c.run("createWorld({ factions: 3, w: 160, h: 110, villagers: 8, seed: 4 }); globalThis.A = S.factions[0]; globalThis.B = S.factions[1]; globalThis.C = S.factions[2]; for (const f of S.factions) f.m = factionMetrics(f);");

// 1) ambisi & skor kekuatan
assert(c.run('S.factions.every(f => f.pers.amb >= 0.1 && f.pers.amb <= 1)'), 'ambition trait');
c.run("for (let k = 0; k < 15; k++) spawnUnit(A, 'prajurit', A.home.x + (k % 4), A.home.y + 3); A.m = factionMetrics(A);");
assert(c.run('powerOf(A) > powerOf(B) * 1.3'), 'stronger tribe has a higher power score');

// 2) niat menaklukkan: suku ambisius yang kuat jauh lebih ingin menyerang yang lemah daripada sebaliknya
c.run('A.pers.amb = 0.9; A.pers.agg = 0.7; B.pers.amb = 0.3; A.met[B.id] = B.met[A.id] = true; A.relations[B.id] = B.relations[A.id] = 0;');
const pAB = c.run('warChance(A, B, 0)'), pBA = c.run('warChance(B, A, 0)');
assert(pAB > pBA * 5, `strong+ambitious → weak (${pAB}) >> weak → strong (${pBA})`);
assert(pAB > 0.004, 'ambition makes conquest wars likely enough: ' + pAB);

// 3) yang menang tidak berdamai begitu saja; yang kalah ingin berdamai
assert.strictEqual(c.run('wantsPeace(A, 2.0, 0.1)'), false, 'ambitious winner keeps fighting');
assert.strictEqual(c.run('wantsPeace(B, 0.4, 0.2)'), true, 'losing side wants peace');
assert(c.run('peaceAccepted(A, 2.5, 0.1) === false || A.pers.amb < 0.5'), 'dominant ambitious winner refuses peace when not weary');

// 4) koalisi melawan suku yang terlalu dominan
c.run("for (let k = 0; k < 30; k++) spawnUnit(A, 'ksatria', A.home.x + (k % 5), A.home.y + 4); A.area = 4000; A.m = factionMetrics(A);");
assert(c.run('dominantFaction() === A'), 'A is dominant');
c.run('B.met[C.id] = C.met[B.id] = true; B.relations[C.id] = C.relations[B.id] = 30; for (let i = 0; i < 400; i++) coalitionStep(B);');
assert(c.run('B.allies[C.id] && B.relations[A.id] < 0'), 'weaker tribes ally and distrust the dominant one');
assert(c.run("S.log.some(e => /bersekutu menghadapi/.test(e.text))"), 'coalition chronicled');

// 5) desa kedua di daratan yang sama
c.run(`for (let k = 0; k < 26; k++) spawnUnit(C, 'warga', C.home.x + (k % 6) - 3, C.home.y + 3);
  C.res.wood = 3000; C.res.stone = 500; C.res.food = 2000; C.m = factionMetrics(C); C.expandT = 0; planExpansion(C, C.m);`);
const ex = JSON.parse(c.run(`JSON.stringify((() => { const s = S.buildings.find(b => b.f === C.id && b.type === 'balai' && !b.done);
  return s ? { d: distf(s.x, s.y, C.home.x, C.home.y), same: regionAt(s.x + 1, s.y + 1) === regionAt(C.home.x, C.home.y), pinned: S.units.filter(u => u.pin === s.id).length } : null; })())`));
assert(ex, 'a second village site was placed');
assert(ex.d >= 16 && ex.same && ex.pinned >= 3, 'second village: away from home, same land, settlers assigned: ' + JSON.stringify(ex));

// 6) kronik dominasi wilayah
c.run('A.area = Math.floor(S.regionSize.reduce((a, b) => a + b, 0) * 0.42); A.areaMark = 0; worldPowerCheck();');
assert(c.run("S.log.some(e => /menguasai \\d+% daratan/.test(e.text))"), 'territory milestone chronicled');
console.log('ambition OK');
