// Regresi dari review akhir.
const assert = require('assert'); const { loadFiles, loadSim } = require('./load'); const { makeFakeAC } = require('./fake-audio');
const g = { CAM: { x: 800, y: 800, z: 2 }, TS: 16, SW: 1000, SH: 600, paused: false, S: { weather: { type: 'cerah' } }, isNight: () => false, seasonIdx: () => 0 };

// 1) konteks ditangguhkan (gesture tak sah, mis. Esc) → jangan menumpuk suara untuk diputar serentak nanti
const stuck = () => { const ac = makeFakeAC(); ac.state = 'suspended'; ac.resume = () => Promise.resolve(); return ac; };
const s = loadFiles(['util', 'audio'], { ...g, AudioContext: function () { return stuck(); } });
s.run('audioUnlock(); for (let i = 0; i < 600; i++) { audioUpdate(0.016); sfx("war"); sfx("hit", 50, 50); }');
assert.strictEqual(s.run('AC.stats.started'), 0, 'suspended context must not queue sounds');

// 2) buka kunci audio juga pada event aktivasi sentuh
const types = [];
loadFiles(['util', 'audio'], { ...g, window: { addEventListener: t => types.push(t) } });
for (const t of ['pointerup', 'touchend', 'click', 'keydown']) assert(types.includes(t), 'missing unlock event ' + t);

// 3a) error di audio tidak boleh menghentikan simulasi
loadSim({ sfx: () => { throw new Error('audio boom'); } }).run('createWorld({factions:2,w:120,h:84,villagers:6,seed:3}); for (let i = 0; i < 600; i++) simTick(0.1);');
// 3b) browser lama tanpa createStereoPanner → diam, bukan error
const old = loadFiles(['util', 'audio'], { ...g, AudioContext: function () { const ac = makeFakeAC(); delete ac.createStereoPanner; return ac; } });
old.run('audioUnlock(); sfx("hit", 50, 50); sfx("war"); for (let i = 0; i < 200; i++) audioUpdate(0.05);');
console.log('review-fixes OK');
