// Tahap 2 dunia berair: sumber daya laut, dermaga, perahu nelayan, pergerakan di air.
const assert = require('assert'); const { loadFiles } = require('./load');
const files = ['util', 'world', 'sim', 'ai', 'save'];
const c = loadFiles(files);
c.run("createWorld({ factions: 3, w: 160, h: 110, villagers: 8, seed: 5, map: 'kepulauan' })");

// 1) sumber daya laut hanya di air yang sesuai
const res = JSON.parse(c.run(`JSON.stringify((() => {
  const k = S.resources.filter(r => r.res === 'kawanan'), m = S.resources.filter(r => r.res === 'mutiara');
  return { kawanan: k.length, mutiara: m.length, kOk: k.every(r => S.terrain[tI(r.x, r.y)] === T_DEEP), mOk: m.every(r => S.terrain[tI(r.x, r.y)] === T_SHAL) };
})())`));
assert(res.kawanan > 5 && res.mutiara > 3, 'sea resources exist: ' + JSON.stringify(res));
assert(res.kOk && res.mOk, 'kawanan in deep water, mutiara in shallow water');

// 2) biaya berlayar: air bisa dilewati kapal, darat tidak
assert(c.run('(() => { let d = -1, l = -1; for (let i = 0; i < S.w * S.h; i++) { if (d < 0 && S.terrain[i] === T_DEEP && S.block[i] < 0) d = i; if (l < 0 && S.terrain[i] === T_GRASS) l = i; } return waterCost(d) > 0 && waterCost(l) === 0; })()'), 'waterCost');

// 3) dermaga + perahu nelayan: AI membangun dan menangkap ikan
c.run('for (const f of S.factions) { f.res.wood += 1500; f.res.food += 800; } for (let i = 0; i < DAY * 10 * 8; i++) simTick(0.1);');
const fl = JSON.parse(c.run(`JSON.stringify(S.factions.map(f => ({
  docks: S.buildings.filter(b => b.f === f.id && b.type === 'dermaga' && b.done).length,
  boats: S.units.filter(u => u.f === f.id && !u.dead && u.type === 'perahu').length,
  fish: f.stats.fish || 0,
  landTargets: S.units.filter(u => u.f === f.id && !u.dead && !UT[u.type].naval && u.tgt && u.tgt.kind === 'res' && RES_DEF[u.tgt.res].boat).length,
  popOk: factionMetrics(f).pop === S.units.filter(u => u.f === f.id && !u.dead && !UT[u.type].naval).length,
})))`));
assert(fl.some(f => f.docks > 0), 'a dock was built: ' + JSON.stringify(fl));
assert(fl.some(f => f.boats > 0), 'fishing boats were made');
assert(fl.some(f => f.fish > 0), 'boats delivered sea food');
assert(fl.every(f => f.landTargets === 0), 'villagers never target boat-only resources');
assert(fl.every(f => f.popOk), 'boats do not count as population');
assert(c.run("S.units.filter(u => UT[u.type].naval && !u.dead).every(u => S.terrain[tI(Math.floor(u.x), Math.floor(u.y))] <= T_SHAL)"), 'boats stay on water');

// 4) simpan & muat dengan kapal
const txt = c.run('serializeWorld()');
const d = loadFiles(files); d.run('createWorld({ factions: 2, w: 120, h: 84, villagers: 6, seed: 9 })');
d.run(`applySave(parseSave(${JSON.stringify(txt)})); for (let i = 0; i < DAY * 10; i++) simTick(0.1);`);
assert(d.run("S.units.some(u => u.type === 'perahu' && !u.dead)"), 'boats survive save/load');
console.log('water-boats OK');
