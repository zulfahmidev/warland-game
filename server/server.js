'use strict';
// Server Dunia Suku: menyajikan game (index.html + js/) dan API akun & simpanan dunia.
// Simulasi & rendering tetap 100% di browser; server hanya menyimpan teks simpanan per akun.
// Tanpa dependensi: node:http, node:sqlite, node:crypto, node:zlib (Node ≥ 22.13).
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { openStore } = require('./store');

const ROOT = path.join(__dirname, '..');
const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);
const intEnv = (k, d) => { const n = parseInt(env(k, ''), 10); return Number.isFinite(n) && n >= 0 ? n : d; };
const CFG = {
  port: intEnv('PORT', 3000),
  host: env('HOST', '0.0.0.0'),
  dataDir: path.resolve(env('DATA_DIR', path.join(ROOT, 'data'))),
  allowSignup: env('ALLOW_SIGNUP', '1') !== '0',
  maxUsers: intEnv('MAX_USERS', 50),
  maxSlots: intEnv('MAX_SLOTS', 10),
  maxSaveBytes: intEnv('MAX_SAVE_MB', 20) * 1024 * 1024,
  sessionDays: intEnv('SESSION_DAYS', 30),
  trustProxy: env('TRUST_PROXY', '0') === '1',   // di balik Traefik (Dokploy): percayai X-Forwarded-*
  cookieSecure: env('COOKIE_SECURE', 'auto'),     // auto: Secure bila permintaan datang lewat HTTPS
};
const COOKIE = 'ds_sid';

// ---------- file statis: hanya index.html & js/*.js ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
function staticMap() {
  const m = new Map([['/', 'index.html'], ['/index.html', 'index.html']]);
  for (const f of fs.readdirSync(path.join(ROOT, 'js'))) if (/^[\w.-]+\.js$/.test(f)) m.set('/js/' + f, 'js/' + f);
  return m;
}
const STATIC = staticMap();

// ---------- Umami (analitik, opsional) ----------
// Aktif hanya bila UMAMI_SCRIPT_URL & UMAMI_WEBSITE_ID diisi. Tag skrip disisipkan ke index.html saat disajikan,
// dan origin Umami diizinkan di CSP (script-src untuk skrip, connect-src untuk kiriman /api/send).
const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function umamiConfig() {
  const src = env('UMAMI_SCRIPT_URL', ''), id = env('UMAMI_WEBSITE_ID', ''), host = env('UMAMI_HOST_URL', '');
  if (!src && !id) return null;
  const url = s => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u : null; } catch (e) { return null; } };
  const su = url(src), hu = host ? url(host) : null;
  if (!su || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || (host && !hu)) {
    console.error('Umami: UMAMI_SCRIPT_URL / UMAMI_WEBSITE_ID / UMAMI_HOST_URL tidak valid, analitik dimatikan.');
    return null;
  }
  const hostUrl = hu ? hu.href.replace(/\/+$/, '') : null;
  const tag = `<script defer src="${escAttr(su.href)}" data-website-id="${escAttr(id)}"${hostUrl ? ` data-host-url="${escAttr(hostUrl)}"` : ''}></script>`;
  return { tag, origins: [...new Set([su.origin, (hu || su).origin])].join(' '), sig: crypto.createHash('sha1').update(tag).digest('hex').slice(0, 8) };
}
const UMAMI = umamiConfig();
const CSP = `default-src 'self'; script-src 'self' 'unsafe-inline'${UMAMI ? ' ' + UMAMI.origins : ''}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'${UMAMI ? ' ' + UMAMI.origins : ''}; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
function baseHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', CSP);
  if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
}
function serveStatic(req, res, pathname) {
  const rel = STATIC.get(pathname);
  if (!rel) return sendJson(res, 404, { error: 'Tidak ditemukan.' });
  let st;
  try { st = fs.statSync(path.join(ROOT, rel)); } catch (e) { return sendJson(res, 404, { error: 'Tidak ditemukan.' }); }
  const withUmami = UMAMI && rel === 'index.html';
  const etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}${withUmami ? '-' + UMAMI.sig : ''}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'no-cache'); // selalu dicek ulang → tidak ada skrip basi setelah pembaruan
  res.setHeader('Content-Type', MIME[path.extname(rel)]);
  if (req.headers['if-none-match'] === etag) { res.statusCode = 304; return res.end(); }
  let body = fs.readFileSync(path.join(ROOT, rel));
  if (withUmami) body = Buffer.from(body.toString('utf8').replace('</head>', UMAMI.tag + '\n</head>'), 'utf8');
  res.setHeader('Content-Length', body.length);
  res.end(req.method === 'HEAD' ? undefined : body);
}

// ---------- utilitas permintaan ----------
function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}
class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const firstHeader = v => String(v || '').split(',')[0].trim();
function isHttps(req) {
  if (CFG.cookieSecure === '1') return true;
  if (CFG.cookieSecure === '0') return false;
  return !!req.socket.encrypted || (CFG.trustProxy && firstHeader(req.headers['x-forwarded-proto']).toLowerCase() === 'https');
}
function clientIp(req) {
  if (CFG.trustProxy && req.headers['x-forwarded-for']) { const p = String(req.headers['x-forwarded-for']).split(','); return p[p.length - 1].trim(); } // dari proxy terdekat
  return req.socket.remoteAddress || '?';
}
function cookieToken(req) {
  const m = new RegExp('(?:^|;\\s*)' + COOKIE + '=([A-Za-z0-9_-]{20,100})').exec(req.headers.cookie || '');
  return m ? m[1] : null;
}
function setSession(req, res, token, maxAge) {
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`);
}
// permintaan yang mengubah data: wajib header khusus (memaksa preflight lintas situs) & origin sama
function checkSameOrigin(req) {
  if (req.headers['x-dunia'] !== '1') throw new HttpError(403, 'Permintaan ditolak.');
  const origin = req.headers.origin;
  if (origin) {
    const host = (CFG.trustProxy && firstHeader(req.headers['x-forwarded-host'])) || req.headers.host;
    let oh = null; try { oh = new URL(origin).host; } catch (e) { /* origin rusak */ }
    if (oh !== host) throw new HttpError(403, 'Permintaan ditolak.');
  }
}
// baca isi permintaan dengan batas; kelebihan dibuang lalu ditolak (supaya klien sempat menerima jawabannya)
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0, over = false;
    req.on('data', c => {
      n += c.length;
      if (n > limit) { over = true; chunks.length = 0; if (n > limit * 4 + 1048576) req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => (over ? reject(new HttpError(413, 'Data terlalu besar.')) : resolve(Buffer.concat(chunks))));
    req.on('error', reject);
  });
}
async function readJson(req) {
  const buf = await readBody(req, 8192);
  try { const o = JSON.parse(buf.toString('utf8') || '{}'); if (o && typeof o === 'object') return o; } catch (e) { /* di bawah */ }
  throw new HttpError(400, 'Data tidak valid.');
}

// ---------- batas percobaan (di memori) ----------
const hits = new Map();
function recent(key, windowMs) {
  const t = Date.now(), a = (hits.get(key) || []).filter(x => t - x < windowMs);
  if (a.length) hits.set(key, a); else hits.delete(key);
  return a;
}
const hit = key => { const a = hits.get(key) || []; a.push(Date.now()); hits.set(key, a); };
const LOGIN_WIN = 15 * 60000, LOGIN_PER_NAME = 10, LOGIN_PER_IP = 30, REG_WIN = 3600000, REG_PER_IP = 5;

// ---------- simpanan ----------
const cleanName = s => String(s || '').replace(/[\u0000-\u001f\u007f<>"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
function headerName(req) {
  const h = req.headers['x-save-name'];
  if (h === undefined) return null;
  let s = ''; try { s = decodeURIComponent(String(h)); } catch (e) { s = String(h); }
  return cleanName(s) || null;
}
// isi simpanan: teks JSON simpanan Dunia Suku (boleh dikirim ber-gzip). Hasil: { gz, size, meta }
async function readSave(req) {
  const raw = await readBody(req, CFG.maxSaveBytes);
  const enc = String(req.headers['content-encoding'] || '').toLowerCase();
  let text;
  if (enc === 'gzip') {
    try { text = (await gunzip(raw, { maxOutputLength: CFG.maxSaveBytes })).toString('utf8'); }
    catch (e) { throw e.code === 'ERR_BUFFER_TOO_LARGE' || e instanceof RangeError ? new HttpError(413, 'Dunia terlalu besar.') : new HttpError(400, 'Data terkompres rusak.'); }
  } else if (!enc || enc === 'identity') text = raw.toString('utf8');
  else throw new HttpError(415, 'Format kompresi tidak didukung.');
  let o = null; try { o = JSON.parse(text); } catch (e) { /* di bawah */ }
  if (!o || typeof o !== 'object' || o.game !== 'dunia-suku' || !Number.isInteger(o.v) || o.v < 1) throw new HttpError(400, 'Ini bukan simpanan Dunia Suku.');
  const m = o.meta && typeof o.meta === 'object' ? o.meta : {}, num = x => (Number.isFinite(+x) ? Math.max(0, Math.floor(+x)) : 0);
  const meta = { v: o.v, year: num(m.year), day: num(m.day), factions: num(m.factions), pop: num(m.pop), w: num(m.w), h: num(m.h) };
  const mt = o.data && o.data.mapType;
  if (typeof mt === 'string' && /^[a-z]{1,16}$/.test(mt)) meta.map = mt;
  const gz = enc === 'gzip' ? raw : await gzip(Buffer.from(text, 'utf8'));
  return { gz, size: Buffer.byteLength(text, 'utf8'), meta };
}
const gzip = (b, o) => new Promise((res, rej) => zlib.gzip(b, o || {}, (e, r) => (e ? rej(e) : res(r))));
const gunzip = (b, o) => new Promise((res, rej) => zlib.gunzip(b, o || {}, (e, r) => (e ? rej(e) : res(r))));

// ---------- API ----------
function makeApi(store) {
  const userOf = req => store.sessionUser(cookieToken(req));
  const needUser = req => { const u = userOf(req); if (!u) throw new HttpError(401, 'Silakan masuk dulu.'); return u; };
  const login = (req, res, u) => { setSession(req, res, store.newSession(u.id, CFG.sessionDays), CFG.sessionDays * 86400); return { user: { name: u.name } }; };
  const saveId = s => { const n = Number(s); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, 'Dunia tidak ditemukan.'); return n; };

  return async function api(req, res, pathname) {
    const method = req.method;
    if (method !== 'GET' && method !== 'HEAD') checkSameOrigin(req);
    if (pathname === '/api/health' && method === 'GET') return sendJson(res, 200, { ok: true });
    if (pathname === '/api/me' && method === 'GET') {
      const u = userOf(req);
      return sendJson(res, 200, { user: u ? { name: u.name } : null, signup: CFG.allowSignup && store.userCount() < CFG.maxUsers, limits: { slots: CFG.maxSlots, mb: CFG.maxSaveBytes / 1048576 } });
    }
    if (pathname === '/api/register' && method === 'POST') {
      const b = await readJson(req), ip = clientIp(req);
      if (!CFG.allowSignup) throw new HttpError(403, 'Pendaftaran akun sedang ditutup.');
      const name = typeof b.name === 'string' ? b.name.trim() : '', pw = typeof b.password === 'string' ? b.password : '';
      if (!/^[A-Za-z0-9_.-]{3,24}$/.test(name)) throw new HttpError(400, 'Nama 3–24 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.');
      if (pw.length < 8 || pw.length > 200) throw new HttpError(400, 'Password minimal 8 karakter.');
      if (store.userCount() >= CFG.maxUsers) throw new HttpError(403, 'Jumlah akun sudah mencapai batas server.');
      if (recent('reg|' + ip, REG_WIN).length >= REG_PER_IP) throw new HttpError(429, 'Terlalu banyak pendaftaran. Coba lagi nanti.');
      const u = await store.createUser(name, pw);
      if (!u) throw new HttpError(409, 'Nama itu sudah dipakai.');
      hit('reg|' + ip);
      return sendJson(res, 200, login(req, res, u));
    }
    if (pathname === '/api/login' && method === 'POST') {
      const b = await readJson(req), ip = clientIp(req);
      const name = typeof b.name === 'string' ? b.name.trim().slice(0, 24) : '', pw = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
      const kn = 'login|' + name.toLowerCase(), ki = 'loginip|' + ip;
      if (recent(kn, LOGIN_WIN).length >= LOGIN_PER_NAME || recent(ki, LOGIN_WIN).length >= LOGIN_PER_IP) throw new HttpError(429, 'Terlalu banyak percobaan masuk. Tunggu 15 menit.');
      const u = name && pw ? await store.checkUser(name, pw) : null;
      if (!u) { hit(kn); hit(ki); throw new HttpError(401, 'Nama atau password salah.'); }
      hits.delete(kn);
      return sendJson(res, 200, login(req, res, u));
    }
    if (pathname === '/api/logout' && method === 'POST') {
      store.endSession(cookieToken(req));
      setSession(req, res, '', 0);
      return sendJson(res, 200, { ok: true });
    }
    if (pathname === '/api/saves') {
      const u = needUser(req);
      if (method === 'GET') return sendJson(res, 200, { saves: store.listSaves(u.id) });
      if (method === 'POST') {
        const s = await readSave(req);
        if (store.countSaves(u.id) >= CFG.maxSlots) throw new HttpError(409, `Slot dunia penuh (maks. ${CFG.maxSlots}). Hapus atau timpa dunia lama.`);
        const name = headerName(req) || `Tahun ${s.meta.year} · Hari ${s.meta.day}`;
        return sendJson(res, 200, { id: store.addSave(u.id, name, s.meta, s.gz, s.size), name });
      }
    }
    const m = /^\/api\/saves\/([^/]+)$/.exec(pathname);
    if (m) {
      const u = needUser(req), id = saveId(m[1]);
      if (method === 'GET') {
        const gz = store.getSave(u.id, id);
        if (!gz) throw new HttpError(404, 'Dunia tidak ditemukan.');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) { res.setHeader('Content-Encoding', 'gzip'); return res.end(gz); }
        return res.end(await gunzip(gz));
      }
      if (method === 'PUT') {
        const s = await readSave(req);
        if (!store.putSave(u.id, id, headerName(req), s.meta, s.gz, s.size)) throw new HttpError(404, 'Dunia tidak ditemukan.');
        return sendJson(res, 200, { id });
      }
      if (method === 'DELETE') {
        if (!store.delSave(u.id, id)) throw new HttpError(404, 'Dunia tidak ditemukan.');
        return sendJson(res, 200, { ok: true });
      }
    }
    throw new HttpError(404, 'Tidak ditemukan.');
  };
}

// ---------- jalankan ----------
function main() {
  const store = openStore(CFG.dataDir);
  const api = makeApi(store);
  const server = http.createServer(async (req, res) => {
    let pathname = '/';
    try { pathname = new URL(req.url, 'http://x').pathname; } catch (e) { /* biarkan '/' */ }
    baseHeaders(req, res);
    try {
      if (pathname.startsWith('/api/')) await api(req, res, pathname);
      else if (req.method === 'GET' || req.method === 'HEAD') serveStatic(req, res, pathname);
      else sendJson(res, 405, { error: 'Metode tidak didukung.' });
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(new Date().toISOString(), req.method, pathname, e);
      if (!res.headersSent) sendJson(res, e instanceof HttpError ? e.code : 500, { error: e instanceof HttpError ? e.message : 'Kesalahan server.' });
      else res.destroy();
    }
  });
  server.requestTimeout = 120000;
  const sweep = setInterval(() => { store.sweep(); for (const k of hits.keys()) recent(k, REG_WIN); }, 600000);
  sweep.unref();
  server.listen(CFG.port, CFG.host, () => console.log(`DUNIA_LISTEN ${server.address().port}`));
  const stop = () => { clearInterval(sweep); server.close(() => { store.close(); process.exit(0); }); server.closeAllConnections(); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
if (require.main === module) main();
module.exports = { CFG };
