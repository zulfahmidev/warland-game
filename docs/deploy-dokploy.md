# Server akun & deploy ke Dokploy

Game tetap berjalan sepenuhnya di browser. Server (`server/server.js`) hanya:
- menyajikan `index.html` dan `js/*.js`;
- menyimpan akun dan dunia tersimpan di SQLite (`/data/dunia.db`).

Tidak ada dependensi npm. Butuh Node ≥ 22.13, karena memakai `node:sqlite` bawaan.

Tanpa server, game tetap jalan: buka `index.html` langsung atau lewat server statis biasa. Fitur akun otomatis disembunyikan, dan Simpan/Muat File tetap bekerja.

## Menjalankan di laptop

```bash
npm start                      # http://localhost:3000, database di ./data/
PORT=8765 npm start            # port lain
```

## Deploy di Dokploy (Docker Compose)

**1. Buat service.** Di project Dokploy: **Create Service → Compose**.
- Provider: repo Git ini (branch `main`)
- Compose Path: `./docker-compose.yml`

Compose membangun image dari `Dockerfile` yang sama.

**2. Volume.** Tidak perlu diatur manual. Compose sudah mendefinisikan volume bernama `dunia-data` di `/data`, jadi akun dan dunia bertahan saat redeploy. Jangan hapus volume itu.

**3. Domain.** Tab **Domains → Add Domain**.
- Service Name: `dunia`
- Container Port: `3000`
- Aktifkan HTTPS (Let's Encrypt). Traefik di Dokploy yang mengurus sertifikat dan routing, jadi tidak perlu membuka port.

**4. Environment (opsional).** Nilai bawaan sudah aman. Ubah di tab **Environment** service Compose, misalnya `ALLOW_SIGNUP=0`, lalu **Deploy** ulang.

| Variabel | Bawaan | Arti |
|---|---|---|
| `ALLOW_SIGNUP` | `1` | `0` = tutup pendaftaran akun baru (akun lama tetap bisa masuk) |
| `MAX_USERS` | `50` | Batas jumlah akun |
| `MAX_SLOTS` | `10` | Batas dunia tersimpan per akun |
| `MAX_SAVE_MB` | `20` | Batas ukuran satu dunia (sebelum dikompres) |
| `SESSION_DAYS` | `30` | Lama sesi masuk bertahan |
| `TRUST_PROXY` | `1` (di Docker) | Percayai header `X-Forwarded-*` dari Traefik |
| `COOKIE_SECURE` | `auto` | `auto` = cookie `Secure` bila diakses lewat HTTPS |
| `UMAMI_SCRIPT_URL` | kosong | URL skrip Umami, misalnya `https://umami.domain-anda/script.js` |
| `UMAMI_WEBSITE_ID` | kosong | Website ID dari Umami (format UUID) |
| `UMAMI_HOST_URL` | kosong | Opsional: alamat tujuan kiriman data bila berbeda dari alamat skrip |

`TRUST_PROXY` dan `COOKIE_SECURE` sudah diatur di Dockerfile dan tidak perlu diubah.

Saran: setelah akun Anda (dan teman) dibuat, set `ALLOW_SIGNUP=0` lalu redeploy. Dengan begitu orang asing tidak bisa mendaftar.

**Analitik Umami (opsional).** Di Umami, buka **Settings → Websites → Add website**, isi domain game, lalu salin **Website ID**. Di tab **Environment** Dokploy, isi `UMAMI_SCRIPT_URL` dan `UMAMI_WEBSITE_ID`, lalu **Deploy** ulang. Server menyisipkan tag skrip Umami ke `index.html` dan menambahkan origin Umami ke CSP (`script-src` dan `connect-src`). Bila salah satu nilai tidak valid, analitik dimatikan dan log server mencatat peringatan. Tanpa variabel ini, atau saat `index.html` dibuka langsung, tidak ada analitik.

**5. Deploy.** Tekan **Deploy**. Status sehat bisa dicek di `https://domain-anda/api/health`, yang harus menjawab `{"ok":true}`. Dockerfile juga punya `HEALTHCHECK`.

## Cadangan

Semua data ada di volume `dunia-data`: `dunia.db`, ditambah `dunia.db-wal` dan `dunia.db-shm` saat server berjalan.
- Cadangkan lewat fitur backup volume Dokploy, atau salin ketiga file itu saat container dihentikan. Docker memberi nama volume itu dengan awalan nama project Compose, misalnya `<nama-project>_dunia-data`.
- Pemain juga selalu bisa **Simpan ke File** sebagai cadangan pribadi.

## Keamanan yang sudah ada

- **Password** di-hash dengan scrypt dan salt per akun.
- **Sesi:** token acak disimpan sebagai hash SHA-256. Cookie `HttpOnly` dan `SameSite=Lax`, ditambah `Secure` di HTTPS.
- **Perlindungan CSRF:** permintaan yang mengubah data wajib membawa header `X-Dunia: 1` dan berasal dari origin yang sama.
- **Batas percobaan:**
  - masuk: 10 kali gagal per nama atau 30 kali per IP dalam 15 menit;
  - pendaftaran: 5 per IP per jam.
- **Isolasi akun:** setiap dunia hanya bisa dibaca, ditimpa, atau dihapus oleh pemiliknya.
- **Unggahan:**
  - harus berupa simpanan Dunia Suku yang valid;
  - dibatasi ukurannya, termasuk perlindungan dari bom gzip;
  - nama dunia dibersihkan dari karakter HTML.
- **File statis:** hanya `index.html` dan `js/*.js` yang bisa diakses. Folder `server/`, `tests/`, `data/` dan `.git` tidak bisa diakses.
- **Header keamanan:** CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, dan HSTS di HTTPS.

## API (untuk referensi)

| Metode & path | Isi |
|---|---|
| `GET /api/health` | `{ok:true}` |
| `GET /api/me` | `{user:{name}\|null, signup, limits:{slots, mb}}` |
| `POST /api/register` · `POST /api/login` | `{name, password}` → cookie sesi |
| `POST /api/logout` | menghapus sesi |
| `GET /api/saves` | daftar dunia milik akun: `{id, name, meta, size, updated}` |
| `POST /api/saves` | teks simpanan (boleh `Content-Encoding: gzip`). Nama opsional di header `X-Save-Name` (URI-encoded) |
| `GET / PUT / DELETE /api/saves/:id` | muat / timpa / hapus |

Isi yang disimpan persis sama dengan file `.json` hasil Simpan ke File. Karena itu aturan kompatibilitas di `docs/kompatibilitas-simpanan.md` berlaku sama: dunia lama di database diperbarui otomatis di browser saat dimuat.
