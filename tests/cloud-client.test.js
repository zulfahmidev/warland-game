// Logika klien akun (js/cloud.js) dengan fetch tiruan: kapan fitur aktif, POST vs PUT, gzip, sesi habis.
const assert = require('assert'), zlib = require('zlib'); const { loadFiles } = require('./load');

function setup(routes) {
  const calls = [];
  const fetch = async (url, o = {}) => {
    const body = o.body instanceof Blob ? Buffer.from(await o.body.arrayBuffer()) : o.body;
    calls.push({ url, method: o.method || 'GET', headers: o.headers || {}, body });
    const h = routes(url, o.method || 'GET', calls[calls.length - 1]);
    if (h === 'offline') throw new TypeError('fetch failed');
    return new Response(typeof h.body === 'string' ? h.body : JSON.stringify(h.body), { status: h.status || 200, headers: { 'content-type': h.type || 'application/json' } });
  };
  const c = loadFiles(['util', 'world', 'sim', 'ai', 'save', 'cloud'], {
    fetch, Response, Blob, CompressionStream, location: { protocol: 'https:' }, Promise, TypeError, encodeURIComponent, Buffer,
  });
  c.run(`var modals = [], menus = 0, CAM = { x: 1, y: 2, z: 3 }, speed = 2, menuView = 'main';
    function showModal(h) { modals.push(h); } function closeModal() {} function renderMenu() { menus++; } function menuOpen() { return true; }
    function openMenu(v) { menuView = v; renderMenu(); } function loadSaveText(t, src) { globalThis.loaded = { t, src }; }
    var escHtml = s => String(s); var mbtn = (ic, l, sub) => '[' + l + ' | ' + sub + ']'; function $(id) { return { value: '', textContent: '', focus() {}, select() {} }; }`);
  return { c, calls };
}

(async () => {
  // dibuka tanpa server akun (server statis biasa → /api/me 404 HTML) → fitur akun tersembunyi
  {
    const { c } = setup(() => ({ status: 404, body: '<html>', type: 'text/html' }));
    await c.run('cloudInit()');
    assert.strictEqual(c.run('CLOUD.avail'), false);
    assert.strictEqual(c.run('cloudMenuButtons()'), '');
    assert(/hanya tersimpan lewat file/.test(c.run('cloudFoot()')));
  }
  // dibuka dari file:// → tidak memanggil server sama sekali
  {
    const { c, calls } = setup(() => ({ body: { user: null } }));
    c.run('location.protocol = "file:"');
    await c.run('cloudInit()');
    assert.strictEqual(calls.length, 0); assert.strictEqual(c.run('CLOUD.avail'), false);
  }
  // dengan server: belum masuk → tombol Masuk/Daftar
  const saves = [];
  const { c, calls } = setup((url, method, call) => {
    if (url === '/api/me') return { body: { user: null, signup: true, limits: { slots: 3, mb: 1 } } };
    if (url === '/api/login') return { body: { user: { name: 'Zul' } } };
    if (url === '/api/saves' && method === 'POST') { saves.push(call); return { body: { id: 7, name: decodeURIComponent(call.headers['X-Save-Name'] || '') || 'Tahun 1 · Hari 1' } }; }
    if (url === '/api/saves/7' && method === 'PUT') return globalThis.expired ? { status: 401, body: { error: 'Silakan masuk dulu.' } } : { body: { id: 7 } };
    if (url === '/api/saves/7' && method === 'GET') return { body: '{"game":"dunia-suku"}', type: 'application/json' };
    if (url === '/api/saves' && method === 'GET') return { body: { saves: [{ id: 7, name: 'Pulau', meta: { year: 1, day: 3, factions: 2, pop: 9 }, size: 1000, updated: 0 }] } };
    return { status: 404, body: { error: 'x' } };
  });
  await c.run('cloudInit()');
  assert.strictEqual(c.run('CLOUD.avail'), true);
  assert(/Masuk \/ Daftar/.test(c.run('cloudMenuButtons()')));
  c.run('createWorld({factions:2,w:120,h:84,villagers:6,seed:3})');
  c.run(`$ = id => ({ aName: { value: 'Zul' }, aPass: { value: 'rahasia123' } }[id] || { value: '', textContent: '' })`);
  await c.run("cloudAuth('login')");
  assert.strictEqual(c.run('CLOUD.user.name'), 'Zul'); assert.strictEqual(c.run('menuView'), 'cloud');
  assert.strictEqual(calls.find(x => x.url === '/api/login').headers['X-Dunia'], '1', 'header anti-CSRF dikirim');
  assert(/Simpan ke Akun/.test(c.run('cloudMenuButtons()')) && /Simpan sebagai dunia baru/.test(c.run('cloudMenuButtons()')));

  // simpan baru → POST ber-gzip dengan nama; slot diingat
  await c.run("cloudSave(null, 'Pulau Senja')");
  assert.strictEqual(saves.length, 1);
  const post = saves[0];
  assert.strictEqual(post.headers['Content-Encoding'], 'gzip');
  assert.strictEqual(post.headers['X-Save-Name'], encodeURIComponent('Pulau Senja'));
  const sent = JSON.parse(zlib.gunzipSync(post.body).toString());
  assert.strictEqual(sent.game, 'dunia-suku'); assert.deepStrictEqual(sent.extra.cam, { x: 1, y: 2, z: 3 });
  assert.strictEqual(c.run('CLOUD.slot'), 7); assert.strictEqual(c.run('CLOUD.slotName'), 'Pulau Senja');
  assert(/Timpa “Pulau Senja”/.test(c.run('cloudMenuButtons()')));

  // simpan cepat dengan slot → PUT ke slot itu tanpa nama baru
  await c.run('cloudQuickSave()');
  const put = calls.filter(x => x.method === 'PUT').pop();
  assert.strictEqual(put.url, '/api/saves/7'); assert(!('X-Save-Name' in put.headers));
  assert.strictEqual(c.run('CLOUD.slotName'), 'Pulau Senja', 'nama slot tetap');

  // sesi habis saat menyimpan → keluar dari akun, beri tahu, dunia tidak disentuh
  globalThis.expired = true; c.run('globalThis.expired = true');
  const t0 = c.run('S.t'), m0 = c.run('modals.length');
  await c.run('cloudQuickSave()');
  assert.strictEqual(c.run('CLOUD.user'), null);
  assert(/Sesi akun sudah habis/.test(c.run('modals[modals.length-1]')) && c.run('modals.length') === m0 + 1);
  assert.strictEqual(c.run('S.t'), t0);

  // muat dari akun → teks diteruskan ke dialog muat dengan sumber slot; dari file → slot dilupakan
  c.run('CLOUD.user = { name: "Zul" }; CLOUD.list = [{ id: 7, name: "Pulau", meta: {} }]');
  await c.run('cloudLoad(7)');
  assert.strictEqual(c.run('loaded.t'), '{"game":"dunia-suku"}');
  assert.strictEqual(c.run('loaded.src.cloud'), 7); assert.strictEqual(c.run('loaded.src.name'), 'Pulau');
  c.run('cloudLoaded(null)'); assert.strictEqual(c.run('CLOUD.slot'), null);
  c.run('cloudLoaded({ cloud: 7, name: "Pulau" })'); assert.strictEqual(c.run('CLOUD.slot'), 7);

  // daftar slot: nama & isi dari server di-escape oleh escHtml (di sini identitas) dan tombol per slot ada
  c.run('escHtml = s => String(s).replace(/</g, "&lt;")');
  c.run('CLOUD.list = [{ id: 9, name: "<img src=x>", meta: { year: 1, day: 2, factions: 2, pop: 3 }, size: 10, updated: 0 }]');
  const html = c.run("cloudListView('')");
  assert(!/<img/.test(html) && /&lt;img/.test(html), 'nama slot di-escape');
  assert(/cloudLoad\(9\)/.test(html) && /cloudAskDelete\(9\)/.test(html) && /cloudAskOverwrite\(9\)/.test(html));
  console.log('cloud-client OK');
})().catch(e => { console.error(e); process.exit(1); });
