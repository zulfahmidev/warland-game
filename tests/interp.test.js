const assert = require('assert'); const { loadFiles } = require('./load');
const c = loadFiles(['util', 'world', 'sim', 'ai']);
const P = code => JSON.parse(c.run('JSON.stringify(' + code + ')'));
assert.deepStrictEqual(P('interpPos(1, 1, 2, 2, 0)'), [1, 1]);
assert.deepStrictEqual(P('interpPos(1, 1, 2, 2, 1)'), [2, 2]);
assert.deepStrictEqual(P('interpPos(1, 1, 2, 2, 0.5)'), [1.5, 1.5]);
assert.deepStrictEqual(P('interpPos(1, 1, 5, 1, 0.5)'), [5, 1]);          // lompatan > 1.5 petak → tidak meluncur
assert.deepStrictEqual(P('interpPos(undefined, undefined, 4, 4, 0.3)'), [4, 4]);
c.run('createWorld({factions:2,w:120,h:84,villagers:6,seed:2}); for(let i=0;i<300;i++) simTick(0.1);');
const ok = c.run('(() => { const pre = S.units.map(u => [u, u.x, u.y]); const pp = S.projectiles.map(p => [p, p.x, p.y]); simTick(0.1); return pre.every(([u, x, y]) => u.px === x && u.py === y) && pp.every(([p, x, y]) => p.px === x && p.py === y); })()');
assert(ok, 'simTick must record previous positions');
console.log('interp OK');
