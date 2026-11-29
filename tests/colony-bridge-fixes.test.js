// Regresi dari file simpanan pengguna (tahun 1 hari 19, peta kepulauan):
// - ekspedisi gagal berulang ke pulau hutan ("tidak menemukan tanah lapang");
// - koloni kedua didirikan berdempetan di pulau yang sama;
// - jembatan "mulai dibangun" berkali-kali di titik yang tak terjangkau tukang.
const assert = require('assert'); const { loadFiles } = require('./load');
const c = loadFiles(['util', 'world', 'sim', 'ai']);
c.run(`createWorld({ factions: 3, w: 160, h: 110, villagers: 8, seed: 5, map: 'kepulauan' });
  globalThis.F = S.factions[0]; F.m = factionMetrics(F);
  // pulau kosong terbesar
  const used = new Set(S.factions.map(f => regionAt(f.home.x, f.home.y)));
  globalThis.ISLE = S.regionSize.map((n, r) => [n, r]).filter(([n, r]) => !used.has(r)).sort((a, b) => b[0] - a[0])[0][1];
  // pantai pulau itu, lalu tutup semua tanah lapang di sekitarnya dengan pohon (pulau hutan)
  globalThis.LAND = null;
  for (let i = 0; i < S.w * S.h && !LAND; i++) { if (S.region[i] !== ISLE || S.block[i] >= 0) continue; const x = i % S.w, y = (i / S.w) | 0;
    for (let d = 0; d < 4; d++) if (S.terrain[tI(x + DX8[d], y + DY8[d])] <= T_SHAL) { LAND = [x, y]; break; } }
  for (let y = LAND[1] - 14; y <= LAND[1] + 14; y++) for (let x = LAND[0] - 14; x <= LAND[0] + 14; x++)
    if (inB(x, y) && S.region[tI(x, y)] === ISLE && S.block[tI(x, y)] < 0 && x % 3 !== 0 && y % 3 !== 0 && !(x === LAND[0] && y === LAND[1])) addRes('pohon', x, y, 0); // hutan rapat bercelah`);

// 1) pulau hutan: tempat desa bisa dibuka dengan menebang pohon
const spot = JSON.parse(c.run('JSON.stringify(findColonySpot(F, LAND, ISLE))'));
assert(spot, 'a village spot can be cleared on a forested island');
c.run(`globalThis.IDS = S.units.filter(u => u.f === F.id && u.type === 'warga').slice(0, 4).map(u => u.id);
  colonyLanded(F, { land: LAND, region: ISLE }, IDS);`);
assert(c.run("S.buildings.some(b => b.f === F.id && b.type === 'balai' && !b.done && regionAt(b.x + 1, b.y + 1) === ISLE)"), 'colony site placed after clearing the forest');
assert(c.run("S.log.some(e => /membuka hutan|desa baru/.test(e.text))"), 'chronicled');
// warga yang mendarat harus bisa berjalan ke situs desa (bukan lahan terkurung hutan)
assert(c.run("(() => { const b = S.buildings.find(b => b.f === F.id && b.type === 'balai' && !b.done && regionAt(b.x + 1, b.y + 1) === ISLE); const t = findFreeNear(LAND[0], LAND[1], F.id); return !!findPath(Math.floor(t[0]), Math.floor(t[1]), goalAdj(b.x, b.y, b.w, b.h, false), b.x, b.y, F.id, false, 9000); })()"), 'colonists can walk to the new village site');

// 2) pulau yang sudah punya balai sendiri tidak dijadikan sasaran koloni lagi
c.run(`F.m = factionMetrics(F); let ds = null;
  for (let r = 3; r < 40 && !ds; r++) for (let k = 0; k < 64 && !ds; k++) { const x = Math.floor(F.home.x + Math.cos(k / 64 * 6.283) * r), y = Math.floor(F.home.y + Math.sin(k / 64 * 6.283) * r);
    if (regionAt(x, y) === regionAt(F.home.x, F.home.y) && canPlace('dermaga', x, y, F.id, 1) && dockOk(x, y, BT.dermaga)) ds = [x, y]; }
  placeBuilding(F, 'dermaga', ds[0], ds[1], true); F.m = factionMetrics(F);`);
assert(c.run('F.m.docks.length > 0 && !!dockWater(F.m.docks[0])'), 'precondition: a working coastal dock');
const tg = JSON.parse(c.run('JSON.stringify(findColonyTarget(F, factionMetrics(F)))'));
assert(tg, 'precondition: other islands are still valid colony targets');
assert.notStrictEqual(tg.region, c.run('ISLE'), 'no second colony on an island the tribe already settled');

// 3) kegagalan diingat: pulau tanpa tempat desa tidak dituju berulang-ulang
c.run(`globalThis.G = S.factions[1]; colonyLanded(G, { land: [1, 1], region: 9999 }, []);`);
assert(c.run('G.badIsle && G.badIsle[9999] > S.t + DAY'), 'failed island remembered for days');

// 4) jembatan: titik awal harus dekat bangunan sendiri di daratan rumah; titik yang gagal diingat
c.run(`globalThis.H = S.factions[2]; H.m = factionMetrics(H);
  globalThis.FAKE = { tiles: [tI(1, 1)], i: 1, site: 987654321, key: '1,1' };
  H.bridgePlan = FAKE; planBridges(H, H.m);`); // situs hilang (dibatalkan karena tak terjangkau)
assert(c.run("H.bridgePlan === null && H.badBridge && H.badBridge['1,1'] > S.t"), 'cancelled bridge spot remembered');
assert(c.run('bridgeStartOk(H, Math.floor(H.home.x) + 3, Math.floor(H.home.y))'), 'start next to the village is fine');
assert(!c.run('bridgeStartOk(H, Math.floor(H.home.x) + 60, Math.floor(H.home.y) + 40)'), 'start far from any own building is rejected');
console.log('colony-bridge-fixes OK');
