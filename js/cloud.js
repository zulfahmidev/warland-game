'use strict';
// ===================== AKUN & DUNIA DI SERVER =====================
// Aktif hanya bila game disajikan oleh server Dunia Suku (server/server.js). Dibuka langsung dari file
// atau lewat server statis biasa → fitur akun disembunyikan; Simpan/Muat File tetap bekerja seperti biasa.
// Tidak ada simpan otomatis: dunia dikirim ke server hanya saat tombol simpan ditekan.
const CLOUD = { avail: false, user: null, signup: false, limits: { slots: 10, mb: 20 }, slot: null, slotName: '', list: null, busy: false, err: '' };

async function cloudApi(method, url, opts = {}) {
  const h = Object.assign({ 'X-Dunia': '1' }, opts.headers);
  let body = opts.body;
  if (opts.json !== undefined) { body = JSON.stringify(opts.json); h['Content-Type'] = 'application/json'; }
  let r;
  try { r = await fetch(url, { method, headers: h, body, credentials: 'same-origin', cache: 'no-store' }); }
  catch (e) { throw new Error('Tidak bisa terhubung ke server. Periksa koneksi internet.'); }
  if (r.status === 401) { CLOUD.user = null; CLOUD.list = null; } // sesi habis / belum masuk
  if (!r.ok) {
    let msg = `Server menjawab ${r.status}.`;
    try { const j = await r.json(); if (j && typeof j.error === 'string') msg = j.error; } catch (e) { /* bukan JSON */ }
    const err = new Error(msg); err.status = r.status; throw err;
  }
  return r;
}
// cek apakah ada server akun (dipanggil sekali saat halaman dibuka)
async function cloudInit() {
  if (!/^https?:$/.test(location.protocol)) return;
  try {
    const r = await fetch('/api/me', { cache: 'no-store', credentials: 'same-origin' });
    if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) return;
    const j = await r.json();
    if (!j || !('user' in j)) return;
    CLOUD.avail = true; CLOUD.user = j.user; CLOUD.signup = !!j.signup;
    if (j.limits) CLOUD.limits = j.limits;
  } catch (e) { return; }
  if (menuOpen() && menuView === 'main') renderMenu();
}
// dunia baru / dimuat dari file → tidak terikat ke slot mana pun
function cloudForget() { CLOUD.slot = null; CLOUD.slotName = ''; }
function cloudLoaded(src) { if (src && src.cloud) { CLOUD.slot = src.cloud; CLOUD.slotName = src.name || ''; } else cloudForget(); }

// ---------- tampilan menu ----------
function cloudMenuButtons() {
  if (!CLOUD.avail) return '';
  if (!CLOUD.user) return mbtn('👤', 'Masuk / Daftar', 'Simpan dunia di akun & lanjutkan dari perangkat mana pun', "CLOUD.err='';openMenu('akun')");
  return mbtn('☁️', 'Dunia di Akun', 'Muat atau kelola dunia yang tersimpan di akunmu', "CLOUD.err='';CLOUD.list=null;openMenu('cloud')")
    + (S ? mbtn('📤', 'Simpan ke Akun', CLOUD.slot ? `Timpa “${escHtml(CLOUD.slotName)}”` : 'Simpan sebagai dunia baru di akunmu', 'cloudQuickSave()') : '');
}
function cloudFoot() {
  if (!CLOUD.avail) return 'Dunia hanya tersimpan lewat file';
  return CLOUD.user ? `Masuk sebagai ${escHtml(CLOUD.user.name)} · tidak ada simpan otomatis` : 'Simpan lewat file atau akun · tidak ada simpan otomatis';
}
function cloudAuthView(back) {
  return `${back}<h2 style="margin:0 0 6px">👤 Akun</h2><p class="muted" style="margin:0">Dunia yang disimpan di akun bisa dilanjutkan dari perangkat mana pun.</p>
    <form class="form" onsubmit="event.preventDefault();cloudAuth('login')">
      <label>Nama <input id="aName" autocomplete="username" maxlength="24" autocapitalize="off" spellcheck="false"></label>
      <label>Password <input id="aPass" type="password" autocomplete="current-password" maxlength="200"></label>
      <div style="grid-column:1/-1">
        <p id="aErr" class="small cerr">${escHtml(CLOUD.err)}</p>
        <button class="btn" type="submit"${CLOUD.busy ? ' disabled' : ''}>Masuk</button>
        ${CLOUD.signup ? `<button class="btn alt" type="button" onclick="cloudAuth('register')"${CLOUD.busy ? ' disabled' : ''}>Daftar akun baru</button>` : ''}
      </div>
    </form>
    <p class="muted small">${CLOUD.signup ? 'Akun baru: nama 3–24 karakter (huruf, angka, . _ -), password minimal 8 karakter.' : 'Pendaftaran akun baru sedang ditutup.'}</p>`;
}
const fmtMB = n => (n / 1048576).toFixed(n < 104858 ? 2 : 1) + ' MB';
const fmtWhen = t => { try { return new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
function cloudListView(back) {
  const L = CLOUD.list, u = CLOUD.user;
  if (!u) return cloudAuthView(back);
  if (!L && !CLOUD.err) cloudRefresh();
  const rows = !L ? (CLOUD.err ? `<p>❌ ${escHtml(CLOUD.err)}</p><button class="btn alt" onclick="CLOUD.err='';cloudRerender()">Coba lagi</button>` : '<p class="muted">Memuat…</p>')
    : !L.length ? '<p class="muted">Belum ada dunia tersimpan di akun ini.</p>'
    : L.map(s => {
      const m = s.meta || {}, cur = s.id === CLOUD.slot;
      return `<div class="cslot${cur ? ' cur' : ''}"><div class="cinfo"><b>${escHtml(s.name)}</b>${cur ? ' <span class="ctag">sedang dimainkan</span>' : ''}
        <small>${m.map && MAP_NAME[m.map] ? MAP_NAME[m.map] + ' · ' : ''}Tahun ${m.year} · Hari ${m.day} · ${m.factions} suku · ${m.pop} jiwa · ${fmtMB(s.size)} · ${fmtWhen(s.updated)}</small></div>
        <div class="cact"><button class="btn alt" onclick="cloudLoad(${s.id})">📂 Muat</button>${S ? `<button class="btn alt" onclick="cloudAskOverwrite(${s.id})" title="Timpa dengan dunia yang sedang berjalan">📤 Timpa</button>` : ''}<button class="btn alt" onclick="cloudAskDelete(${s.id})" title="Hapus" aria-label="Hapus">🗑</button></div></div>`;
    }).join('');
  const full = L && L.length >= CLOUD.limits.slots;
  return `${back}<h2 style="margin:0 0 6px">☁️ Dunia di Akun</h2>
    <p class="muted" style="margin:0 0 10px">Masuk sebagai <b>${escHtml(u.name)}</b> · <button class="linkbtn" onclick="cloudLogout()">Keluar</button></p>
    ${S ? `<button class="btn" onclick="cloudAskName()"${full || CLOUD.busy ? ' disabled' : ''}>📤 Simpan dunia ini sebagai baru</button>${full ? '<p class="muted small">Slot penuh — timpa atau hapus dunia lama.</p>' : ''}` : ''}
    <div class="clist">${rows}</div>
    ${L ? `<p class="muted small" style="margin-top:8px">${L.length}/${CLOUD.limits.slots} slot · maks. ${CLOUD.limits.mb} MB per dunia</p>` : ''}`;
}
const cloudView = () => menuOpen() && (menuView === 'cloud' || menuView === 'akun');
function cloudRerender() { if (cloudView()) renderMenu(); }

// ---------- aksi ----------
async function cloudRefresh() {
  if (CLOUD.busy) return;
  CLOUD.busy = true; CLOUD.err = '';
  try { CLOUD.list = (await (await cloudApi('GET', '/api/saves')).json()).saves || []; }
  catch (e) { CLOUD.err = e.message; }
  CLOUD.busy = false;
  if (!CLOUD.user && menuView === 'cloud') CLOUD.err = '';
  cloudRerender();
}
async function cloudAuth(kind) {
  if (CLOUD.busy) return;
  const name = $('aName').value.trim(), password = $('aPass').value;
  if (!name || !password) { $('aErr').textContent = 'Isi nama dan password.'; return; }
  CLOUD.busy = true; CLOUD.err = '';
  try {
    const j = await (await cloudApi('POST', kind === 'register' ? '/api/register' : '/api/login', { json: { name, password } })).json();
    CLOUD.user = j.user; CLOUD.list = null; cloudForget();
    CLOUD.busy = false;
    openMenu('cloud');
  } catch (e) {
    CLOUD.busy = false; CLOUD.err = e.message;
    renderMenu(); $('aName').value = name;
  }
}
async function cloudLogout() {
  try { await cloudApi('POST', '/api/logout', { json: {} }); } catch (e) { /* tetap dianggap keluar */ }
  CLOUD.user = null; CLOUD.list = null; CLOUD.err = ''; cloudForget();
  openMenu('main');
}
async function gzipText(text) {
  if (typeof CompressionStream !== 'function') return null;
  try { return await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); } catch (e) { return null; }
}
const cloudMsg = (html, title = '☁️ Dunia di Akun') => showModal(`<h2>${title}</h2>${html}<button class="btn" onclick="closeModal()">OK</button>`);
// id = null → slot baru dengan nama `name`; id = angka → timpa slot itu
async function cloudSave(id, name) {
  if (!S || CLOUD.busy) return;
  const text = serializeWorld({ cam: { x: CAM.x, y: CAM.y, z: CAM.z }, speed });
  if (text.length > CLOUD.limits.mb * 1048576) return cloudMsg(`<p>❌ Dunia ini terlalu besar untuk akun (${fmtMB(text.length)}, batas ${CLOUD.limits.mb} MB). Gunakan Simpan ke File.</p>`);
  CLOUD.busy = true; cloudRerender();
  try {
    const gz = await gzipText(text), headers = { 'Content-Type': 'application/json' };
    if (gz) headers['Content-Encoding'] = 'gzip';
    if (name) headers['X-Save-Name'] = encodeURIComponent(name);
    const j = await (await cloudApi(id ? 'PUT' : 'POST', id ? '/api/saves/' + id : '/api/saves', { body: gz || text, headers })).json();
    const old = CLOUD.list && CLOUD.list.find(s => s.id === j.id);
    const prevName = id && id === CLOUD.slot ? CLOUD.slotName : '';
    CLOUD.slotName = j.name || (old && old.name) || prevName || 'Dunia'; CLOUD.slot = j.id;
    CLOUD.list = null; CLOUD.busy = false;
    if (cloudView()) renderMenu();
    else { if (menuOpen()) renderMenu(); cloudMsg(`<p>✅ Dunia tersimpan di akun sebagai <b>${escHtml(CLOUD.slotName)}</b> (${fmtMB(text.length)}).</p>`); }
  } catch (e) {
    CLOUD.busy = false; cloudRerender();
    if (e.status === 401) { if (menuOpen()) renderMenu(); return cloudMsg('<p>❌ Sesi akun sudah habis. Masuk lagi lalu simpan ulang — dunia yang sedang berjalan tidak berubah.</p>'); }
    if (e.status === 404 && id) cloudForget();
    cloudMsg(`<p>❌ ${escHtml(e.message)}</p><p class="muted small">Dunia yang sedang berjalan tidak berubah. Kamu juga bisa Simpan ke File.</p>`);
  }
}
function cloudQuickSave() { if (CLOUD.slot) return cloudSave(CLOUD.slot, null); CLOUD.list = null; openMenu("cloud"); }
function cloudDefaultName() { return `${MAP_NAME[S.mapType] || 'Dunia'} · Tahun ${yearNum()} Hari ${dayNum()}`; }
function cloudAskName() {
  showModal(`<h2>📤 Simpan ke Akun</h2><form onsubmit="event.preventDefault();cloudSaveNamed()"><label class="small">Nama dunia<br><input id="cName" maxlength="40" style="width:100%" value="${escHtml(cloudDefaultName())}"></label>
    <div><button class="btn" type="submit">Simpan</button> <button class="btn alt" type="button" onclick="closeModal()">Batal</button></div></form>`);
  const el = $('cName'); el.focus(); el.select();
}
function cloudSaveNamed() { const n = $('cName').value.trim() || cloudDefaultName(); closeModal(); cloudSave(null, n); }
const slotById = id => (CLOUD.list || []).find(s => s.id === id);
function cloudAskOverwrite(id) {
  const s = slotById(id); if (!s) return;
  if (id === CLOUD.slot) return cloudSave(id, null);
  showModal(`<h2>📤 Timpa Dunia?</h2><p>“${escHtml(s.name)}” (Tahun ${s.meta.year} · Hari ${s.meta.day}) akan diganti dengan dunia yang sedang berjalan. Dunia lama di slot itu hilang.</p>
    <button class="btn" onclick="closeModal();cloudSave(${id}, null)">Timpa</button> <button class="btn alt" onclick="closeModal()">Batal</button>`);
}
function cloudAskDelete(id) {
  const s = slotById(id); if (!s) return;
  showModal(`<h2>🗑 Hapus Dunia?</h2><p>“${escHtml(s.name)}” (Tahun ${s.meta.year} · Hari ${s.meta.day}) akan dihapus dari akun. Ini tidak bisa dibatalkan.</p>
    <button class="btn danger" onclick="cloudDelete(${id})">Hapus</button> <button class="btn alt" onclick="closeModal()">Batal</button>`);
}
async function cloudDelete(id) {
  closeModal();
  try { await cloudApi('DELETE', '/api/saves/' + id); if (id === CLOUD.slot) cloudForget(); }
  catch (e) { cloudMsg(`<p>❌ ${escHtml(e.message)}</p>`); }
  CLOUD.list = null; cloudRerender();
}
async function cloudLoad(id) {
  const s = slotById(id);
  try {
    const text = await (await cloudApi('GET', '/api/saves/' + id)).text();
    loadSaveText(text, { cloud: id, name: s ? s.name : '' });
  } catch (e) { cloudMsg(`<p>❌ ${escHtml(e.message)}</p><p class="muted small">Dunia yang sedang berjalan tidak berubah.</p>`); cloudRerender(); }
}
