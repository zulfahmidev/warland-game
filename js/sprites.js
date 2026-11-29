'use strict';
// ===================== SPRITE PIXEL ART =====================
// Semua sprite digambar secara prosedural (piksel) lalu di-cache ke canvas.
const SPR_CACHE = new Map();
function pixCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function fromMap(rows, pal) {
  const h = rows.length, w = rows[0].length, c = pixCanvas(w, h), x = c.getContext('2d');
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
    const ch = rows[y][i];
    if (ch === '.' || !pal[ch]) continue;
    x.fillStyle = pal[ch]; x.fillRect(i, y, 1, 1);
  }
  return c;
}
const SKINS = ['#f3cfa6', '#e2b080', '#c48a5a', '#9a6440'];
const HAIRS = ['#2a1c12', '#5a3a1e', '#151515', '#8a6a3a'];

// ---------- Peta piksel karakter (menghadap kanan) ----------
const LEGS_STAND = ['..pp.pp.', '..pp.pp.', '..bb.bb.'];
const LEGS_WALK = ['..pp.pp.', '.pp...pp', '.bb...bb'];
const MAPS = {
  warga: [
    '...hhh..',
    '..hhhhh.',
    '..hsese.',
    '..sssss.',
    '...sss..',
    '..CCCCC.',
    '.sCCCCCs',
    '.sCCCCCs',
    '..ccccc.',
  ],
  wargaF: [
    '...hhh..',
    '..hhhhh.',
    '.hhsese.',
    '.hhssss.',
    '.hh.sss.',
    '..CCCCC.',
    '.sCCCCCs',
    '.sCCCCCs',
    '..CCCCC.',
  ],
  prajurit: [
    '..mmmm..',
    '.mmmmmm.',
    '..msese.',
    '..sssss.',
    '...sss..',
    '..mCCCm.',
    'CCmCCCms',
    'CcmCCCm.',
    'CC.ccc..',
  ],
  pemanah: [
    '..cccc.w',
    '.cccccw.',
    '.ccsesw.',
    '..ssssw.',
    '...sssw.',
    '..CCCCw.',
    '.sCCCCw.',
    '.sCCCCCw',
    '..ccccc.',
  ],
  kepala: [
    '..y.y.y.',
    '..yyyyy.',
    '..hsese.',
    '..sssss.',
    '...sss..',
    '.CCyyyC.',
    'CsCCCCCs',
    'CsCCCCCs',
    'CCccccc.',
  ],
};
const KNIGHT = {
  stand: [
    '....mmm.....',
    '...mmmmm....',
    '....msese...',
    '....ssss....',
    '...CCCCC....',
    '..sCCCCCs.RR',
    'rrrrCCCrrrRr',
    'rrrrrrrrrrr.',
    '.rrrrrrrrr..',
    '.r.r...r.r..',
    '.r.r...r.r..',
    '.R.R...R.R..',
  ],
  walk: [
    '....mmm.....',
    '...mmmmm....',
    '....msese...',
    '....ssss....',
    '...CCCCC....',
    '..sCCCCCs.RR',
    'rrrrCCCrrrRr',
    'rrrrrrrrrrr.',
    '.rrrrrrrrr..',
    'r...r.r...r.',
    'r...r.r...r.',
    'R...R.R...R.',
  ],
};
const CHILD = {
  stand: ['.hhh..', 'hhhhh.', 'hsese.', '.sss..', '.CCC..', 'sCCCs.', '.p.p..', '.b.b..'],
  walk:  ['.hhh..', 'hhhhh.', 'hsese.', '.sss..', '.CCC..', 'sCCCs.', 'p...p.', 'b...b.'],
};
const DEER = {
  stand: ['........RR', '.......RrR', '.......rre', '.rrrrrrrr.', 'rrWrrWrrr.', '.rrrrrrr..', '.r.r..r.r.', '.R.R..R.R.'],
  walk:  ['........RR', '.......RrR', '.......rre', '.rrrrrrrr.', 'rrWrrWrrr.', '.rrrrrrr..', 'r..r.r...r', 'R..R.R...R'],
};

function unitPalette(fc, v) {
  return {
    h: HAIRS[(v >> 2) & 3], s: SKINS[v & 3], e: '#1a1a1a', C: fc, c: shade(fc, -0.35), p: '#4a3a2c', b: '#2a1d14',
    m: '#b8bec8', M: '#7a828e', w: '#8a5a2b', y: '#f2c230', W: '#f4f0e8', r: '#8b5a2b', R: '#5a3418',
  };
}
// mengembalikan canvas sprite karakter
function unitSprite(type, fcolor, v, walk) {
  const key = `u|${type}|${fcolor}|${v}|${walk ? 1 : 0}`;
  let c = SPR_CACHE.get(key);
  if (c) return c;
  const pal = unitPalette(fcolor, v);
  if (type === 'ksatria') c = fromMap(walk ? KNIGHT.walk : KNIGHT.stand, pal);
  else if (type === 'anak') c = fromMap(walk ? CHILD.walk : CHILD.stand, pal);
  else if (typeof UT !== 'undefined' && UT[type] && UT[type].naval) c = boatSprite(type, fcolor);
  else if (type === 'pendobrak') c = ramSprite(fcolor);
  else if (type === 'rusa') c = fromMap(walk ? DEER.walk : DEER.stand, { r: '#a8743e', R: '#6a4520', W: '#f0e6d0', e: '#111' });
  else {
    const base = type === 'warga' && (v & 16) ? MAPS.wargaF : (MAPS[type] || MAPS.warga);
    const legs = type === 'warga' && (v & 16) ? (walk ? ['..CCCCC.', '..s...s.', '.bb...bb'] : ['..CCCCC.', '...s.s..', '..bb.bb.']) : (walk ? LEGS_WALK : LEGS_STAND);
    c = fromMap(base.concat(legs), pal);
  }
  SPR_CACHE.set(key, c);
  return c;
}

// ---------- Pendobrak ----------
function ramSprite(fc) {
  const [c, x] = bctx(20, 15), wood = '#7a4e26', dark = '#4e3014';
  R(x, dark, 2, 4, 16, 2); R(x, shade(fc, -0.2), 3, 2, 14, 2); R(x, fc, 4, 1, 12, 1); // atap kulit berwarna suku
  R(x, wood, 3, 6, 2, 6); R(x, wood, 15, 6, 2, 6);                                    // rangka
  R(x, '#9a7040', 0, 8, 19, 3); R(x, '#6e6e74', 0, 8, 3, 3);                          // kayu pendobrak + kepala besi
  R(x, '#2e2e2e', 4, 12, 3, 3); R(x, '#2e2e2e', 13, 12, 3, 3);                        // roda
  return c;
}

// ---------- Kapal ----------
function boatSprite(type, fc) {
  const dk = shade(fc, -0.35), hull = '#7a4e26', hullD = '#4e3014', sail = '#f2ece0';
  let c, x;
  if (type === 'perahu') {
    [c, x] = bctx(16, 13);
    R(x, '#5a3a1e', 7, 1, 1, 8);                                   // tiang
    for (let r = 0; r < 6; r++) R(x, sail, 8, 2 + r, 1 + r, 1);    // layar segitiga
    R(x, hull, 1, 9, 14, 2); R(x, hull, 2, 11, 12, 1); R(x, hullD, 3, 12, 10, 1);
    R(x, fc, 2, 9, 12, 1);                                         // garis warna suku
  } else if (type === 'kapal') {
    [c, x] = bctx(24, 19);
    R(x, '#5a3a1e', 11, 0, 2, 12);
    R(x, sail, 5, 2, 14, 8); R(x, fc, 5, 5, 14, 2); R(x, '#d8d0c0', 5, 9, 14, 1);
    R(x, hull, 1, 13, 22, 3); R(x, hull, 3, 16, 18, 1); R(x, hullD, 4, 17, 16, 2);
    R(x, '#a07040', 3, 11, 6, 2); R(x, '#a07040', 15, 11, 6, 2);   // muatan
    R(x, dk, 1, 13, 22, 1);
  } else {
    [c, x] = bctx(24, 21);
    R(x, '#3a2a1a', 8, 0, 2, 13); R(x, '#3a2a1a', 15, 2, 2, 11);
    R(x, fc, 3, 2, 10, 8); R(x, dk, 3, 9, 10, 1); R(x, fc, 13, 4, 8, 7); R(x, dk, 13, 10, 8, 1);
    R(x, '#e8e0d0', 6, 4, 4, 2); R(x, '#e8e0d0', 15, 6, 3, 2);     // lambang
    R(x, fc, 10, 0, 4, 2);                                         // bendera
    R(x, '#4e3014', 1, 14, 22, 3); R(x, '#4e3014', 3, 17, 18, 2); R(x, '#2e1c0a', 4, 19, 16, 2);
    for (let k = 0; k < 5; k++) { R(x, '#c8c8d0', 3 + k * 4, 13, 3, 3); R(x, fc, 4 + k * 4, 14, 1, 1); } // perisai
  }
  return c;
}

// ---------- Bangunan ----------
const TS = 16;
function bctx(w, h) { const c = pixCanvas(w, h); const x = c.getContext('2d'); return [c, x]; }
function R(x, c, X, Y, W, H) { x.fillStyle = c; x.fillRect(X, Y, W, H); }
function roof(x, cx, top, rows, base, col) {
  for (let r = 0; r < rows; r++) {
    const half = base / 2 - (rows - 1 - r) * (base / 2) / rows;
    R(x, r % 3 === 2 ? shade(col, -0.25) : r % 3 === 0 ? shade(col, 0.12) : col, Math.round(cx - half), top + r, Math.round(half * 2), 1);
  }
}
function bricks(x, X, Y, W, H, col) {
  R(x, col, X, Y, W, H);
  const d = shade(col, -0.22);
  for (let yy = Y; yy < Y + H; yy += 3) { R(x, d, X, yy, W, 1); for (let xx = X + ((yy - Y) / 3 % 2 ? 2 : 0); xx < X + W; xx += 5) R(x, d, xx, yy, 1, 3); }
}
const BLD_EXTRA = { dermaga: 6, balai: 14, rumah: 10, gudang: 6, barak: 8, menara: 30, tembok: 6, tembokBatu: 6, gerbang: 8, benteng: 18, monumen: 28, ladang: 0 };
function bldSprite(type, fc) {
  const key = `b|${type}|${fc}`;
  let c = SPR_CACHE.get(key);
  if (c) return c;
  const dk = shade(fc, -0.3), wood = '#8a5a2b', woodD = '#5e3b1a', plaster = '#d8bf94', stone = '#9a9a9e', win = '#ffe39a';
  let x;
  switch (type) {
    case 'dermaga': {
      [c, x] = bctx(32, 38); const o = 6;
      R(x, '#6e4a26', 0, o + 14, 32, 16);                                       // geladak
      for (let k = 0; k < 8; k++) R(x, k % 2 ? '#8a5a2b' : '#7a5028', k * 4, o + 14, 4, 16);
      for (let k = 0; k < 4; k++) R(x, woodD, 2 + k * 9, o + 29, 2, 3);          // tiang pancang
      R(x, plaster, 4, o + 4, 14, 11); R(x, woodD, 4, o + 4, 14, 1); roof(x, 11, 0, o + 5, 20, fc); // gubuk
      R(x, woodD, 9, o + 9, 4, 6);
      R(x, '#5a3a1e', 24, 0, 2, o + 14); R(x, '#5a3a1e', 20, 2, 9, 2); R(x, '#c8b090', 27, 4, 1, 7); // derek
      R(x, '#9a7040', 21, o + 18, 5, 5); R(x, woodD, 21, o + 20, 5, 1);          // tong
      R(x, '#d8c8a0', 6, o + 20, 6, 3);                                          // jaring
      break;
    }
    case 'rumah': {
      [c, x] = bctx(32, 42); const o = 10;
      R(x, plaster, 4, o + 12, 24, 19); R(x, woodD, 4, o + 12, 24, 2); R(x, woodD, 4, o + 12, 2, 19); R(x, woodD, 26, o + 12, 2, 19);
      R(x, '#7a6a5a', 21, 2, 4, 9);
      roof(x, 16, 1, o + 13, 34, fc);
      R(x, woodD, 12, o + 21, 7, 10); R(x, '#3a2410', 13, o + 22, 5, 9); R(x, '#d8b040', 17, o + 26, 1, 1);
      R(x, woodD, 20, o + 17, 6, 6); R(x, win, 21, o + 18, 4, 4); R(x, woodD, 22, o + 18, 1, 4);
      R(x, 'rgba(0,0,0,.25)', 4, o + 31, 24, 1);
      break;
    }
    case 'balai': {
      [c, x] = bctx(48, 62); const o = 14;
      R(x, wood, 3, o + 20, 42, 28);
      for (let yy = o + 22; yy < o + 48; yy += 4) R(x, woodD, 3, yy, 42, 1);
      R(x, woodD, 3, o + 20, 2, 28); R(x, woodD, 43, o + 20, 2, 28); R(x, woodD, 23, o + 20, 2, 28);
      roof(x, 24, 8, 14, 40, dk); roof(x, 24, o + 4, 18, 52, fc);
      R(x, woodD, 19, o + 34, 10, 14); R(x, '#3a2410', 20, o + 35, 8, 13); R(x, woodD, 24, o + 35, 1, 13);
      R(x, woodD, 7, o + 27, 8, 7); R(x, win, 8, o + 28, 6, 5); R(x, woodD, 33, o + 27, 8, 7); R(x, win, 34, o + 28, 6, 5);
      R(x, '#4a3a2a', 41, 0, 1, 16); R(x, fc, 42, 1, 6, 5); R(x, dk, 42, 5, 6, 1);
      R(x, '#4a3a2a', 6, 0, 1, 16); R(x, fc, 7, 1, 6, 5); R(x, dk, 7, 5, 6, 1);
      break;
    }
    case 'gudang': {
      [c, x] = bctx(32, 38); const o = 6;
      R(x, '#9a6a3a', 3, o + 10, 26, 22);
      for (let xx = 5; xx < 29; xx += 4) R(x, '#7a4e26', xx, o + 10, 1, 22);
      for (let r = 0; r < 10; r++) R(x, r % 2 ? dk : fc, 1, o + r, 30, 1);
      R(x, '#3a2410', 11, o + 18, 10, 14); R(x, '#5e3b1a', 15, o + 18, 1, 14);
      R(x, '#6a3e1c', 23, o + 24, 7, 8); R(x, '#3a2410', 23, o + 26, 7, 1); R(x, '#3a2410', 23, o + 29, 7, 1);
      R(x, '#c89a5a', 2, o + 25, 7, 7); R(x, '#8a6430', 2, o + 25, 7, 1); R(x, '#8a6430', 5, o + 25, 1, 7);
      break;
    }
    case 'barak': {
      [c, x] = bctx(48, 56); const o = 8;
      bricks(x, 3, o + 28, 42, 20, stone);
      R(x, wood, 3, o + 14, 42, 14); for (let xx = 5; xx < 45; xx += 4) R(x, woodD, xx, o + 14, 1, 14);
      roof(x, 24, 1, o + 14, 50, fc);
      R(x, '#3a2410', 19, o + 34, 10, 14);
      R(x, '#cfd4da', 10, o + 18, 1, 8); R(x, '#cfd4da', 37, o + 18, 1, 8);
      for (let k = 0; k < 6; k++) { R(x, '#cfd4da', 18 + k, o + 17 + k, 1, 1); R(x, '#cfd4da', 29 - k, o + 17 + k, 1, 1); }
      R(x, dk, 22, o + 22, 4, 4);
      break;
    }
    case 'menara': {
      [c, x] = bctx(16, 46); const o = 30;
      bricks(x, 2, o, 12, 16, stone);
      R(x, '#7a5230', 3, 12, 10, 18); for (let yy = 14; yy < 30; yy += 4) R(x, '#5e3b1a', 3, yy, 10, 1);
      R(x, '#5e3b1a', 0, 8, 16, 5); for (let xx = 0; xx < 16; xx += 4) R(x, '#5e3b1a', xx, 5, 2, 3);
      R(x, '#3a2a1a', 7, 0, 1, 8); R(x, fc, 8, 0, 6, 4);
      R(x, '#1a1a1a', 7, 18, 2, 4);
      break;
    }
    case 'tembok': {
      [c, x] = bctx(16, 22);
      for (let k = 0; k < 4; k++) { const X = k * 4; R(x, k % 2 ? '#7a4e26' : '#8e5e30', X, 4, 4, 18); R(x, '#5e3b1a', X, 4, 1, 18); R(x, '#a87440', X + 1, 1, 2, 3); R(x, '#a87440', X + 1, 0, 1, 1); }
      R(x, '#4a2e14', 0, 10, 16, 2);
      break;
    }
    case 'tembokBatu': {
      [c, x] = bctx(16, 22);
      bricks(x, 0, 5, 16, 17, stone);
      for (let xx = 0; xx < 16; xx += 6) R(x, stone, xx, 1, 4, 4);
      R(x, 'rgba(255,255,255,.15)', 0, 5, 16, 1);
      break;
    }
    case 'gerbang': {
      [c, x] = bctx(16, 24);
      bricks(x, 0, 6, 16, 18, stone);
      for (let xx = 0; xx < 16; xx += 6) R(x, stone, xx, 2, 4, 4);
      R(x, '#4a2e14', 3, 11, 10, 13); R(x, '#6a4220', 4, 12, 8, 12); R(x, '#4a2e14', 8, 12, 1, 12);
      R(x, fc, 6, 7, 4, 3);
      break;
    }
    case 'benteng': {
      [c, x] = bctx(48, 66); const o = 18;
      bricks(x, 4, o + 4, 40, 44, stone);
      bricks(x, 0, o - 6, 12, 54, '#8e8e92'); bricks(x, 36, o - 6, 12, 54, '#8e8e92');
      for (let xx = 0; xx < 12; xx += 4) { R(x, '#8e8e92', xx, o - 10, 3, 4); R(x, '#8e8e92', 36 + xx, o - 10, 3, 4); }
      for (let xx = 12; xx < 36; xx += 5) R(x, stone, xx, o, 3, 4);
      R(x, '#2a1a10', 18, o + 28, 12, 20); R(x, '#4a2e14', 19, o + 29, 10, 19);
      R(x, '#1a1a1a', 5, o + 6, 2, 5); R(x, '#1a1a1a', 41, o + 6, 2, 5); R(x, '#1a1a1a', 22, o + 12, 4, 6);
      R(x, '#3a2a1a', 23, 0, 1, o); R(x, fc, 24, 0, 9, 6); R(x, dk, 24, 5, 9, 1);
      R(x, fc, 14, o + 10, 4, 10); R(x, fc, 30, o + 10, 4, 10);
      break;
    }
    case 'monumen': {
      [c, x] = bctx(48, 76); const o = 28;
      const sand = '#d8c08a', sandD = '#b49a62';
      for (let k = 0; k < 5; k++) { R(x, k % 2 ? sandD : sand, 2 + k * 4, o + 36 - k * 9, 44 - k * 8, 12); }
      R(x, '#e8d4a0', 18, 4, 12, o - 2); R(x, sandD, 28, 4, 2, o - 2);
      R(x, '#f2c230', 20, 0, 8, 6); R(x, '#fff3a0', 22, 1, 3, 2);
      R(x, fc, 4, o + 30, 4, 14); R(x, fc, 40, o + 30, 4, 14);
      R(x, '#3a2410', 20, o + 36, 8, 12);
      break;
    }
    default: [c, x] = bctx(16, 16); R(x, '#f0f', 0, 0, 16, 16);
  }
  SPR_CACHE.set(key, c);
  return c;
}

// ---------- Sumber daya ----------
function blob(x, cx, cy, r, col) { for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) if (xx * xx + yy * yy <= r * r + r * 0.6) R(x, col, cx + xx, cy + yy, 1, 1); }
function resSprite(kind, variant, winter) {
  const key = `r|${kind}|${variant}|${winter ? 1 : 0}`;
  let c = SPR_CACHE.get(key);
  if (c) return c;
  let x;
  switch (kind) {
    case 'pohon':
      if (variant % 2 === 0) {
        [c, x] = bctx(16, 22);
        R(x, '#5e3b1a', 7, 13, 3, 9); R(x, '#4a2e14', 7, 13, 1, 9);
        blob(x, 8, 8, 7, '#24602a'); blob(x, 7, 7, 6, '#2f7a32'); blob(x, 6, 5, 3, '#3f9a3a'); R(x, '#5ab84a', 5, 3, 2, 1);
        if (winter) { blob(x, 7, 4, 3, '#eef4f8'); R(x, '#ffffff', 4, 2, 4, 1); }
      } else {
        [c, x] = bctx(14, 24);
        R(x, '#5e3b1a', 6, 19, 2, 5);
        for (let k = 0; k < 4; k++) { const top = 1 + k * 5, half = 2 + k * 1.6; for (let r = 0; r < 7; r++) { const hw = Math.round(half * r / 6) + 1; R(x, r === 0 ? '#2f6e45' : k % 2 ? '#1e4f32' : '#235a38', 7 - hw, top + r, hw * 2, 1); } }
        if (winter) for (let k = 0; k < 4; k++) R(x, '#eef4f8', 5, 2 + k * 5, 4, 1);
      }
      break;
    case 'batu':
      [c, x] = bctx(14, 11);
      blob(x, 7, 6, 5, '#6a6c70'); blob(x, 6, 5, 4, '#8d8f94'); R(x, '#b4b6ba', 4, 3, 3, 1); R(x, '#b4b6ba', 9, 5, 2, 1);
      blob(x, 11, 8, 2, '#7a7c80');
      break;
    case 'emas':
      [c, x] = bctx(14, 11);
      blob(x, 7, 6, 5, '#6a6250'); blob(x, 6, 5, 4, '#857a62');
      for (const [a, b] of [[4, 4], [8, 3], [9, 7], [5, 7], [7, 5]]) { R(x, '#f5cd3a', a, b, 2, 1); R(x, '#fff3a0', a, b, 1, 1); }
      break;
    case 'semak':
      [c, x] = bctx(12, 9);
      blob(x, 6, 5, 4, '#2a6a2a'); blob(x, 5, 4, 3, '#3a8a34');
      if (variant) for (const [a, b] of [[3, 3], [7, 2], [8, 5], [4, 6], [6, 4]]) R(x, '#d8343a', a, b, 1, 1);
      if (winter) R(x, '#eef4f8', 3, 1, 5, 1);
      break;
    case 'bangkai':
      [c, x] = bctx(10, 6);
      R(x, '#8a5a30', 1, 2, 8, 3); R(x, '#a8743e', 2, 1, 5, 2); R(x, '#b03030', 4, 3, 2, 1); R(x, '#f0e6d0', 8, 2, 2, 1);
      break;
    case 'ikan':
      [c, x] = bctx(14, 8);
      R(x, 'rgba(255,255,255,.55)', 2, 2, 4, 1); R(x, 'rgba(255,255,255,.55)', 1, 3, 1, 1); R(x, 'rgba(255,255,255,.55)', 6, 3, 1, 1);
      R(x, 'rgba(255,255,255,.4)', 8, 5, 4, 1); R(x, 'rgba(255,255,255,.4)', 7, 6, 1, 1); R(x, 'rgba(255,255,255,.4)', 12, 6, 1, 1);
      if (variant) { R(x, '#e8a040', 3, 4, 4, 2); R(x, '#c07020', 7, 4, 2, 1); R(x, '#c07020', 7, 5, 1, 1); R(x, '#111', 4, 4, 1, 1); }
      break;
    case 'kawanan': // kawanan ikan laut dalam: riak + punggung ikan berkilau (variant = fase kilau)
      [c, x] = bctx(16, 12);
      for (const [px, py] of [[1, 3], [7, 1], [10, 6], [3, 8]]) { R(x, 'rgba(200,230,255,.35)', px, py + 2, 5, 1); R(x, '#2b5d8a', px + 1, py, 3, 2); R(x, variant ? '#e8f4ff' : '#9fc6e8', px + 1, py, 1, 1); R(x, '#2b5d8a', px + 4, py + 1, 1, 1); }
      break;
    case 'mutiara': // kerang mutiara di perairan dangkal
      [c, x] = bctx(12, 9);
      R(x, 'rgba(255,255,255,.35)', 0, 7, 12, 1);
      R(x, '#c9a6b8', 2, 3, 8, 4); R(x, '#a07890', 2, 6, 8, 1); R(x, '#e2c6d4', 3, 2, 6, 1);
      R(x, '#a07890', 4, 3, 1, 3); R(x, '#a07890', 7, 3, 1, 3);
      if (variant) { R(x, '#fffaf0', 5, 4, 2, 2); R(x, '#ffffff', 5, 4, 1, 1); }
      break;
    case 'tunas':
      [c, x] = bctx(6, 7);
      R(x, '#5e3b1a', 3, 4, 1, 3); R(x, '#3f9a3a', 1, 2, 2, 2); R(x, '#3f9a3a', 3, 1, 2, 2); R(x, '#5ab84a', 2, 0, 1, 1);
      break;
    default: [c, x] = bctx(4, 4); R(x, '#f0f', 0, 0, 4, 4);
  }
  SPR_CACHE.set(key, c);
  return c;
}
