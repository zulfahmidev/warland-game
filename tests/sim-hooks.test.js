const assert = require('assert'); const { loadSim } = require('./load');
const RUN = 'createWorld({factions:3,w:120,h:84,villagers:8,seed:7}); for(let i=0;i<DAY*10*3;i++) simTick(0.1);';
// 1) simulasi tetap jalan tanpa sfx (headless)
loadSim().run(RUN);
// 2) dengan stub sfx
const calls = [];
const b = loadSim({ sfx: (n, x, y) => calls.push([n, x, y]) });
b.run(RUN);
const names = () => new Set(calls.map(c => c[0]));
assert(names().has('chop') && names().has('hammer'), 'economy sounds missing');
assert(calls.filter(c => c[0] === 'chop').every(c => typeof c[1] === 'number' && typeof c[2] === 'number'), 'chop must be positional');
b.run('declareWar(S.factions[0], S.factions[1], "uji"); makePeace(S.factions[0], S.factions[1]);');
assert(names().has('war') && names().has('peace'), 'diplomacy sounds missing');
b.run('const hb = S.buildings.find(x => x.type === "rumah" && x.done) || S.buildings.find(x => x.type !== "balai"); destroyBuilding(hb, -1); killUnit(S.units.find(u => u.f >= 0 && !u.dead && u.type === "warga"), null);');
assert(names().has('collapse') && names().has('death'), 'collapse/death missing');
const war = calls.find(c => c[0] === 'war');
assert(typeof war[1] === 'number' && typeof war[2] === 'number', 'event sounds are located (heard louder near the camera)');
console.log('sim-hooks OK');
