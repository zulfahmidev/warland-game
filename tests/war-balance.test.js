// Perang yang adil: pertahanan bisa ditembus, pengepungan, AI menyerang saat cukup kuat. Skenario kecil & ringan.
const assert = require('assert'); const { loadFiles } = require('./load');
const files = ['util', 'world', 'sim', 'ai'];
const mk = () => { const c = loadFiles(files); c.run("createWorld({ factions: 2, w: 120, h: 84, villagers: 6, seed: 3 }); globalThis.A = S.factions[0]; globalThis.B = S.factions[1]; declareWar(A, B, 'uji');"); return c; };

// 1) baju besi bangunan berupa persentase (maks 50%), bukan potongan tetap
{
  const c = mk();
  c.run("globalThis.FORT = placeBuilding(B, 'benteng', Math.floor(B.home.x) + 5, Math.floor(B.home.y) - 6, true); FORT.hp = 1000; dealDamage(FORT, 10, null);");
  assert(c.run('1000 - FORT.hp >= 5'), 'armoured building still takes at least half damage: ' + c.run('1000 - FORT.hp'));
}
// 2) perbaikan berhenti saat bangunan sedang diserang
{
  const c = mk();
  c.run(`globalThis.H = S.buildings.find(b => b.f === B.id && b.type === 'balai'); H.hp = 500; A.res.wood = 999;
    globalThis.W = S.units.find(u => u.f === B.id && u.type === 'warga'); W.x = H.x - 0.5; W.y = H.y + 1; setTask(W, 'build', H);
    for (let i = 0; i < 20; i++) { H.lastHit = S.t; simTick(0.1); }`);
  assert(c.run('H.hp <= 500'), 'no repair while under attack: ' + c.run('H.hp'));
}
// 3) pendobrak: tidak menyerang unit, sangat kuat melawan tembok
{
  const c = mk();
  assert(c.run("UT.pendobrak && UT.pendobrak.siege && UT.pendobrak.mil"), 'siege unit type');
  c.run(`globalThis.R = spawnUnit(A, 'pendobrak', B.home.x + 6, B.home.y);
    globalThis.E = S.units.find(u => u.f === B.id && !u.hidden); E.x = R.x + 1; E.y = R.y; rebuildUnitGrid();`);
  assert.strictEqual(c.run('nearestHostile(R, 6, true)'), null, 'ram ignores units');
  c.run("globalThis.WL = placeBuilding(B, 'tembok', Math.floor(R.x) + 1, Math.floor(R.y) + 2, true); const hp0 = WL.hp; R.cd = 0; attack(R, WL); globalThis.DMG = hp0 - WL.hp;");
  assert(c.run('DMG >= 40'), 'ram hits walls hard: ' + c.run('DMG'));
}
// 4) AI tidak menyerang bergelombang kecil ke pertahanan kuat; menyerang setelah cukup kuat
{
  const c = mk();
  c.run(`A.campaignCD = 0; A.pers.agg = 0.9; B.age = 1;
    for (let k = 0; k < 4; k++) placeBuilding(B, 'menara', Math.floor(B.home.x) - 4 + k * 3, Math.floor(B.home.y) - 5, true);
    for (let k = 0; k < 10; k++) spawnUnit(B, 'prajurit', B.home.x + (k % 3), B.home.y + 3);
    for (let k = 0; k < 6; k++) spawnUnit(A, 'prajurit', A.home.x + (k % 3), A.home.y + 3);
    updateCampaign(A, factionMetrics(A));`);
  assert.strictEqual(c.run('A.campaign'), null, 'no suicidal small attack on a strong defence');
  c.run(`for (let k = 0; k < 30; k++) spawnUnit(A, 'prajurit', A.home.x + (k % 5), A.home.y + 4);
    A.campaignCD = 0; updateCampaign(A, factionMetrics(A));`);
  assert(c.run('A.campaign && A.campaign.units.length > 8'), 'attacks once strong, with an army bigger than 8');
  // bala bantuan: prajurit baru di rumah menyusul kampanye yang sedang berjalan
  c.run(`A.campaign.state = 'march'; const n0 = A.campaign.units.length; globalThis.N0 = n0;
    for (let k = 0; k < 3; k++) spawnUnit(A, 'prajurit', A.home.x, A.home.y + 2);
    for (let i = 0; i < 3; i++) updateCampaign(A, factionMetrics(A));`);
  assert(c.run('A.campaign && A.campaign.units.length > N0'), 'reinforcements join the campaign');
}
console.log('war-balance OK');
