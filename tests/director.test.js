// Sutradara kamera (mode sinema): prioritas peristiwa, pilihan adegan, deteksi pertempuran, gerak kamera.
// Ringan: dunia kecil, tanpa simulasi panjang.
const assert = require('assert'); const { loadFiles } = require('./load');
const c = loadFiles(['util', 'world', 'sim', 'ai', 'director'], { CAM: { x: 0, y: 0, z: 2 }, SW: 1000, SH: 600, TS: 16 });
c.run("createWorld({ factions: 2, w: 120, h: 84, villagers: 6, seed: 3 }); DIR.on = true;");
const J = code => JSON.parse(c.run('JSON.stringify(' + code + ')'));

// 1) prioritas
assert.strictEqual(c.run('dirPriority("⚔️ A menyatakan PERANG terhadap B!")'), 3);
assert.strictEqual(c.run('dirPriority("📜 A memasuki Zaman Batu!")'), 2);
assert.strictEqual(c.run('dirPriority("⚔️ A membangun barak pertama")'), 1);

// 2) adegan pengisi bergiliran, peristiwa penting menyela
const first = J('dirUpdate(0.1)');
assert(first && first.kind && first.kind !== 'event', 'filler shot when nothing happens');
c.run('dirUpdate(5); dirOnChron({ t: S.t, text: "⚔️ A menyatakan PERANG terhadap B!", x: 10, y: 12, f: 0 }); dirUpdate(0.1);');
assert.deepStrictEqual(J('{ k: DIR.shot.kind, x: DIR.shot.x, y: DIR.shot.y }'), J('{ k: "event", x: S.factions[0].home.x, y: S.factions[0].home.y + 1 }'), 'war declaration interrupts the filler shot and shows the declaring village');
c.run('dirOnChron({ t: S.t, text: "☀️ Musim Panas tiba", x: -1, y: -1, f: -1 })');
assert.strictEqual(c.run('DIR.queue.length'), 0, 'events without a location do not move the camera');
c.run('dirOnChron({ t: S.t, text: "📜 B memasuki Zaman Batu!", x: 30, y: 30, f: 1 }); dirUpdate(1);');
assert.strictEqual(c.run('DIR.shot.x'), c.run('S.factions[0].home.x'), 'a lower-priority event waits for the current one');
c.run('dirUpdate(15);');
assert.deepStrictEqual(J('{ k: DIR.shot.kind, x: DIR.shot.x }'), { k: 'event', x: 30 }, 'queued event shown next');

// 3) deteksi pertempuran
c.run(`declareWar(S.factions[0], S.factions[1], 'uji');
  const a = S.units.filter(u => u.f === 0 && !u.hidden).slice(0, 3), b = S.units.filter(u => u.f === 1 && !u.hidden).slice(0, 2);
  a.concat(b).forEach((u, k) => { u.x = 40 + k * 0.7; u.y = 40; u.state = 'fight'; });
  rebuildUnitGrid();`);
const bt = J('dirFindBattle()');
assert(bt && Math.abs(bt.x - 41.4) < 2 && Math.abs(bt.y - 40) < 1, 'battle located at the fight: ' + JSON.stringify(bt));
assert(J('makeShot("battle")').text.includes('Pertempuran'), 'battle shot caption');

// 4) adegan desa & pemandangan seluruh dunia
const v = J('(() => { const s = makeShot("village"); return { kind: s.kind, f: s.f, text: dirText(s) }; })()');
assert(v.kind === 'village' && v.text.includes(c.run('S.factions[' + v.f + '].name')), 'village shot caption names the tribe: ' + v.text);
const o = J('makeShot("overview")');
assert(o.z < 1 && o.z >= 0.3, 'overview zooms out to fit the world');

// 5) kamera: mendekat ke sasaran, dan mundur dulu bila sasaran jauh
c.run('CAM.x = 0; CAM.y = 0; CAM.z = 2; DIR.shot = { kind: "event", x: 100, y: 70, z: 2.3, dur: 9, start: DIR.t };');
c.run('dirApplyCamera(0.5)');
const cam = J('CAM');
assert(cam.x > 0 && cam.y > 0, 'camera pans toward the target');
assert(cam.z < 2, 'camera zooms out while travelling far');
c.run('for (let i = 0; i < 200; i++) dirApplyCamera(0.05)');
const near = J('CAM');
assert(Math.abs(near.x - 1600) < 20 && Math.abs(near.z - 2.3) < 0.1, 'camera arrives and settles: ' + JSON.stringify(near));

// 6) sasaran di tepi dunia: batas peta (clampCam) menahan kamera sebelum tepat di atas sasaran.
// Kamera harus tetap mendekat ke zoom adegan, bukan terus mundur sampai zoom paling jauh sambil merayap (tampak bergetar).
for (const [tx, ty] of [[1, 42], [119, 42], [60, 0.5], [2, 83]]) {
  c.run(`CAM.x = 60 * TS; CAM.y = 42 * TS; CAM.z = 1.5; DIR.shot = { kind: "village", x: ${tx}, y: ${ty}, z: 1.7, dur: 99, start: DIR.t };
    for (let i = 0; i < 600; i++) { dirApplyCamera(1 / 60); [CAM.x, CAM.y] = clampCamPos(CAM.x, CAM.y, CAM.z, SW, SH, S.w * TS, S.h * TS); }`);
  const e = J('CAM');
  assert(Math.abs(e.z - 1.7) < 0.05, `edge target (${tx},${ty}) settles at the shot zoom, not zoomed out: ` + JSON.stringify(e));
  const vis = J(`(() => { const hw = SW / 2 / CAM.z, hh = SH / 2 / CAM.z; return Math.abs(${tx} * TS - CAM.x) <= hw && Math.abs(${ty} * TS - CAM.y) <= hh; })()`);
  assert(vis, `edge target (${tx},${ty}) is on screen`);
}
console.log('director OK');
