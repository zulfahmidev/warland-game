'use strict';
// ===================== UTILITAS =====================
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const chance = p => Math.random() < p;
const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
const distf = (ax, ay, bx, by) => Math.sqrt(dist2(ax, ay, bx, by));
// posisi tergambar di antara dua tick simulasi; lompatan (masuk/keluar bangunan, unstick) tidak dihaluskan
// pusat kamera (px dunia) supaya layar tidak menampilkan area di luar dunia; dunia lebih kecil dari layar → di tengah
// padX/padY (px layar): ruang tambahan agar tepi dunia bisa ditarik keluar dari bawah panel HUD
function clampCamPos(cx, cy, z, sw, sh, ww, wh, padX = 0, padY = 0) {
  const hw = sw / 2 / z, hh = sh / 2 / z, px = padX / z, py = padY / z;
  return [hw * 2 >= ww ? ww / 2 : clamp(cx, hw - px, ww - hw + px), hh * 2 >= wh ? wh / 2 : clamp(cy, hh - py, wh - hh + py)];
}
const interpPos = (px, py, x, y, a, maxJump2 = 2.25) => px === undefined || dist2(px, py, x, y) > maxJump2 ? [x, y] : [px + (x - px) * a, py + (y - py) * a];

function mulberry32(a) {
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function makeNoise(rng, scale, w, h) {
  const gw = Math.ceil(w / scale) + 3, gh = Math.ceil(h / scale) + 3, g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = rng();
  const sm = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = x / scale, fy = y / scale, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
    const v = (a, b) => g[b * gw + a];
    const a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * tx;
    const b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * tx;
    return a + (b - a) * ty;
  };
}

// Min-heap dengan array paralel (cepat untuk A*)
class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  clear() { this.k.length = 0; this.v.length = 0; }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, top = v[0], lk = k.pop(), lv = v.pop(), n = k.length;
    if (n) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i, mk = lk;
        if (l < n && k[l] < mk) { m = l; mk = k[l]; }
        if (r < n && k[r] < mk) { m = r; mk = k[r]; }
        if (m === i) break;
        k[i] = k[m]; v[i] = v[m]; i = m;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

// ---------- Warna ----------
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function rgbHex(r, g, b) { return '#' + ((1 << 24) | (clamp(r | 0, 0, 255) << 16) | (clamp(g | 0, 0, 255) << 8) | clamp(b | 0, 0, 255)).toString(16).slice(1); }
function shade(h, f) { const [r, g, b] = hexRgb(h); return f >= 0 ? rgbHex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f) : rgbHex(r * (1 + f), g * (1 + f), b * (1 + f)); }
function rgba(h, a) { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; }

// ---------- Nama ----------
const NAMES_M = ['Budi', 'Agus', 'Joko', 'Rudi', 'Dimas', 'Bayu', 'Eko', 'Arif', 'Hendra', 'Wawan', 'Andi', 'Rizki', 'Fajar', 'Gilang', 'Tono', 'Slamet', 'Yusuf', 'Bima', 'Arya', 'Dani', 'Galih', 'Raka', 'Seno', 'Teguh', 'Umar', 'Wira', 'Yoga', 'Haris', 'Iwan', 'Kusno', 'Lukman', 'Panji', 'Satria', 'Tirta', 'Jaka', 'Banyu', 'Damar', 'Elang', 'Guntur', 'Langit'];
const NAMES_F = ['Sari', 'Dewi', 'Rina', 'Wati', 'Ayu', 'Putri', 'Lestari', 'Ani', 'Maya', 'Indah', 'Nia', 'Tari', 'Wulan', 'Ratih', 'Kirana', 'Melati', 'Sekar', 'Laras', 'Intan', 'Citra', 'Dian', 'Fitri', 'Gita', 'Hana', 'Kartika', 'Lintang', 'Mawar', 'Nur', 'Puspa', 'Rara', 'Sinta', 'Tiara', 'Asih', 'Bunga', 'Cahya', 'Embun', 'Kenanga', 'Pelangi', 'Senja', 'Surya'];

const FACTION_DEFS = [
  { name: 'Suku Arunika',  color: '#e04848', agg: 0.85, def: 0.4, exp: 0.6, ind: 0.5 },
  { name: 'Klan Bayu',     color: '#3f7fe0', agg: 0.4,  def: 0.6, exp: 0.5, ind: 0.85 },
  { name: 'Kaum Karang',   color: '#e8c030', agg: 0.5,  def: 0.9, exp: 0.4, ind: 0.6 },
  { name: 'Suku Rimba',    color: '#2fb35a', agg: 0.55, def: 0.5, exp: 0.9, ind: 0.5 },
  { name: 'Klan Senja',    color: '#ef8a2f', agg: 0.7,  def: 0.5, exp: 0.7, ind: 0.6 },
  { name: 'Kaum Kabut',    color: '#9a5ad8', agg: 0.3,  def: 0.7, exp: 0.5, ind: 0.9 },
  { name: 'Suku Samudra',  color: '#24b8c8', agg: 0.6,  def: 0.6, exp: 0.6, ind: 0.6 },
  { name: 'Klan Mawar',    color: '#e060a8', agg: 0.65, def: 0.45, exp: 0.75, ind: 0.55 },
];
const NOMAD_NAMES = ['Suku Pengembara', 'Kaum Gurun', 'Klan Lembah', 'Suku Bukit', 'Kaum Pesisir', 'Klan Badai', 'Suku Fajar', 'Kaum Rantau'];
const NOMAD_COLORS = ['#c8c8c8', '#b07a4a', '#7ac04a', '#d84a7a', '#4ac0a0', '#a0a0ff', '#ffb070', '#70d0ff'];
