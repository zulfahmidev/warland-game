# Rancangan: Keseimbangan naik-turun & bencana

Tanggal: 2026-11-29 · Status: menunggu persetujuan

## Maksud

Dunia Suku adalah game tonton: semua suku dijalankan AI. Saat ini suku terkuat cenderung terus membesar. Ia menang perang, menyerap penyintas, dan karena batas 14 suku sepanjang sejarah (`trySpawnNomads`, `js/sim.js`), lama-lama tidak ada suku baru lagi. Ujungnya satu suku menguasai dunia dan cerita berhenti.

Pemilik game ingin dunia yang **naik-turun**. Semua suku tetap ingin berkuasa, bahkan menjadi satu-satunya. Tetapi yang kuat tetap bisa dikalahkan, dan desa baru atau desa yang tumbuh kembali punya jalan untuk menjadi kuat, bahkan nomor satu lagi. Ditambah **bencana alam** sebagai kejutan yang bisa menjatuhkan siapa saja.

## Sasaran

- Kejatuhan suku kuat datang **dari dalam** (kerusuhan, pemberontakan, krisis pengganti) **dan dari luar** (koalisi nyata, bencana yang lebih berat untuk suku besar). Ini pilihan C dari pemilik.
- Suku kecil atau baru punya keunggulan tumbuh (semangat perintis).
- Suku baru (pengembara, pemberontak, suku lama yang bangkit) bisa terus muncul sepanjang dunia berjalan.
- Ada lima bencana: kemarau, banjir, kebakaran, wabah, dan musim dingin ganas. Semuanya bagian dari simulasi: tersimpan di file dunia, bisa diuji di Node, dan didatangi kamera mode sinema.

**Ukuran berhasil**, diukur dengan uji rendam tanpa layar (lihat Pengujian):
- posisi nomor satu berganti beberapa kali dalam satu dunia;
- pernah ada suku yang lahir setelah awal dunia (pengembara, pemberontak, atau yang bangkit) masuk tiga besar;
- di akhir dunia masih ada minimal dua suku hidup.

## Bukan sasaran

- **Kekuatan dewa untuk pemain** (petir, berkah, dan sebagainya). Pemilik menundanya, jadi pemain tetap murni pengamat. Sistem bencana sebaiknya bisa dipicu dari satu fungsi (`startDisaster(kind, x, y)`) supaya kelak mudah dipakai fitur itu, tapi tidak ada UI pemicunya sekarang.
- Perdagangan, upeti, umur dan keturunan warga, dan layar sejarah. Ini usulan lain yang belum dipilih.
- Menyeimbangkan ulang ekonomi atau perang yang sudah ada di luar yang disebut di sini.

## Anti-sasaran (dianggap gagal walau secara teknis jalan)

- Dunia jadi **kacau tanpa pola**: suku terus pecah sampai semuanya kecil, atau bencana datang terlalu sering sehingga tidak ada suku yang sempat besar. Naik-turun harus terasa sebagai siklus: tumbuh → jaya → retak → jatuh → yang lain naik.
- Suku besar **dihukum otomatis** tanpa sebab yang terlihat. Setiap kejatuhan harus punya alasan yang tercatat di kronik ("kerusuhan karena perang berkepanjangan", "wabah dari medan perang").
- Dunia lama tidak bisa dibuka atau berperilaku rusak.
- Laptop pemilik terbebani: simulasi tidak boleh terasa lebih berat, dan uji rendam dijalankan hati-hati.

## Batasan

- Vanilla JS dan skrip global tanpa build. Inti simulasi (util/world/sim/ai/save, ditambah file bencana baru) harus tanpa DOM. Urutan muat di `index.html` dan `tests/syntax.test.js` diperbarui untuk file baru.
- Teks UI, kronik, dan komentar kode dalam bahasa Indonesia.
- **Kompatibilitas simpanan** (`docs/kompatibilitas-simpanan.md`):
  - field baru hanya ditambahkan di `makeFaction`, `makeUnit`, `makeBuilding` (`js/sim.js`) dan `worldDefaults` (`js/world.js`);
  - nilai bawaan harus benar untuk dunia lama. Contoh: `origin` unit bawaannya `-1`, bukan id faksi, karena template simpanan memakai faksi 0;
  - tidak perlu menaikkan `SAVE_VERSION` selama tidak ada field yang berubah arti.
- Id faksi = indeks di `S.factions`. Faksi mati tetap ada di array. Ini dipertahankan: faksi baru selalu mendapat id baru, dan id lama tidak dipakai ulang.
- Performa: logika baru berjalan per detik simulasi atau lebih jarang, dan hanya pada entitas yang terlibat (unit sakit, bangunan terbakar). Tidak boleh ada pemindaian semua unit × semua unit.
- Pengujian mengikuti catatan pemilik: berurutan, `nice -n 15`, uji pendek saat iterasi, suite penuh hanya sebelum commit. Uji rendam panjang tidak masuk suite.

## Pendekatan (sudah dipilih)

Yang dipertimbangkan:
1. **Bertahap dalam tiga fase di dalam simulasi**: tekanan luar → bencana → kejatuhan dari dalam, satu commit per fase. **Dipilih.** Keseimbangan sulit ditebak, dan memasukkan semuanya sekaligus membuat penyebab kekacauan tidak bisa dilacak.
2. **Sekadar mengubah angka yang ada** (koalisi lebih kuat, perang lebih mahal). Ditolak karena tidak menghasilkan siklus naik-turun.
3. **Bencana sebagai skrip cerita di mode sinema.** Ditolak karena tidak masuk simulasi, tidak tersimpan, dan tidak bisa diuji.

## Rancangan

### Fase 1: tekanan dari luar

**1a. Suku baru tanpa batas sejarah.**
- Hapus syarat `S.factions.length >= 14`.
- Batas suku hidup bersamaan:
  - pengembara tetap memakai `S.maxFactions`;
  - pemberontakan (fase 3) boleh melampauinya sampai `S.maxFactions + 2`.
- Nama: pengembara yang namanya sudah dipakai suku hidup mendapat nama dari generator sederhana (awalan × akar kata, misalnya "Kaum Rimba", "Klan Karang"). Tidak boleh ada dua suku **hidup** bernama sama.
- Warna: pilih warna yang paling jauh dari warna suku hidup lainnya, dari palet yang sedikit diperluas.
- UI yang menampilkan semua faksi harus tetap rapi saat jumlah faksi mati mencapai puluhan:
  - daftar suku di panel (`ui.js` sekitar baris 93) hanya menampilkan beberapa suku mati terakhir, atau melipatnya;
  - tabel statistik akhir;
  - garis grafik `S.history`.

**1b. Semangat perintis.**
- Suku yang kekuatannya (`powerOf`) di bawah rata-rata suku hidup mendapat bonus:
  - `b = clamp((rata2 − kekuatan) / rata2, 0, 1)`;
  - jeda kelahiran dikali `(1 − 0,4·b)`;
  - laju mengumpulkan dan bertani dikali `(1 + 0,3·b)`.
- Bonus dihitung ulang tiap beberapa detik dan disimpan di faksi (`f.spirit`). Hilang dengan sendirinya saat suku menyusul.
- Angka di atas titik awal, disetel lewat uji rendam.

**1c. Koalisi yang nyata.** Berlaku selama ada `dominantFaction()`:
- sekutu anggota koalisi yang diserang suku dominan ikut berperang dengan peluang tinggi (sekitar 0,9, bukan 0,6);
- anggota koalisi yang sudah bersekutu sesekali menyatakan perang bersama terhadap suku dominan bila gabungan kekuatan mereka mendekati kekuatan dominan. Kroniknya: "… bersatu menyerang …";
- perang antara dua suku non-dominan lebih mudah berakhir damai (peluang damai naik);
- suku dominan yang sedang berperang di dua front atau lebih menanggung kerusuhan (fase 3).

### Fase 2: bencana (`js/bencana.js`, file baru, tanpa DOM)

**Struktur.**
- `S.disasters` adalah daftar bencana aktif `{ kind, x, y, r, f, t0, until, … }` (field dunia baru di `worldDefaults`).
- Pemeriksaan dunia sekali per hari simulasi memutuskan apakah bencana baru dimulai:
  - rata-rata satu bencana tiap ±4 hari, atau kira-kira satu per musim;
  - tidak boleh lebih dari satu bencana besar aktif bersamaan.
- Suku sasaran (untuk wabah, kebakaran, banjir) dipilih dengan bobot `kekuatan^1,5`, jadi suku besar lebih sering kena tapi tidak selalu.
- `startDisaster(kind, x, y)` bisa dipanggil langsung oleh uji dan kelak oleh kekuatan dewa.
- Setiap awal dan akhir bencana ditulis di kronik. Kata kuncinya ditambahkan ke regex sorotan `js/director.js` (`DIR_HI`/`DIR_MID`) dan `TOAST_RE` di `js/ui.js`.
- Ada opsi **Bencana: Normal / Jarang / Mati** di layar Dunia Baru (bawaan Normal), disimpan sebagai `S.disasterLevel`. Dunia lama mendapat Normal.

**Jenis bencana.**

| Bencana | Kapan | Efek | Berakhir |
|---|---|---|---|
| Kemarau | Musim panas | Ladang ×0,3, semak tidak tumbuh, cuaca dipaksa cerah, peluang kebakaran naik | 2–3 hari |
| Banjir | Peta sungai/kepulauan, terutama setelah hujan musim semi | Satu kawasan tepi air (radius ±8 petak): ladang di sana kehilangan panen dan rusak, bangunan dalam 2 petak dari air kehilangan HP. Warga di sana mengungsi sebentar. Medan tidak berubah | ±1 hari |
| Kebakaran | Paling sering saat kemarau/musim panas, berawal di bangunan atau hutan | Bangunan terbakar (`b.fire`) kehilangan HP tiap detik dan bisa merambat ke bangunan atau pohon dalam ±1,5 petak, jadi desa padat lebih rentan. Pohon terbakar hilang lalu tumbuh lagi (`S.saplings`). Hujan memadamkan. Warga terdekat milik suku itu berhenti bekerja untuk memadamkan (mengurangi `b.fire`) | Saat api habis |
| Wabah | Suku dengan penduduk ≥ ±25 | Unit sakit (`u.sick`) bergerak dan bekerja lebih lambat dan kehilangan HP pelan. Menular ke unit dalam ±1,5 petak; peluangnya naik di tempat ramai. Bisa menular ke suku lain lewat pertempuran, kapal, atau warga yang bertemu. Sembuh setelah ±1,5 hari lalu kebal sementara (`u.immune`). Sebagian kecil meninggal | Saat tidak ada yang sakit |
| Musim dingin ganas | Diumumkan di akhir musim gugur | Lapar lebih cepat, kelahiran lebih lambat, dan ladang tetap beku di awal musim semi (`S.frostUntil`; pemeriksaan ladang memakai helper `farmsFrozen()`, bukan `seasonIdx() === 3`). Jam musim tidak diubah | ±2 hari masuk musim semi |

**Tampilan.** Ini panggilan perancang, dan detailnya diserahkan ke pembangun:
- api dan asap di bangunan terbakar (partikel yang sudah ada);
- penanda kecil di atas unit sakit;
- lapisan biru di petak yang kebanjiran;
- rumput agak menguning saat kemarau;
- ikon bencana aktif di bar atas di samping ikon cuaca.

Suara memakai efek yang sudah ada. Suara baru tidak wajib.

**Reaksi AI.** Cukup yang wajar dan sederhana:
- warga memadamkan api;
- warga mengungsi dari banjir;
- suku yang terkena wabah tidak memulai serangan baru selama wabah;
- AI menimbun pangan sedikit lebih banyak saat musim dingin ganas diumumkan.

### Fase 3: kejatuhan dari dalam

**Kerusuhan (`f.unrest`, 0–100).**
- Setiap ±30 detik, kerusuhan bergerak mendekati nilai sasaran.
- Penambah sasaran:
  - **ukuran:** porsi kekuatan dunia di atas 25% → `(porsi − 0,25) × 120`;
  - **desa jauh:** tiap balai di luar daratan asal atau lebih dari ±30 petak dari pusat → +8;
  - **taklukan baru:** porsi unit yang diserap dalam ±5 hari terakhir × 40, memudar linier menurut umur penyerapan (`u.originT`). Tanpa pemudaran, suku yang pernah menaklukkan akan resah selamanya karena warga tidak menua. *(panggilan perancang)*;
  - **perang panjang:** perang lebih dari 4 hari → +10, berperang di dua front atau lebih → +10;
  - **kelaparan:** +15;
  - **wabah aktif:** +10.
- Pengurang sasaran:
  - damai dan pangan berlimpah → −10;
  - kepala suku hidup → −5.
- Angka ini titik awal dan disetel lewat uji rendam.
- Panel suku menampilkan tanda kerusuhan bila tinggi (misalnya "😠 Rakyat resah"), dan kroniknya muncul sekali saat melewati ambang.

**Asal unit (`u.origin`).**
- Bawaan `-1` (warga asli).
- Saat `eliminateFaction` memindahkan penyintas ke penakluk, set `origin` = id suku yang ditaklukkan, kecuali unit itu sudah punya origin. `originT` = waktu penyerapan, bawaan `0`.
- `origin` tidak memudar. Kebangkitan suku lama tetap memakainya berapa pun lamanya, dan hanya sumbangan kerusuhannya yang memudar.
- Anak yang lahir selalu asli.

**Pemberontakan.**
- Syarat:
  - kerusuhan ≥ 70 selama ≥ 1 hari;
  - suku punya ≥ 2 balai;
  - jumlah suku hidup < `S.maxFactions + 2`.
- Peluang ±35% per hari.
- Desa yang memisahkan diri: balai selain pusat yang paling jauh dari pusat, atau yang paling banyak dihuni unit ber-origin sama.
- Yang ikut pergi:
  - bangunan yang balai terdekatnya adalah balai itu (termasuk tembok dan bangunan setengah jadi);
  - unit yang rumahnya di bangunan itu atau yang berada di radius ±12 petak dari balai itu, kecuali unit yang sedang ikut kampanye militer atau berada di kapal;
  - sebagian prajurit di sekitar membelot dengan peluang ±50%.
- Faksi baru:
  - mendapat sumber daya sebanding porsi penduduknya;
  - kepala suku baru diambil dari unit terbaik yang membelot (seperti logika pengganti kepala yang ada);
  - kepribadian acak dengan ambisi tinggi;
  - langsung **berperang** dengan suku induk (hubungan −60).
- Kerusuhan suku induk turun ±30 (tekanan terlepas).
- Kronik: "🔥 Desa … memberontak terhadap X dan berdiri sebagai Y!"
- Wilayah, rute perbatasan, dan kampanye yang terpengaruh ditandai kotor atau dibatalkan dengan benar.

**Kebangkitan suku lama.**
- Bila ≥ 40% unit pemberontak ber-origin sama dengan suku yang sudah mati, faksi baru memakai **nama dan warna** suku itu (dengan id baru dan `f.revives = idLama`), kepribadiannya mendekati suku lama, dan dendamnya terhadap suku induk lebih besar.
- Kronik: "🔥 Suku X bangkit kembali dan melepaskan diri dari Y!"

**Krisis pengganti.**
- Saat kepala suku gugur di suku dengan ≥ 40 jiwa dan (≥ 2 balai atau kerusuhan ≥ 40), ada peluang ±40% terjadi perebutan kuasa.
- Mekanismenya memakai jalur pemberontakan yang sama (desa terjauh memisahkan diri di bawah "penuntut takhta") dengan kronik berbeda.
- Kalau tidak terjadi, pergantian kepala berjalan seperti sekarang.

### Kompatibilitas

Field baru:
- **faksi:** `spirit`, `unrest`, `unrestHi`, `revives`;
- **unit:** `origin`, `originT`, `sick`, `immune`;
- **bangunan:** `fire`;
- **dunia:** `disasters`, `disasterLevel`, `frostUntil`, `nextDisaster`.

Semuanya dengan bawaan yang aman untuk dunia lama. Uji kompatibilitas yang ada (`tests/compat.test.js`, contoh `tests/fixtures/save-v*.json`) harus tetap lulus. Satu uji baru memastikan dunia lama yang dimuat bisa mengalami bencana dan pemberontakan tanpa error.

## Pengujian

- **Uji unit per fase** (ringan, dunia kecil, fungsi dipanggil langsung, gaya `tests/ambition.test.js`):
  - **fase 1** (`tests/keseimbangan.test.js`): pengembara muncul setelah 14+ faksi pernah ada, nama hidup unik, bonus perintis naik dan turun, koalisi ikut perang;
  - **fase 2** (`tests/bencana.test.js`): tiap bencana bisa dimulai lewat `startDisaster`, efeknya terlihat dan berakhir, api merambat dan padam oleh hujan, wabah menular dan sembuh, level "Mati" berarti tidak ada bencana acak;
  - **fase 3** (`tests/pemberontakan.test.js`): kerusuhan naik dari sebab-sebabnya, pemberontakan memindahkan bangunan dan unit yang benar dan memulai perang, kebangkitan memakai nama lama, krisis pengganti.
- **Uji rendam** `tests/soak/keseimbangan.js` (bukan `*.test.js`, tidak masuk suite):
  - 3 dunia × ±10 tahun dunia (200 hari) pada peta sedang, dijalankan **berurutan** dengan `nice -n 15`;
  - dicetak per dunia: berapa kali nomor satu berganti (pemimpin berbeda bertahan ≥ 2 hari berturut-turut baru dihitung), suku baru yang pernah masuk tiga besar, jumlah pemberontakan dan bencana per jenis, dan jumlah suku hidup di akhir;
  - "nomor satu" diukur dengan `powerOf`;
  - pendatang baru dihitung masuk tiga besar hanya bila bertahan di sana ≥ 2 hari berturut-turut. Pemberontak tidak lolos otomatis pada hari ia memisahkan diri;
  - **target:** rata-rata ≥ 2 pergantian nomor satu per dunia, minimal satu dunia dengan pendatang baru di tiga besar, dan ≥ 2 suku hidup di akhir setiap dunia;
  - **kapan jadi syarat:** target penuh hanya menjadi syarat setelah fase 3, karena fase 1 saja belum bisa menjatuhkan suku. Setelah fase 1 dan 2 cukup satu rendam pendek (1 dunia, ±3 tahun) sebagai pemeriksaan anti-sasaran: tidak kacau, bencana tidak terlalu sering, tidak ada error. *(panggilan perancang)*;
  - **bila target tidak tercapai** setelah menyetel angka-angka di dokumen ini: jangan commit fase 3 diam-diam, laporkan hasilnya ke pemilik dan tanyakan langkah berikutnya. Mengubah angka perang atau ekonomi lama tetap di luar cakupan. *(panggilan perancang)*;
  - beri tahu pemilik sebelum menjalankannya karena memakan beberapa menit CPU.
- Suite penuh dijalankan sebelum tiap commit fase.
- Cek singkat di browser setelah fase 2 dan 3: tampilan bencana, panel suku dengan banyak faksi mati, dan mode sinema mendatangi bencana atau pemberontakan.

## Diserahkan ke pembangun

- Angka-angka penyetelan (semua angka bertanda ± di atas adalah titik awal).
- Bentuk persis tampilan bencana, generator nama, dan pemilihan warna.
- Cara melipat faksi mati di panel.
- Detail reaksi AI selama masih sederhana dan tidak membuat unit macet.
