'use strict';
// ===================== UI PENONTON & LOOP UTAMA =====================
const $ = id => document.getElementById(id);
let speed = 2, paused = false, chronDirty = true, lastUI = 0, realSpeed = 0;
const SPEEDS = [1, 2, 4, 8, 16];
// peristiwa besar juga muncul sebagai notifikasi singkat di tengah atas
const TOAST_RE = /perang|berdamai|persekutuan|memasuki zaman|ditaklukkan|musnah dari dunia|gugur|menyelesaikan (benteng|monumen)|pengembara baru/i;
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
function onChronicle() {
  chronDirty = true;
  if (!S || S.trial) return;
  const e = S.log[S.log.length - 1];
  if (DIR.on) { dirOnChron(e); return; } // mode sinema: kamera yang mendatangi, bukan notifikasi
  if (e && TOAST_RE.test(e.text)) toast(e);
}
function toast(e) {
  const box = $('toasts'), el = document.createElement('div'), f = e.f >= 0 ? S.factions[e.f] : null;
  el.className = 'toast'; el.textContent = e.text;
  if (f) el.style.borderLeftColor = f.color;
  if (e.x >= 0) { el.title = 'Klik untuk melihat lokasinya'; el.onclick = () => { jumpTo(e.x, e.y); el.remove(); }; }
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, 5500);
}

// ---------- Teks status unit ----------
const RES_NAME = { food: 'makanan', wood: 'kayu', stone: 'batu', gold: 'emas' };
function taskText(u) {
  const t = u.tgt;
  switch (u.state) {
    case 'idle': return UT[u.type].transport ? 'Berlabuh di dermaga' : UT[u.type].naval ? 'Berlabuh, mencari tangkapan' : 'Menunggu tugas';
    case 'toShip': return 'Menuju kapal untuk berlayar';
    case 'aboard': return 'Berlayar di kapal';
    case 'load': return `Menunggu penumpang di dermaga (${u.cargo.length} naik)`;
    case 'sail': return u.mission && u.mission.kind === 'invade' ? 'Mengangkut pasukan menyerbu lewat laut' : u.mission && u.mission.kind === 'evac' ? 'Membawa pulang pasukan' : 'Berlayar menuju pulau seberang';
    case 'unload': return 'Menurunkan penumpang';
    case 'return': return 'Pulang ke dermaga';
    case 'repair': return 'Kembali ke dermaga untuk diperbaiki';
    case 'wander': return u.type === 'anak' ? 'Bermain di sekitar desa' : 'Berjalan-jalan';
    case 'toRes': return t && t.res ? `Menuju ${RES_DEF[t.res].name.toLowerCase()}` : 'Mencari sumber daya';
    case 'harvest': return t ? ({ pohon: 'Menebang pohon', batu: 'Menambang batu', emas: 'Menambang emas', semak: 'Memetik buah beri', ikan: 'Memancing ikan', bangkai: 'Mengolah hasil buruan', kawanan: 'Menjala kawanan ikan', mutiara: 'Menyelam mencari mutiara' })[t.res] || 'Mengumpulkan' : 'Mengumpulkan';
    case 'toDrop': return UT[u.type].naval ? `Berlayar pulang ke dermaga membawa ${RES_NAME[u.ctype] || 'muatan'}` : `Mengantar ${RES_NAME[u.ctype] || 'barang'} ke gudang`;
    case 'toBuild': return t ? `Menuju lokasi ${BT[t.type].name}` : 'Menuju lokasi pembangunan';
    case 'build': return t ? (t.done ? `Memperbaiki ${BT[t.type].name}` : `Membangun ${BT[t.type].name}`) : 'Membangun';
    case 'toFarm': return 'Menuju ladang';
    case 'farm': return 'Bertani di ladang';
    case 'hunt': return 'Berburu rusa';
    case 'toEat': return 'Pergi makan';
    case 'toSleep': return 'Pulang untuk tidur';
    case 'sleep': return u.hidden ? 'Tidur di rumah' : 'Tidur di luar';
    case 'flee': return 'Mengungsi dari musuh!';
    case 'hide': return 'Berlindung di dalam bangunan';
    case 'fight': return 'Melawan musuh!';
    case 'engage': return t ? (t.kind === 'bld' ? `Menyerang ${BT[t.type].name} ${S.factions[t.f].name}` : `Bertempur melawan ${UT[t.type].name} ${t.f >= 0 ? S.factions[t.f].name : ''}`) : 'Bertempur';
    case 'retreat': return 'Mundur untuk memulihkan diri';
    case 'rally': return 'Berkumpul untuk penyerangan';
    case 'march': { const f = S.factions[u.f]; return f.campaign ? `Berbaris menyerbu ${S.factions[f.campaign.g].name}` : 'Berbaris'; }
    case 'defend': return 'Bergegas mempertahankan desa';
    case 'guard': return u.type === 'kepala' ? 'Memimpin dari balai desa' : 'Berjaga';
    case 'patrol': return 'Berpatroli';
  }
  return u.state;
}
const JOB_NAME = { food: 'Pencari pangan', wood: 'Penebang kayu', stone: 'Penambang batu', gold: 'Penambang emas', build: 'Tukang bangunan' };
function persLabel(p) {
  const out = [];
  if (p.agg > 0.7) out.push('Agresif'); else if (p.agg < 0.4) out.push('Cinta damai');
  if (p.def > 0.75) out.push('Defensif');
  if (p.exp > 0.75) out.push('Ekspansif');
  if (p.ind > 0.75) out.push('Pekerja keras');
  return out.join(' · ') || 'Seimbang';
}

// ---------- Panel ----------
function fmt(n) { n = Math.floor(n); return n >= 10000 ? (n / 1000).toFixed(0) + 'rb' : n >= 1000 ? (n / 1000).toFixed(1) + 'rb' : String(n); }
function updateTop() {
  const h = hourOf(), hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  const wIcon = { cerah: isNight() ? '🌙' : '☀️', hujan: '🌧️', salju: '🌨️' }[S.weather.type];
  const compact = SW < 600, clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  $('tTime').textContent = compact ? `Th${yearNum()} H${dayNum()} ${SEASON_ICON[seasonIdx()]} ${clock} ${wIcon}` : `Tahun ${yearNum()} · Hari ${dayNum()} · ${SEASON_ICON[seasonIdx()]} ${SEASONS[seasonIdx()]} · ${clock} ${wIcon}`;
  const lag = !paused && realSpeed > 0 && realSpeed < speed * 0.85; // komputer tidak sanggup secepat pilihan
  const people = S.units.filter(u => u.f >= 0 && !UT[u.type].naval).length, tribes = S.factions.filter(f => f.alive).length;
  $('tPop').innerHTML = `${compact ? `👥 ${people} · 🏘️ ${tribes}` : `👥 ${people} jiwa · 🏘️ ${tribes} suku`}${lag ? ` · <span class="warnsp" title="Komputer tidak sanggup secepat ${speed}×">⚠️ ${compact ? '' : 'aktual '}${realSpeed.toFixed(1)}×</span>` : ''}`;
}
function updateFactions() {
  const fs = S.factions.slice().sort((a, b) => (b.alive - a.alive) || ((b.pop || 0) - (a.pop || 0)));
  $('facList').innerHTML = fs.map(f => {
    if (!f.alive) return `<div class="fc dead"><div class="fh"><span class="sw" style="background:${f.color}"></span><b>${f.name}</b></div><div class="mode">💀 Telah musnah · puncak ${f.stats.maxPop} jiwa</div></div>`;
    const m = f.m || { sold: [], pop: 0 };
    const wars = S.factions.filter(g => g.alive && f.war[g.id]), allies = S.factions.filter(g => g.alive && f.allies[g.id]);
    const rel = (wars.length ? wars.map(g => `<span class="tag war" style="border-color:${g.color}">⚔️ ${g.name}</span>`).join('') : '') + (allies.length ? allies.map(g => `<span class="tag ally" style="border-color:${g.color}">🤝 ${g.name}</span>`).join('') : '');
    const res = AGES[f.age + 1] && f.research ? `<div class="bar"><i style="width:${(1 - f.research.t / f.research.total) * 100}%"></i></div>` : '';
    return `<div class="fc${VIEW.focusF === f.id ? ' on' : ''}" onclick="focusFaction(${f.id})">
      <div class="fh"><span class="sw" style="background:${f.color}"></span><b>${f.name}${S.topPower === f.id ? ' <span title="Kekuatan terbesar di dunia">👑</span>' : ''}</b><span class="age">${AGES[f.age].name}</span></div>
      <div class="mode">${f.mode}</div>${res}
      <div class="st"><span title="Penduduk / kapasitas rumah">👥 ${f.pop || 0}/${f.popCap}</span> · <span title="Pasukan">⚔️ ${m.sold.length}</span> · <span title="Bangunan (tanpa tembok)">🏠 ${S.buildings.filter(b => b.f === f.id && !BT[b.type].wall).length}</span> · <span title="Luas wilayah (petak)">🗺️ ${f.area || 0}</span>${m.boats && m.boats.length ? ` · <span title="Kapal">⛵ ${m.boats.length}</span>` : ''}</div>
      <div class="rs"><span title="Makanan">🍖${fmt(f.res.food)}</span> <span title="Kayu">🪵${fmt(f.res.wood)}</span> <span title="Batu">🪨${fmt(f.res.stone)}</span> <span title="Emas">🪙${fmt(f.res.gold)}</span></div>
      ${rel ? `<div class="rel">${rel}</div>` : ''}
      <div class="pers">${persLabel(f.pers)}</div></div>`;
  }).join('');
}
function updateChron() {
  if (!chronDirty) return;
  chronDirty = false;
  const items = S.log.slice(-80).reverse();
  $('chron').innerHTML = items.map((e, k) => {
    const f = e.f >= 0 ? S.factions[e.f] : null;
    return `<div class="ev${e.x >= 0 ? ' link' : ''}" ${e.x >= 0 ? `onclick="jumpTo(${e.x},${e.y})"` : ''} style="border-left-color:${f ? f.color : '#666'}"><span class="d">H${Math.floor(e.t / DAY) + 1}</span> ${e.text}</div>`;
  }).join('');
}
function updateInspector() {
  const el = $('insp'), s = VIEW.sel;
  if (!s || s.dead || (s.kind === 'unit' && !S.byId.has(s.id)) || (s.kind === 'bld' && !S.byId.has(s.id)) || (s.kind === 'res' && s.dead)) {
    if (s && s.kind === 'unit' && s.dead && !el.classList.contains('hidden')) el.innerHTML = `<div class="ih"><b>${s.name || UT[s.type].name}</b> telah tiada. 🕯️</div><button onclick="selectObj(null)">Tutup</button>`;
    else { el.classList.add('hidden'); VIEW.sel = null; VIEW.follow = false; }
    return;
  }
  el.classList.remove('hidden');
  if (s.kind === 'unit') {
    const f = s.f >= 0 ? S.factions[s.f] : null, U = UT[s.type];
    const role = s.type === 'warga' && s.job ? JOB_NAME[s.job] : U.name;
    const ageDays = ((S.t - s.born) / DAY).toFixed(1);
    el.innerHTML = `<div class="ihead"><canvas id="insSpr" width="48" height="48"></canvas><div>
      <b>${s.name || U.name}</b> ${s.f >= 0 ? `<span class="muted">${s.female ? '♀' : '♂'} · hidup ${ageDays} hari</span>` : ''}<br>
      ${f ? `<span style="color:${f.color}">■</span> ${f.name} · ` : ''}<b>${role}</b>${s.type === 'kepala' ? ' 👑' : ''}</div></div>
      <div class="task">📌 ${taskText(s)}</div>
      <div class="bars"><span>❤️</span><div class="bar"><i style="width:${s.hp / s.maxhp * 100}%;background:#5fd36e"></i></div>${s.f >= 0 && !U.naval ? `<span>🍖</span><div class="bar"><i style="width:${s.hunger}%;background:#e8a040"></i></div>` : ''}</div>
      <div class="muted small">${s.carry > 0 ? `Membawa ${Math.floor(s.carry)} ${RES_ICON[s.ctype]} · ` : ''}${U.dmg ? `⚔️ ${U.dmg} · 🛡️ ${U.armor}` : ''}${s.kills ? ` · 🏆 ${s.kills} kemenangan` : ''}</div>
      <div class="acts"><button onclick="toggleFollow()">${VIEW.follow ? '⏹ Berhenti ikuti' : '🎥 Ikuti'}</button><button onclick="selectObj(null)">✖</button></div>`;
    const c = $('insSpr'), x = c.getContext('2d'), spr = unitSprite(s.type, f ? f.color : '#888', s.v, false);
    x.imageSmoothingEnabled = false; x.clearRect(0, 0, 48, 48);
    const sc = Math.floor(40 / Math.max(spr.width, spr.height));
    x.drawImage(spr, (48 - spr.width * sc) / 2, (48 - spr.height * sc) / 2, spr.width * sc, spr.height * sc);
  } else if (s.kind === 'bld') {
    const f = S.factions[s.f], D = BT[s.type];
    let extra = '';
    if (!s.done) extra = `🏗️ Sedang dibangun ${Math.floor(s.prog / D.time * 100)}%`;
    else if (s.queue.length) extra = `🎖️ Melatih: ${s.queue.map(q => UT[q.type].name).join(', ')}`;
    else if (D.farm) { const w = s.worker && S.byId.get(s.worker); extra = w ? `👩‍🌾 Digarap oleh ${w.name}` : seasonIdx() === 3 ? '❄️ Tidak bisa ditanami saat musim dingin' : 'Belum ada petani'; }
    else if (D.pop) { const n = S.units.filter(u => u.home === s.id).length; extra = `🛏️ ${n} penghuni`; }
    if (D.shoot) extra += (extra ? ' · ' : '') + `🏹 Menembak musuh dalam jarak ${D.shoot.r} petak`;
    el.innerHTML = `<div class="ih"><span style="color:${f.color}">■</span> <b>${D.name}${s.stone ? ' (batu)' : ''}</b> · ${f.name}</div>
      <div class="bars"><span>🧱</span><div class="bar"><i style="width:${s.hp / s.maxhp * 100}%;background:#5fd36e"></i></div><span class="small">${Math.floor(s.hp)}/${s.maxhp}</span></div>
      <div class="muted small">${extra}</div><div class="acts"><button onclick="selectObj(null)">✖</button></div>`;
  } else {
    el.innerHTML = `<div class="ih"><b>${RES_DEF[s.res].name}</b> · tersisa ${Math.floor(s.amt)} ${RES_ICON[s.rtype]}</div><div class="muted small">${s.claims} pekerja sedang memanfaatkan</div><div class="acts"><button onclick="selectObj(null)">✖</button></div>`;
  }
}
function focusFaction(id) { const f = S.factions[id]; VIEW.focusF = id; VIEW.follow = false; CAM.x = f.home.x * TS; CAM.y = f.home.y * TS; updateFactions(); }
function jumpTo(x, y) { VIEW.follow = false; CAM.x = x * TS; CAM.y = y * TS; if (CAM.z < 1.5) CAM.z = 2; }
function selectObj(o) { VIEW.sel = o; if (!o) VIEW.follow = false; updateInspector(); }
function toggleFollow() { VIEW.follow = !VIEW.follow; updateInspector(); }

// ---------- Kontrol kecepatan ----------
function setSpeed(s) { speed = s; paused = false; syncSpeed(); }
function togglePause() { paused = !paused; syncSpeed(); }
function syncSpeed() {
  spMeasureT = 0; spMeasureSim = 0; realSpeed = 0; // ukur ulang kecepatan nyata setelah jeda/ganti kecepatan
  $('bPause').textContent = paused ? '▶' : '⏸';
  document.querySelectorAll('[data-sp]').forEach(b => b.classList.toggle('on', !paused && +b.dataset.sp === speed));
  $('pausedBadge').classList.toggle('hidden', !(S && paused && !menuOpen()));
}

// ---------- Input ----------
let drag = null;
function screenToWorld(sx, sy) { return [(sx - SW / 2) / CAM.z + CAM.x, (sy - SH / 2) / CAM.z + CAM.y]; }
cv.addEventListener('pointerdown', e => { if (DIR.on) { showCineHint(2500); return; } drag = { x: e.clientX, y: e.clientY, cx: CAM.x, cy: CAM.y, moved: false }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) > 6) { drag.moved = true; VIEW.follow = false; }
  if (drag.moved) {
    const wx = drag.cx - dx / CAM.z, wy = drag.cy - dy / CAM.z;
    CAM.x = wx; CAM.y = wy; clampCam();
    if (CAM.x !== wx) { drag.cx = CAM.x; drag.x = e.clientX; } // tertahan di tepi → arah balik langsung bergerak
    if (CAM.y !== wy) { drag.cy = CAM.y; drag.y = e.clientY; }
  }
});
cv.addEventListener('pointerup', e => {
  if (drag && !drag.moved && S) pickAt(e.clientX, e.clientY);
  drag = null;
});
cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (!S || DIR.on) return;
  const [bx, by] = screenToWorld(e.clientX, e.clientY);
  CAM.z = clamp(CAM.z * Math.exp(-e.deltaY * 0.0015), 0.3, 6);
  const [ax, ay] = screenToWorld(e.clientX, e.clientY);
  CAM.x += bx - ax; CAM.y += by - ay; clampCam();
}, { passive: false });
function clampCam() {
  if (!S) return;
  const hud = !DIR.on && !document.body.classList.contains('nogui'), mobile = SW <= 600; // tanpa panel: tidak perlu ruang tambahan di tepi
  const padX = !hud || mobile ? 0 : 300, padY = !hud ? 0 : mobile ? SH * 0.3 : $('top').offsetHeight + 10; // panel samping / bar atas / panel bawah HP
  [CAM.x, CAM.y] = clampCamPos(CAM.x, CAM.y, CAM.z, SW, SH, S.w * TS, S.h * TS, padX, padY);
}
function pickAt(sx, sy) {
  const [wx, wy] = screenToWorld(sx, sy);
  let best = null, bd = (10 / Math.max(1, CAM.z * 0.6)) ** 2 + 30;
  for (const u of S.units) {
    if (u.hidden || u.dead) continue;
    const d = dist2(u.x * TS, u.y * TS - 5, wx, wy);
    if (d < bd) { bd = d; best = u; }
  }
  if (!best) {
    const tx = Math.floor(wx / TS), ty = Math.floor(wy / TS);
    for (const b of S.buildings) { const ex = (BLD_EXTRA[b.type] || 0) / TS; if (wx / TS >= b.x && wx / TS < b.x + b.w && wy / TS >= b.y - ex && wy / TS < b.y + b.h) { best = b; break; } }
    if (!best && inB(tx, ty)) { const id = S.block[tI(tx, ty)]; const e = id >= 0 ? S.byId.get(id) : null; if (e && e.kind === 'res') best = e; else best = S.resources.find(r => r.res === 'bangkai' && r.x === tx && r.y === ty) || null; }
  }
  selectObj(best);
}
const keys = {};
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k !== 'escape' && ['INPUT', 'SELECT'].includes(e.target.tagName)) return;
  if (k === 'escape') {
    if (!$('modal').classList.contains('hidden')) closeModal();
    else if (DIR.on) exitCine();
    else if (menuOpen()) { if (menuView !== 'main') openMenu('main'); else closeMenu(); }
    else if (VIEW.sel) selectObj(null);
    else openMenu();
    return;
  }
  if (k === 'm') { toggleMute(); return; }
  if (DIR.on) { if (k === 'c') exitCine(); else if (k === ' ') { e.preventDefault(); togglePause(); } return; } // sinema: hanya keluar, suara & jeda
  if (k === 'c' && S && !menuOpen() && $('modal').classList.contains('hidden')) { toggleCine(); return; }
  if (k === 'h' && S && !menuOpen()) { document.body.classList.toggle('nogui'); return; }
  if (!S || menuOpen() || !$('modal').classList.contains('hidden')) return; // kontrol game hanya saat menonton
  keys[k] = true;
  if (k === ' ') { e.preventDefault(); togglePause(); }
  else if (k >= '1' && k <= '5') setSpeed(SPEEDS[+k - 1]);
  else if (k === 'f' && VIEW.sel && VIEW.sel.kind === 'unit') toggleFollow();
  else if (k === '+' || k === '=') CAM.z = clamp(CAM.z * 1.2, 0.3, 6);
  else if (k === '-') CAM.z = clamp(CAM.z / 1.2, 0.3, 6);
  else if (k === 't') { VIEW.showTerr = !VIEW.showTerr; syncToggles(); }
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
(function () {
  let down = false;
  const go = e => { if (!S) return; const r = mini.getBoundingClientRect(); CAM.x = (e.clientX - r.left) / r.width * S.w * TS; CAM.y = (e.clientY - r.top) / r.height * S.h * TS; VIEW.follow = false; };
  mini.addEventListener('pointerdown', e => { down = true; mini.setPointerCapture(e.pointerId); go(e); });
  mini.addEventListener('pointermove', e => { if (down) go(e); });
  mini.addEventListener('pointerup', () => { down = false; });
})();
function syncToggles() { $('bTerr').classList.toggle('on', VIEW.showTerr); $('bLbl').classList.toggle('on', VIEW.showLabels); syncSoundBtn(); }
function togglePanel(id) { $(id).classList.toggle('collapsed'); }

// ---------- Modal ----------
function showModal(html) { $('modalBody').innerHTML = '<button class="x" onclick="closeModal()">✕</button>' + html; $('modal').classList.remove('hidden'); syncInert(); }
function closeModal() { $('modal').classList.add('hidden'); pendingSave = null; syncInert(); }
// elemen di belakang menu/modal tidak boleh menerima fokus atau klik (mis. tombol kecepatan yang masih terfokus)
function syncInert() {
  const modal = !$('modal').classList.contains('hidden'), menu = menuOpen();
  for (const id of ['top', 'left', 'right', 'br', 'insp', 'toasts', 'pausedBadge']) $(id).inert = menu || modal;
  $('menu').inert = modal;
  if ((menu || modal) && document.activeElement && !$(modal ? 'modal' : 'menu').contains(document.activeElement)) document.activeElement.blur();
}
// ---------- Menu utama / menu jeda ----------
let menuView = null, menuWasPaused = false;
const menuOpen = () => !$('menu').classList.contains('hidden');
function openMenu(view = 'main') {
  if (!menuOpen()) { menuWasPaused = paused; if (S) paused = true; }
  menuView = view;
  renderMenu();
  $('menu').classList.remove('hidden');
  $('menu').classList.toggle('fresh', !S); // tanpa dunia: latar penuh; dengan dunia: dunia terlihat samar di belakang
  syncSpeed(); syncInert();
  const first = $('menuBody').querySelector('.mbtn.primary, .mbtn, .btn'); if (first) first.focus({ preventScroll: true }); // Enter = pilihan utama
}
function closeMenu(resume) {
  if (!S) return; // belum ada dunia → menu utama tetap
  $('menu').classList.add('hidden'); menuView = null;
  paused = resume ? false : menuWasPaused;
  syncSpeed(); syncInert();
}
const mbtn = (ic, label, sub, on, primary) => `<button class="mbtn${primary ? ' primary' : ''}" onclick="${on}"><span class="ic">${ic}</span><span>${label}<small>${sub}</small></span></button>`;
function renderMenu() {
  const el = $('menuBody'), back = '<button class="mback" onclick="openMenu(\'main\')">← Kembali</button>';
  el.classList.toggle('wide', menuView === 'help' || menuView === 'cloud');
  if (menuView === 'akun') { el.innerHTML = cloudAuthView(back); return; }
  if (menuView === 'cloud') { el.innerHTML = cloudListView(back); return; }
  if (menuView === 'new') {
    el.innerHTML = `${back}<h2 style="margin:0 0 6px">🌱 Dunia Baru</h2><p class="muted" style="margin:0">Atur dunianya, lalu tonton sejarahnya berjalan sendiri.</p>
      <div class="form">
        <label>Jumlah suku <select id="oF">${[2, 3, 4, 5, 6, 7, 8].map(n => `<option ${n === 5 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Bentuk dunia <select id="oM"><option value="acak" selected>Acak</option>${MAP_TYPES.map(t => `<option value="${t}">${MAP_NAME[t]}</option>`).join('')}</select></label>
        <label>Ukuran dunia <select id="oS"><option value="120x84">Kecil</option><option value="160x110" selected>Sedang</option><option value="210x140">Besar</option></select></label>
        <label>Warga awal <select id="oV">${[6, 8, 10, 12].map(n => `<option ${n === 8 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Seed <input id="oSeed" inputmode="numeric" value="${Math.floor(Math.random() * 1e6)}"></label>
      </div>
      ${S ? `<p class="muted small">⚠️ Dunia yang sedang berjalan akan diganti. Simpan dulu (ke file${CLOUD.user ? ' atau akun' : ''}) kalau ingin melanjutkannya nanti.</p>` : ''}
      <button class="btn" onclick="startFromMenu()">🌍 Ciptakan & Tonton</button>`;
    return;
  }
  if (menuView === 'help') {
    el.innerHTML = `${back}<h2 style="margin:0 0 8px">❔ Cara Menonton</h2>
      <p>Kamu adalah <b>pengamat</b>. Setiap suku dikendalikan oleh AI: mereka mengumpulkan makanan, kayu, batu & emas, membangun desa, memasuki zaman baru, berdiplomasi, bersekutu, dan berperang memperebutkan wilayah.</p>
      <ul class="help">
        <li>🧠 <b>Otak suku</b> menilai kebutuhan (pangan, rumah, pertahanan, militer) sesuai kepribadiannya (agresif, defensif, ekspansif, pekerja keras).</li>
        <li>🧍 <b>Setiap warga</b> punya nama, rasa lapar, jadwal tidur, pekerjaan, dan akan mengungsi bila diserang.</li>
        <li>🌸☀️🍂❄️ <b>Musim</b>: ladang berhenti di musim dingin — suku yang tidak menimbun makanan akan kelaparan.</li>
        <li>⚔️ <b>Perang</b>: pasukan berkumpul, berbaris, menjebol tembok, dan mundur bila kalah. Suku yang kehilangan segalanya ditaklukkan.</li>
        <li>🏕️ Kadang <b>suku pengembara baru</b> datang mengisi tanah kosong.</li>
        <li>🔊 <b>Suara</b> mengikuti apa yang terlihat di layar — makin dekat zoom, makin jelas.</li>
      </ul>
      <h3>Kontrol</h3>
      <ul class="help"><li>Seret = geser peta · Scroll = zoom · Klik karakter/bangunan = lihat detail</li>
      <li><b>Esc</b> menu · <b>Spasi</b> jeda · <b>1–5</b> kecepatan · <b>F</b> ikuti karakter · <b>T</b> wilayah · <b>M</b> suara · <b>WASD</b> geser</li>
      <li>🎬 <b>C</b> mode sinema — kamera bergerak sendiri ke kejadian menarik, layar penuh tanpa panel, kronik tampil seperti teks film · <b>H</b> sembunyikan panel</li>
      <li>Klik kartu suku untuk melompat ke desanya; klik kronik atau notifikasi untuk melihat lokasi kejadian.</li>
      <li>Dunia tersimpan hanya saat kamu menekan <b>Simpan ke File</b>${CLOUD.avail ? ' atau <b>Simpan ke Akun</b>' : ''} di menu ini — tidak ada simpan otomatis.</li></ul>`;
    return;
  }
  const alive = S ? S.factions.filter(f => f.alive).length : 0;
  el.innerHTML = `<h1 class="mtitle">🌍 Dunia Suku</h1><p class="msub">Simulasi peradaban yang hidup sendiri — kamu menontonnya.</p>
    ${S ? `<div class="mstate">Dunia ${MAP_NAME[S.mapType] || ''} · Tahun ${yearNum()} · Hari ${dayNum()} · ${alive} suku · ${S.units.filter(u => u.f >= 0).length} jiwa</div>` : ''}
    <div class="mlist">
      ${S ? mbtn('▶', 'Lanjutkan', 'Kembali ke dunia yang sedang berjalan', 'closeMenu()', true) : ''}
      ${mbtn('🌱', 'Dunia Baru', 'Ciptakan dunia dengan pengaturanmu', "openMenu('new')", !S)}
      ${cloudMenuButtons()}
      ${mbtn('📂', 'Muat dari File', 'Lanjutkan dunia yang pernah kamu simpan', "$('fileIn').click()")}
      ${S ? mbtn('💾', 'Simpan ke File', 'Unduh dunia ini sebagai file .json', 'downloadWorld()') : ''}
      ${mbtn('❔', 'Cara Menonton', 'Apa yang terjadi & kontrolnya', "openMenu('help')")}
    </div>
    <div class="mfoot">${cloudFoot()}${S && !TOUCH ? ' · Esc untuk kembali' : ''}</div>`;
}
function startFromMenu() {
  const [w, h] = $('oS').value.split('x').map(Number);
  const seed = +$('oSeed').value || Math.floor(Math.random() * 1e6), mv = $('oM').value;
  startWorld({ factions: +$('oF').value, w, h, villagers: +$('oV').value, seed, map: mv === 'acak' ? MAP_TYPES[seed % MAP_TYPES.length] : mv });
  closeMenu(true);
}
const openHelp = () => openMenu('help');
function openStats() {
  if (!S) return;
  const fs = S.factions;
  showModal(`<h2>📈 Statistik Dunia</h2><canvas id="chart" width="900" height="320"></canvas>
    <div class="legend">${fs.map(f => `<span><i style="background:${f.color}"></i>${f.name}</span>`).join('')}</div>
    <table class="tbl"><tr><th>Suku</th><th>Status</th><th>Penduduk</th><th>Puncak</th><th>Zaman</th><th>Wilayah</th><th>Bangunan</th><th>Kemenangan</th><th>Kematian</th></tr>
    ${fs.map(f => `<tr><td><span class="sw" style="background:${f.color}"></span>${f.name}</td><td>${f.alive ? (S.factions.some(g => g.alive && f.war[g.id]) ? '⚔️ Perang' : '🕊️ Damai') : '💀 Musnah'}</td><td>${f.alive ? f.pop : 0}</td><td>${f.stats.maxPop}</td><td>${AGES[f.age].name}</td><td>${f.alive ? f.area : 0}</td><td>${f.stats.built}</td><td>${f.stats.kills}</td><td>${f.stats.died}</td></tr>`).join('')}</table>`);
  const c = $('chart'), x = c.getContext('2d'), H = S.history;
  const w = c.width, h = c.height, pad = 34;
  x.fillStyle = '#0f141c'; x.fillRect(0, 0, w, h);
  if (H.length < 2) { x.fillStyle = '#aaa'; x.fillText('Data belum cukup — tunggu sebentar.', 20, 30); return; }
  let max = 10; for (const r of H) for (const v of r.p) max = Math.max(max, v);
  x.strokeStyle = '#2a3340'; x.fillStyle = '#7d8896'; x.font = '11px system-ui';
  for (let k = 0; k <= 4; k++) { const y = h - pad - (h - 2 * pad) * k / 4; x.beginPath(); x.moveTo(pad, y); x.lineTo(w - 10, y); x.stroke(); x.fillText(Math.round(max * k / 4), 4, y + 4); }
  const t0 = H[0].t, t1 = H[H.length - 1].t;
  for (let d = Math.ceil(t0 / DAY / 10) * 10; d * DAY <= t1; d += 10) { const X = pad + (w - pad - 10) * (d * DAY - t0) / (t1 - t0 || 1); x.fillText('H' + d, X - 8, h - 12); }
  fs.forEach((f, k) => {
    x.strokeStyle = f.color; x.lineWidth = 2; x.beginPath();
    H.forEach((r, i) => { const v = r.p[k] || 0, X = pad + (w - pad - 10) * (r.t - t0) / (t1 - t0 || 1), Y = h - pad - (h - 2 * pad) * v / max; i ? x.lineTo(X, Y) : x.moveTo(X, Y); });
    x.stroke();
  });
}

// ---------- Mulai dunia ----------
function startWorld(opts) {
  selectObj(null); cloudForget();
  createWorld(opts);
  afterWorldReady();
}
// bagian bersama setelah dunia dibuat atau dimuat dari file
function afterWorldReady(cam) {
  selectObj(null); VIEW.follow = false;
  $('toasts').textContent = ''; // notifikasi dunia lama
  SPR_CACHE.forEach((v, k) => { if (k.startsWith('u|') || k.startsWith('b|')) SPR_CACHE.delete(k); });
  buildTerrain(); setupMini();
  simAcc = 0;
  if (cam && Number.isFinite(cam.x) && Number.isFinite(cam.y) && Number.isFinite(cam.z)) { CAM.x = cam.x; CAM.y = cam.y; CAM.z = clamp(cam.z, 0.3, 6); VIEW.focusF = null; }
  else {
    const f = S.factions[Math.floor(Math.random() * S.factions.length)];
    CAM.x = f.home.x * TS; CAM.y = f.home.y * TS + 20; CAM.z = 2.4;
    VIEW.focusF = f.id;
  }
  clampCam();
  chronDirty = true;
  if (SW < 600 && !leftAutoCollapsed) { leftAutoCollapsed = true; $('left').classList.add('collapsed'); } // layar HP: peta lebih lega
  updateFactions(); updateChron(); updateTop(); syncTopH();
}
let leftAutoCollapsed = false;
// tinggi bar atas (bisa terbungkus beberapa baris) → posisi panel, peta mini, lencana & notifikasi
function syncTopH() {
  document.documentElement.style.setProperty('--topH', $('top').offsetHeight + 'px');
  $('pausedBadge').textContent = SW <= 600 ? '⏸ Dijeda' : TOUCH ? '⏸ Dijeda — ketuk ▶ untuk lanjut' : '⏸ Dijeda — tekan Spasi untuk lanjut';
}
if (typeof ResizeObserver === 'function') new ResizeObserver(syncTopH).observe($('top'));

// ---------- Mode sinema ----------
let subText = '', subTimer = 0, hintTimer = 0, subShot = null, subAt = 0;
function toggleCine() { DIR.on ? exitCine() : enterCine(); }
function enterCine() {
  if (!S || DIR.on) return;
  closeModal(); selectObj(null); $('toasts').textContent = '';
  if (paused) { paused = false; syncSpeed(); }
  dirReset(); DIR.on = true; subText = ''; subShot = null;
  document.body.classList.add('cine');
  $('subtitle').classList.remove('hidden'); $('cineHint').classList.remove('hidden');
  const el = document.documentElement; DIR.fs = false;
  if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().then(() => { DIR.fs = true; }).catch(() => {});
  showCineHint(4000);
}
function exitCine() {
  if (!DIR.on) return;
  DIR.on = false;
  document.body.classList.remove('cine');
  $('subtitle').classList.remove('show'); $('subtitle').classList.add('hidden');
  $('cineHint').classList.remove('show'); $('cineHint').classList.add('hidden');
  if (DIR.fs && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  DIR.fs = false;
  syncTopH(); syncSpeed();
}
// keluar dari layar penuh lewat browser (Esc ditangkap browser) → keluar juga dari mode sinema
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && DIR.on && DIR.fs) exitCine(); });
function showCineHint(ms) {
  $('cineHint').classList.add('show');
  clearTimeout(hintTimer); hintTimer = setTimeout(() => $('cineHint').classList.remove('show'), ms);
}
// satu baris kronik di tengah bawah; berganti dengan memudar
function updateSubtitle() {
  const el = $('subtitle'), s = DIR.shot;
  if (s === subShot && DIR.t - subAt < 4) return; // dalam satu adegan: perbarui paling cepat tiap 4 detik
  const txt = dirText(s);
  if (s !== subShot) { subShot = s; subAt = DIR.t; }
  if (txt === subText) return;
  subAt = DIR.t;
  const firstLine = !subText;
  subText = txt;
  el.classList.remove('show');
  clearTimeout(subTimer);
  subTimer = setTimeout(() => {
    el.textContent = subText;
    const f = s && s.f >= 0 ? S.factions[s.f] : null;
    el.style.borderLeftColor = f ? f.color : 'var(--accent)';
    if (subText) el.classList.add('show');
  }, firstLine ? 0 : 450);
}

// ---------- Simpan / buka file dunia ----------
const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let pendingSave = null;
function downloadWorld() {
  const text = serializeWorld({ cam: { x: CAM.x, y: CAM.y, z: CAM.z }, speed });
  const blob = new Blob([text], { type: 'application/json' }), url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `dunia-suku-tahun${yearNum()}-hari${dayNum()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showModal(`<h2>💾 File Dunia</h2><p>✅ Dunia diunduh sebagai <b>${a.download}</b> (${(blob.size / 1048576).toFixed(1)} MB).</p><button class="btn" onclick="closeModal()">OK</button>`);
}
// src: { cloud: id, name } bila dari akun; kosong bila dari file
function loadSaveText(text, src) {
  try { pendingSave = parseSave(text); pendingSave.src = src || null; }
  catch (e) { pendingSave = null; showModal(`<h2>💾 File Dunia</h2><p>❌ ${escHtml(e.message)}</p><p class="muted small">Dunia yang sedang berjalan tidak berubah.</p><button class="btn" onclick="closeModal()">OK</button>`); return; }
  const m = pendingSave.meta;
  showModal(`<h2>💾 Muat Dunia?</h2>
    <p>Tahun ${m.year} · Hari ${m.day} · ${m.factions} suku · ${m.pop} jiwa</p>
    ${pendingSave.notes.length ? '<p class="small">🔄 File dari versi game sebelumnya — akan diperbarui otomatis saat dimuat.</p>' : ''}
    ${src && src.name ? `<p class="small">☁️ ${escHtml(src.name)}</p>` : ''}
    ${S ? '<p class="muted small">Dunia yang sedang berjalan akan diganti. Simpan dulu kalau ingin menyimpannya.</p>' : ''}
    <button class="btn" onclick="confirmLoadSave()">📂 Muat</button> <button class="btn alt" onclick="pendingSave=null;closeModal()">Batal</button>`);
}
function confirmLoadSave() {
  if (!pendingSave) return;
  const oldS = S, oldSec = _secAcc, oldCam = { x: CAM.x, y: CAM.y, z: CAM.z }, p = pendingSave;
  try {
    const extra = applySave(p);
    pendingSave = null;
    try { afterWorldReady(extra.cam); }
    catch (e) { S = oldS; _secAcc = oldSec; afterWorldReady(oldCam); throw e; } // kembalikan dunia lama seutuhnya
    if (SPEEDS.includes(extra.speed)) speed = extra.speed;
    cloudLoaded(p.src);
    chron(p.src ? '☁️ Dunia dimuat dari akun.' : '💾 Dunia dimuat dari file.');
    closeModal();
    if (menuOpen()) closeMenu(true); else { paused = false; syncSpeed(); }
    const notes = p.notes || [];
    if (notes.length) showModal(`<h2>💾 Dunia dimuat</h2><p>Beberapa hal disesuaikan supaya cocok dengan versi game ini:</p><ul class="help">${notes.map(n => `<li>${escHtml(n)}</li>`).join('')}</ul><button class="btn" onclick="closeModal()">OK</button>`);
  } catch (e) {
    pendingSave = null;
    showModal(`<h2>💾 File Dunia</h2><p>❌ ${escHtml(e.message)}</p><p class="muted small">Dunia yang sedang berjalan tidak berubah.</p><button class="btn" onclick="closeModal()">OK</button>`);
  }
}
$('fileIn').addEventListener('change', e => {
  const file = e.target.files && e.target.files[0];
  e.target.value = ''; // supaya file yang sama bisa dipilih lagi
  if (!file) return;
  const problem = saveFileProblem(file.size);
  if (problem) { showModal(`<h2>💾 File Dunia</h2><p>❌ ${escHtml(problem)}</p><button class="btn" onclick="closeModal()">OK</button>`); return; }
  const rd = new FileReader();
  rd.onload = () => loadSaveText(String(rd.result));
  rd.onerror = () => showModal(`<h2>💾 File Dunia</h2><p>❌ File tidak bisa dibaca.</p><button class="btn" onclick="closeModal()">OK</button>`);
  rd.readAsText(file);
});

// ---------- Loop ----------
let lastT = performance.now(), simAcc = 0, spMeasureT = 0, spMeasureSim = 0;
function frame(now) {
  const wall = (now - lastT) / 1000, rdt = Math.min(0.1, wall); lastT = now;
  if (S) {
    if (!paused) {
      simAcc += rdt * speed;
      const t0 = performance.now();
      let n = 0;
      try { while (simAcc >= 0.1 && performance.now() - t0 < 14) { simTick(0.1); simAcc -= 0.1; n++; spMeasureSim += 0.1; } }
      catch (e) { // jangan biarkan loop mati: jeda & beri tahu
        console.error(e); paused = true; simAcc = 0; syncSpeed();
        showModal(`<h2>⚠️ Simulasi berhenti</h2><p>Terjadi kesalahan: ${escHtml(e.message)}</p><p class="muted small">Dunia dijeda. Buka ☰ Menu untuk menyimpannya ke file atau membuat dunia baru.</p><button class="btn" onclick="closeModal()">OK</button>`);
      }
      if (simAcc > 1) simAcc = 1;
    }
    VIEW.alpha = clamp(simAcc / 0.1, 0, 1);
    if (!paused) { if (wall > 1) { spMeasureT = 0; spMeasureSim = 0; } else spMeasureT += wall; } // jeda panjang (tab tersembunyi) → ukur ulang
    if (spMeasureT >= 1) { realSpeed = spMeasureSim / spMeasureT; spMeasureT = 0; spMeasureSim = 0; }
    if (DIR.on) { dirUpdate(rdt); dirApplyCamera(rdt); updateSubtitle(); }
    const sp = DIR.on ? 0 : 600 * rdt / CAM.z;
    if (keys['w'] || keys['arrowup']) { CAM.y -= sp; VIEW.follow = false; }
    if (keys['s'] || keys['arrowdown']) { CAM.y += sp; VIEW.follow = false; }
    if (keys['a'] || keys['arrowleft']) { CAM.x -= sp; VIEW.follow = false; }
    if (keys['d'] || keys['arrowright']) { CAM.x += sp; VIEW.follow = false; }
    if (!DIR.on && VIEW.follow && VIEW.sel && !VIEW.sel.dead) {
      const s = VIEW.sel;
      const [ix, iy] = s.kind === 'unit' ? interpPos(s.px, s.py, s.x, s.y, VIEW.alpha) : [s.x, s.y];
      let tx = ix * TS, ty = iy * TS;
      if (s.kind === 'unit' && s.hidden && s.aboard) { const sh = S.byId.get(s.aboard); if (sh) { tx = sh.x * TS; ty = sh.y * TS; } }
      else if (s.kind === 'unit' && s.hidden && s.inside) { const b = S.byId.get(s.inside); if (b) { tx = (b.x + b.w / 2) * TS; ty = (b.y + b.h / 2) * TS; } }
      CAM.x += (tx - CAM.x) * Math.min(1, rdt * 6); CAM.y += (ty - CAM.y) * Math.min(1, rdt * 6);
    }
    clampCam();
    render(rdt);
    audioUpdate(rdt);
    if (now - lastUI > 250) { lastUI = now; updateTop(); updateFactions(); updateChron(); updateInspector(); drawMini(); }
  }
  requestAnimationFrame(frame);
}
window.addEventListener('resize', () => { resizeView(); syncTopH(); if (S) { setupMini(); clampCam(); } });
resizeView();
syncSpeed(); syncToggles(); syncTopH();
openMenu('main');
cloudInit();
requestAnimationFrame(frame);
