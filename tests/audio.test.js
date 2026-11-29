const assert = require('assert'); const { loadFiles } = require('./load');
const g = { CAM: { x: 800, y: 800, z: 2 }, TS: 16, SW: 1000, SH: 600, paused: false };
const c = loadFiles(['util', 'audio'], g);
// posisi & volume
const v = c.run('sfxVolumeAt(50, 50)');                       // tepat di tengah layar
assert(v && Math.abs(v.pan) < 1e-9 && v.gain > 0.7, 'centre should be loud & centred');
assert.strictEqual(c.run('sfxVolumeAt(500, 50)'), null, 'far off-screen must be silent');
assert(c.run('sfxVolumeAt(60, 50)').pan > 0, 'right of centre pans right');
c.run('CAM.z = 0.3'); assert(Math.abs(c.run('sfxVolumeAt(50,50)').gain - 0.08) < 1e-9, 'zoomed-out floor gain'); c.run('CAM.z = 2');
// pembatas frekuensi
assert.strictEqual(c.run('sfxAllow("hit", 10)'), true);
assert.strictEqual(c.run('sfxAllow("hit", 10.03)'), false, 'hit cooldown');
assert.strictEqual(c.run('sfxAllow("hit", 10.07)'), true);
assert.strictEqual(c.run('sfxAllow("war", 10)'), true);
assert.strictEqual(c.run('sfxAllow("war", 10.5)'), false, 'global event cooldown');
// sebelum ada klik pertama (belum ada AudioContext) & saat jeda: tidak boleh error
c.run('sfx("hit", 50, 50); sfx("war"); sfx("tidak-ada", 1, 1)');
c.run('paused = true; sfx("hit", 50, 50); paused = false');
assert.strictEqual(Object.keys(c.run('SYNTH')).length, 18, '18 synths');
console.log('audio OK');
// setiap synth harus valid untuk Web Audio (pakai AudioContext tiruan)
const { makeFakeAC } = require('./fake-audio');
const f = loadFiles(['util', 'audio'], { ...g, AudioContext: function () { return makeFakeAC(); } });
f.run('audioUnlock()');
assert(f.run('AC') && f.run('AC').stats, 'audioUnlock creates context');
for (const n of Object.keys(f.run('SYNTH'))) {
  const before = f.run('AC.stats.started');
  f.run(`AC.currentTime += 5; sfx(${JSON.stringify(n)}, 50, 50)`);
  assert(f.run('AC.stats.started') > before, `synth ${n} produced no sound`);
}
console.log('synths OK');
// suasana latar
const t = (w, n, s) => c.run(`ambienceTargets(${JSON.stringify(w)}, ${n}, ${s})`);
assert(t('cerah', false, 0).birds > 0 && t('cerah', false, 0).crickets === 0, 'spring day: birds, no crickets');
assert(t('cerah', true, 1).crickets > 0 && t('cerah', true, 1).birds === 0, 'summer night: crickets, no birds');
assert(t('hujan', false, 0).rain > 0 && t('hujan', false, 0).birds === 0, 'rain: rain, no birds');
assert(t('salju', false, 3).wind > t('cerah', false, 1).wind, 'winter snow windier');
assert.strictEqual(t('cerah', true, 3).crickets, 0, 'no crickets in winter');
// ambience terus berjalan saat jeda
const amb = loadFiles(['util', 'audio'], { ...g, paused: true, AudioContext: function () { return makeFakeAC(); }, S: { weather: { type: 'hujan' } }, isNight: () => false, seasonIdx: () => 0 });
amb.run('audioUnlock(); audioUpdate(0.016)');
assert(amb.run('AC.stats.started') > 0, 'ambience must start even while paused');
// localStorage melempar error (mode privat) → tetap aman
const bad = loadFiles(['util', 'audio'], { ...g, localStorage: { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } } });
bad.run('toggleMute()'); assert.strictEqual(bad.run('audioMuted'), true, 'mute works without storage');
// status bisu tersimpan
const store = {}; const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
loadFiles(['util', 'audio'], { ...g, localStorage: ls }).run('toggleMute()');
assert.strictEqual(loadFiles(['util', 'audio'], { ...g, localStorage: ls }).run('audioMuted'), true, 'mute persists across reload');
console.log('ambience OK');
