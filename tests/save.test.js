const assert = require('assert'); const { loadFiles } = require('./load');
const files = ['util', 'world', 'sim', 'ai', 'save'];
const SNAP = 'JSON.stringify({u:S.units.filter(u=>!u.dead).length,b:S.buildings.length,r:S.resources.length,t:S.t,sec:_secAcc,log:S.log.length,res:S.factions.map(f=>f.res),terr:Array.from(S.territory).join(","),blk:Array.from(S.block).join(",")})';
const A = loadFiles(files);
A.run('createWorld({factions:3,w:120,h:84,villagers:8,seed:11}); for(let i=0;i<DAY*10*3;i++) simTick(0.1);');
A.run('declareWar(S.factions[0], S.factions[1], "uji"); S.factions[2].wallPlan = makeWallPlan(S.factions[2]); for(let i=0;i<DAY*10;i++) simTick(0.1);');
const before = JSON.parse(A.run(SNAP));
const text = A.run('serializeWorld({ cam: { x: 1, y: 2, z: 3 }, speed: 4 })');
// roundtrip at war
const B = loadFiles(files);
B.run('createWorld({factions:2,w:120,h:84,villagers:6,seed:1})');
const extra = B.run(`applySave(parseSave(${JSON.stringify(text)}))`);
assert.deepStrictEqual(JSON.parse(JSON.stringify({ cam: extra.cam, speed: extra.speed })), { cam: { x: 1, y: 2, z: 3 }, speed: 4 });
const after = JSON.parse(B.run(SNAP));
assert.deepStrictEqual(after, before, 'world must survive the roundtrip');
assert(B.run('S.units.some(u => u.tgt) && S.units.every(u => !u.tgt || u.tgt === S.byId.get(u.tgt.id))'), 'refs restored by identity');
assert(B.run('S.factions[2].wallPlan === null || S.factions[2].wallPlan.set instanceof Set'), 'Set restored');
assert.strictEqual(B.run('S.particles.length'), 0);
B.run('for(let i=0;i<DAY*10*2;i++) simTick(0.1);');              // lanjut tanpa error
// load bigger world into small
const C = loadFiles(files); C.run('createWorld({factions:4,w:210,h:140,villagers:8,seed:5}); for(let i=0;i<DAY*10;i++) simTick(0.1);');
const big = C.run('serializeWorld()');
B.run(`applySave(parseSave(${JSON.stringify(big)})); for(let i=0;i<DAY*10;i++) simTick(0.1);`);
assert.strictEqual(B.run('S.w'), 210);
// penolakan tidak menyentuh dunia
const t0 = B.run('S.t');
assert.throws(() => B.run('parseSave("{rusak")'), /bukan file simpanan/);
assert.throws(() => B.run('parseSave(JSON.stringify({game:"lain",v:1}))'), /bukan file simpanan/);
assert.throws(() => B.run('parseSave(JSON.stringify({game:"dunia-suku",v:999}))'), /versi/);
B.run('globalThis.__old = S');
assert.throws(() => B.run(`{ const p = parseSave(${JSON.stringify(text)}); delete p.data.terrain; applySave(p); }`), /rusak/);
assert(B.run('S === __old') && B.run('S.t') === t0, 'failed load must keep the running world');
console.log('save OK');
