// Server akun & simpanan: dijalankan sebagai proses anak (persis seperti di Docker) dengan folder data sementara.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');

function startServer(env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dunia-srv-'));
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'server', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: '0', HOST: '127.0.0.1', DATA_DIR: dir, MAX_SAVE_MB: '1', MAX_SLOTS: '3', MAX_USERS: '4' }, env),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let err = '';
  p.stderr.on('data', d => { err += d; });
  return new Promise((res, rej) => {
    let out = '';
    p.stdout.on('data', d => {
      out += d;
      const m = /DUNIA_LISTEN (\d+)/.exec(out);
      if (m) res({ base: `http://127.0.0.1:${m[1]}`, stop: () => new Promise(r => { p.on('exit', r); p.kill('SIGTERM'); }), dir, err: () => err });
    });
    p.on('exit', c => rej(new Error('server keluar ' + c + '\n' + err)));
  });
}

// klien kecil dengan cookie
function client(base) {
  let cookie = '';
  const req = async (method, url, { body, headers = {}, raw } = {}) => {
    const h = Object.assign({ 'X-Dunia': '1' }, headers);
    if (cookie) h.Cookie = cookie;
    if (body !== undefined && typeof body !== 'string' && !Buffer.isBuffer(body)) { body = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
    const r = await fetch(base + url, { method, headers: h, body, redirect: 'manual' });
    const sc = r.headers.get('set-cookie');
    const m = sc && /ds_sid=([^;]*)/.exec(sc);
    if (m) cookie = m[1] ? 'ds_sid=' + m[1] : '';
    const text = raw ? null : await r.text();
    let json = null; try { json = JSON.parse(text); } catch (e) { /* bukan JSON */ }
    return { status: r.status, headers: r.headers, text, json, res: r };
  };
  return { req, cookie: () => cookie };
}

const SAVE = (year, day, extra = '') => JSON.stringify({ game: 'dunia-suku', v: 2, savedAt: '2026-11-29T00:00:00Z', meta: { year, day, factions: 4, pop: 37, w: 160, h: 110 }, data: { pad: extra }, extra: {} });

(async () => {
  const srv = await startServer({});
  try {
    const A = client(srv.base), B = client(srv.base), anon = client(srv.base);

    // ---- statis: hanya index.html & js/*.js, selalu divalidasi ulang (tidak basi) ----
    let r = await anon.req('GET', '/');
    assert.strictEqual(r.status, 200); assert(/Dunia Suku/.test(r.text));
    assert(/no-cache/.test(r.headers.get('cache-control')));
    assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
    assert(/frame-ancestors 'none'/.test(r.headers.get('content-security-policy')));
    assert(!/data-website-id/.test(r.text) && /script-src 'self' 'unsafe-inline';/.test(r.headers.get('content-security-policy')), 'tanpa konfigurasi: tidak ada Umami');
    r = await anon.req('GET', '/js/sim.js');
    assert.strictEqual(r.status, 200); assert(/javascript/.test(r.headers.get('content-type')));
    const etag = r.headers.get('etag'); assert(etag);
    r = await anon.req('GET', '/js/sim.js', { headers: { 'If-None-Match': etag } });
    assert.strictEqual(r.status, 304);
    for (const bad of ['/server/server.js', '/js/../server/server.js', '/%2e%2e/server/server.js', '/js/%2e%2e/CLAUDE.md', '/CLAUDE.md', '/tests/load.js', '/data/dunia.db', '/js/nope.js'])
      assert.strictEqual((await anon.req('GET', bad)).status, 404, bad);
    r = await anon.req('GET', '/api/health');
    assert.strictEqual(r.status, 200); assert.strictEqual(r.json.ok, true);

    // ---- akun ----
    r = await anon.req('GET', '/api/me');
    assert.strictEqual(r.status, 200); assert.strictEqual(r.json.user, null); assert.strictEqual(r.json.signup, true);
    assert.strictEqual((await A.req('POST', '/api/register', { body: { name: 'zul', password: 'pendek' } })).status, 400, 'password minimal 8');
    assert.strictEqual((await A.req('POST', '/api/register', { body: { name: 'a<b>', password: 'rahasia123' } })).status, 400, 'nama tidak valid');
    r = await A.req('POST', '/api/register', { body: { name: 'Zul', password: 'rahasia123' } });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.json.user.name, 'Zul');
    const sc = r.headers.get('set-cookie');
    assert(/HttpOnly/i.test(sc) && /SameSite=Lax/i.test(sc) && !/Secure/i.test(sc), 'cookie lokal: httpOnly, lax, tanpa Secure di http');
    assert.strictEqual((await B.req('POST', '/api/register', { body: { name: 'zul', password: 'rahasia123' } })).status, 409, 'nama sudah dipakai (tanpa beda huruf besar/kecil)');
    r = await A.req('GET', '/api/me'); assert.strictEqual(r.json.user.name, 'Zul');
    for (const f of fs.readdirSync(srv.dir)) assert(!fs.readFileSync(path.join(srv.dir, f)).includes('rahasia123'), 'password tidak tersimpan mentah: ' + f);

    // ---- perlindungan CSRF: header khusus wajib & origin asing ditolak ----
    r = await A.req('POST', '/api/saves', { body: SAVE(1, 2), headers: { 'X-Dunia': '' } });
    assert.strictEqual(r.status, 403);
    r = await A.req('POST', '/api/saves', { body: SAVE(1, 2), headers: { Origin: 'https://jahat.example' } });
    assert.strictEqual(r.status, 403);

    // ---- simpanan ----
    assert.strictEqual((await anon.req('GET', '/api/saves')).status, 401);
    assert.strictEqual((await anon.req('POST', '/api/saves', { body: SAVE(1, 2) })).status, 401);
    r = await A.req('POST', '/api/saves', { body: SAVE(1, 19), headers: { 'X-Save-Name': encodeURIComponent('Kepulauan <b>Senja</b>') } });
    assert.strictEqual(r.status, 200); const id1 = r.json.id; assert(Number.isInteger(id1));
    const gz = zlib.gzipSync(SAVE(2, 5));
    r = await A.req('POST', '/api/saves', { body: gz, headers: { 'Content-Encoding': 'gzip' } });
    assert.strictEqual(r.status, 200, 'unggahan gzip diterima'); const id2 = r.json.id;
    r = await A.req('GET', '/api/saves');
    assert.strictEqual(r.status, 200); assert.strictEqual(r.json.saves.length, 2);
    const s1 = r.json.saves.find(s => s.id === id1);
    assert.strictEqual(s1.name, 'Kepulauan bSenja/b', 'nama dibersihkan dari karakter HTML');
    assert.deepStrictEqual([s1.meta.year, s1.meta.day, s1.meta.factions, s1.meta.pop], [1, 19, 4, 37]);
    assert(!('data' in s1) && s1.size > 0);
    assert.strictEqual(r.json.saves.find(s => s.id === id2).name, 'Tahun 2 · Hari 5', 'nama bawaan dari meta');
    r = await A.req('GET', '/api/saves/' + id1);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.text, SAVE(1, 19), 'isi kembali utuh');
    r = await A.req('PUT', '/api/saves/' + id1, { body: SAVE(1, 25) });
    assert.strictEqual(r.status, 200);
    assert.strictEqual((await A.req('GET', '/api/saves/' + id1)).text, SAVE(1, 25), 'ditimpa');
    assert.strictEqual((await A.req('GET', '/api/saves')).json.saves.find(s => s.id === id1).name, 'Kepulauan bSenja/b', 'nama tetap saat ditimpa tanpa nama baru');
    // isi tidak valid / terlalu besar
    assert.strictEqual((await A.req('POST', '/api/saves', { body: '{rusak' })).status, 400);
    assert.strictEqual((await A.req('POST', '/api/saves', { body: JSON.stringify({ game: 'lain', v: 1 }) })).status, 400);
    assert.strictEqual((await A.req('POST', '/api/saves', { body: SAVE(1, 1, 'x'.repeat(1100000)) })).status, 413);
    assert.strictEqual((await A.req('POST', '/api/saves', { body: zlib.gzipSync(SAVE(1, 1, 'x'.repeat(3000000))), headers: { 'Content-Encoding': 'gzip' } })).status, 413, 'bom gzip ditolak');
    assert.strictEqual((await A.req('PUT', '/api/saves/999999', { body: SAVE(1, 1) })).status, 404);
    // batas slot (3)
    assert.strictEqual((await A.req('POST', '/api/saves', { body: SAVE(3, 1) })).status, 200);
    assert.strictEqual((await A.req('POST', '/api/saves', { body: SAVE(3, 2) })).status, 409);

    // ---- akun lain tidak bisa menyentuh dunia orang ----
    assert.strictEqual((await B.req('POST', '/api/register', { body: { name: 'teman', password: 'rahasia456' } })).status, 200);
    assert.strictEqual((await B.req('GET', '/api/saves')).json.saves.length, 0);
    assert.strictEqual((await B.req('GET', '/api/saves/' + id1)).status, 404);
    assert.strictEqual((await B.req('PUT', '/api/saves/' + id1, { body: SAVE(9, 9) })).status, 404);
    assert.strictEqual((await B.req('DELETE', '/api/saves/' + id1)).status, 404);
    assert.strictEqual((await A.req('GET', '/api/saves/' + id1)).text, SAVE(1, 25));

    // ---- hapus ----
    assert.strictEqual((await A.req('DELETE', '/api/saves/' + id2)).status, 200);
    assert.strictEqual((await A.req('GET', '/api/saves/' + id2)).status, 404);

    // ---- keluar & masuk ----
    const oldCookie = A.cookie();
    assert.strictEqual((await A.req('POST', '/api/logout', { body: {} })).status, 200);
    assert.strictEqual((await A.req('GET', '/api/me')).json.user, null);
    r = await fetch(srv.base + '/api/saves', { headers: { Cookie: oldCookie } });
    assert.strictEqual(r.status, 401, 'sesi lama tidak berlaku lagi setelah keluar');
    assert.strictEqual((await A.req('POST', '/api/login', { body: { name: 'zul', password: 'salah-salah' } })).status, 401);
    r = await A.req('POST', '/api/login', { body: { name: 'ZUL', password: 'rahasia123' } });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.json.user.name, 'Zul');
    assert.strictEqual((await A.req('GET', '/api/saves')).json.saves.length, 2);
    // batas percobaan masuk yang salah
    const C = client(srv.base);
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await C.req('POST', '/api/login', { body: { name: 'teman', password: 'tebak' + i } })).status;
    assert.strictEqual(last, 429, 'terlalu banyak percobaan → 429');
    assert.strictEqual((await C.req('POST', '/api/login', { body: { name: 'teman', password: 'rahasia456' } })).status, 429, 'tetap terkunci sementara');

    // ---- batas jumlah akun (4) ----
    assert.strictEqual((await client(srv.base).req('POST', '/api/register', { body: { name: 'tiga', password: 'rahasia789' } })).status, 200);
    assert.strictEqual((await client(srv.base).req('POST', '/api/register', { body: { name: 'empat', password: 'rahasia789' } })).status, 200);
    assert.strictEqual((await client(srv.base).req('POST', '/api/register', { body: { name: 'lima', password: 'rahasia789' } })).status, 403);
  } finally { await srv.stop(); }

  // ---- pendaftaran ditutup + data bertahan setelah restart + cookie Secure di balik proxy HTTPS ----
  const srv2 = await startServer({ ALLOW_SIGNUP: '0', TRUST_PROXY: '1' });
  try {
    const D = client(srv2.base);
    assert.strictEqual((await D.req('GET', '/api/me')).json.signup, false);
    assert.strictEqual((await D.req('POST', '/api/register', { body: { name: 'baru', password: 'rahasia123' } })).status, 403);
  } finally { await srv2.stop(); }
  const keep = await startServer({ TRUST_PROXY: '1' });
  try {
    const E = client(keep.base);
    const r = await E.req('POST', '/api/register', { body: { name: 'proxy', password: 'rahasia123' }, headers: { 'X-Forwarded-Proto': 'https' } });
    assert.strictEqual(r.status, 200);
    assert(/Secure/.test(r.headers.get('set-cookie')), 'di balik HTTPS (Traefik) cookie memakai Secure');
  } finally { await keep.stop(); }
  // restart dengan folder data yang sama → akun & dunia masih ada
  const dirKeep = keep.dir;
  const again = await startServer({ DATA_DIR: dirKeep });
  try {
    const F = client(again.base);
    assert.strictEqual((await F.req('POST', '/api/login', { body: { name: 'proxy', password: 'rahasia123' } })).status, 200, 'akun bertahan setelah restart');
  } finally { await again.stop(); }

  // ---- Umami: tag skrip disisipkan & origin diizinkan di CSP; tanpa konfigurasi atau nilai rusak → tidak ada ----
  const ID = '0f2b6c1e-1234-4abc-9def-0123456789ab';
  const um = await startServer({ UMAMI_SCRIPT_URL: 'https://stat.contoh.id/script.js', UMAMI_WEBSITE_ID: ID });
  try {
    const r = await client(um.base).req('GET', '/');
    assert(r.text.includes(`<script defer src="https://stat.contoh.id/script.js" data-website-id="${ID}"></script>\n</head>`), 'tag Umami di <head>');
    const csp = r.headers.get('content-security-policy');
    assert(/script-src 'self' 'unsafe-inline' https:\/\/stat\.contoh\.id;/.test(csp) && /connect-src 'self' https:\/\/stat\.contoh\.id;/.test(csp), csp);
    assert.strictEqual(+r.headers.get('content-length'), Buffer.byteLength(r.text));
    const etag = r.headers.get('etag');
    assert.strictEqual((await client(um.base).req('GET', '/', { headers: { 'If-None-Match': etag } })).status, 304);
    assert(!(await client(um.base).req('GET', '/js/ui.js')).text.includes('stat.contoh.id'), 'hanya index.html yang disisipi');
  } finally { await um.stop(); }
  const um2 = await startServer({ UMAMI_SCRIPT_URL: 'https://stat.contoh.id/script.js', UMAMI_WEBSITE_ID: ID, UMAMI_HOST_URL: 'https://kirim.contoh.id/' });
  try {
    const r = await client(um2.base).req('GET', '/');
    assert(r.text.includes('data-host-url="https://kirim.contoh.id"'), 'data-host-url');
    assert(/connect-src 'self' https:\/\/stat\.contoh\.id https:\/\/kirim\.contoh\.id;/.test(r.headers.get('content-security-policy')));
  } finally { await um2.stop(); }
  const um3 = await startServer({ UMAMI_SCRIPT_URL: 'javascript:alert(1)', UMAMI_WEBSITE_ID: ID });
  try {
    const r = await client(um3.base).req('GET', '/');
    assert(!/data-website-id/.test(r.text) && !/javascript:/.test(r.headers.get('content-security-policy')), 'URL rusak → Umami mati');
    assert(/Umami/.test(um3.err()), 'peringatan di log');
  } finally { await um3.stop(); }

  for (const s of [srv, srv2, keep, again, um, um2, um3]) fs.rmSync(s.dir, { recursive: true, force: true });
  console.log('server OK');
})().catch(e => { console.error(e); process.exit(1); });
