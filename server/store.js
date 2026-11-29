'use strict';
// Penyimpanan server: akun, sesi, dan dunia tersimpan (SQLite bawaan Node, satu file di DATA_DIR).
// Dunia disimpan apa adanya (teks JSON simpanan yang sama dengan file .json, dikompres gzip);
// pemeriksaan isi & pembaruan format lama tetap terjadi di browser saat dimuat (js/save.js).
const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto'), path = require('path'), fs = require('fs');

const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 64, SCRYPT, (e, k) => (e ? rej(e) : res(k))));
const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
const now = () => Date.now();

function openStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'dunia.db'));
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, hash BLOB NOT NULL, salt BLOB NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS saves (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, meta TEXT NOT NULL, data BLOB NOT NULL, size INTEGER NOT NULL, updated INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS saves_user ON saves(user_id);`);
  const q = {
    userByName: db.prepare('SELECT id, name, hash, salt FROM users WHERE name = ?'),
    userCount: db.prepare('SELECT COUNT(*) AS n FROM users'),
    addUser: db.prepare('INSERT INTO users (name, hash, salt, created) VALUES (?, ?, ?, ?)'),
    addSession: db.prepare('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)'),
    session: db.prepare('SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?'),
    dropSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
    dropExpired: db.prepare('DELETE FROM sessions WHERE expires <= ?'),
    listSaves: db.prepare('SELECT id, name, meta, size, updated FROM saves WHERE user_id = ? ORDER BY updated DESC'),
    countSaves: db.prepare('SELECT COUNT(*) AS n FROM saves WHERE user_id = ?'),
    getSave: db.prepare('SELECT data FROM saves WHERE id = ? AND user_id = ?'),
    addSave: db.prepare('INSERT INTO saves (user_id, name, meta, data, size, updated) VALUES (?, ?, ?, ?, ?, ?)'),
    putSave: db.prepare('UPDATE saves SET name = COALESCE(?, name), meta = ?, data = ?, size = ?, updated = ? WHERE id = ? AND user_id = ?'),
    delSave: db.prepare('DELETE FROM saves WHERE id = ? AND user_id = ?'),
  };
  // hash tiruan: nama yang tidak ada tetap butuh waktu yang sama (tidak membocorkan nama terdaftar)
  const dummy = { salt: crypto.randomBytes(16), hash: null };

  return {
    userCount: () => q.userCount.get().n,
    async createUser(name, password) {
      const salt = crypto.randomBytes(16), hash = await scrypt(password, salt);
      try { return { id: Number(q.addUser.run(name, hash, salt, now()).lastInsertRowid), name }; }
      catch (e) { if (/UNIQUE/.test(e.message)) return null; throw e; }
    },
    async checkUser(name, password) {
      const u = q.userByName.get(name);
      const k = await scrypt(password, u ? u.salt : dummy.salt);
      if (!u) return null;
      return crypto.timingSafeEqual(Buffer.from(u.hash), k) ? { id: u.id, name: u.name } : null;
    },
    // token mentah hanya di cookie; database menyimpan hash-nya
    newSession(userId, days) {
      const token = crypto.randomBytes(32).toString('base64url');
      q.addSession.run(sha256(token), userId, now() + days * 86400000);
      return token;
    },
    sessionUser: token => (token ? q.session.get(sha256(token), now()) || null : null),
    endSession: token => { if (token) q.dropSession.run(sha256(token)); },
    sweep: () => q.dropExpired.run(now()),
    listSaves: uid => q.listSaves.all(uid).map(s => ({ id: s.id, name: s.name, meta: JSON.parse(s.meta), size: s.size, updated: s.updated })),
    countSaves: uid => q.countSaves.get(uid).n,
    getSave: (uid, id) => { const r = q.getSave.get(id, uid); return r ? Buffer.from(r.data) : null; },
    addSave: (uid, name, meta, gz, size) => Number(q.addSave.run(uid, name, JSON.stringify(meta), gz, size, now()).lastInsertRowid),
    putSave: (uid, id, name, meta, gz, size) => q.putSave.run(name, JSON.stringify(meta), gz, size, now(), id, uid).changes > 0,
    delSave: (uid, id) => q.delSave.run(id, uid).changes > 0,
    close: () => db.close(),
  };
}
module.exports = { openStore };
