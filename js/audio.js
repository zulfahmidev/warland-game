'use strict';
// ===================== SUARA (Web Audio prosedural — tanpa file audio) =====================
// Simulasi memanggil sfx(nama, x, y) lewat playSfx() di sim.js. Tanpa x,y = suara peristiwa global.
let AC = null;   // AudioContext — dibuat saat klik/tombol pertama (aturan autoplay browser)
let AU = null;   // { master, comp, sfxBus, ambBus }
let audioMuted = false;
const MASTER_VOL = 0.6;

// ---------- Posisi & pembatas ----------
// jeda minimum (detik waktu nyata) per jenis suara, supaya kecepatan 16× tidak jadi hiruk-pikuk
const SFX_CD = { hit: 0.06, bow: 0.08, tower: 0.15, chop: 0.12, mine: 0.12, hammer: 0.12, death: 0.15, deer: 0.3, collapse: 0.3 };
const SFX_GLOBAL_CD = 1.0;
const _lastSfx = {};
// volume & panning untuk kejadian di petak (x,y); null = di luar layar
// Suara berposisi seperti mikrofon di kamera:
// - tengah layar paling keras, makin ke tepi makin pelan (pojok ±60%);
// - di luar layar memudar halus sampai hilang (±0,35 lebar setengah layar; peristiwa penting terdengar sayup lebih jauh);
// - zoom dekat lebih keras; zoom terjauh tetap ±30% sehingga dunia yang terlihat semua tetap terdengar.
const SFX_FAR = new Set(['war', 'peace', 'ally', 'age', 'boom', 'leader', 'gong', 'nomad']);
function sfxVolumeAt(x, y, far = false) {
  const sx = (x * TS - CAM.x) * CAM.z + SW / 2, sy = (y * TS - CAM.y) * CAM.z + SH / 2;
  const dx = (sx - SW / 2) / (SW / 2), dy = (sy - SH / 2) / (SH / 2);
  const edgeG = 1 - 0.4 * Math.min(Math.hypot(dx, dy), Math.SQRT2) / Math.SQRT2;
  const outside = Math.max(Math.abs(dx), Math.abs(dy)) - 1;
  let g = edgeG;
  if (outside > 0) g = far ? Math.min(0.3, edgeG * (1 - outside / 2.2)) : edgeG * (1 - outside / 0.35);
  const gain = (0.3 + 0.7 * clamp((CAM.z - 0.3) / 2.1, 0, 1)) * g;
  if (!(gain > 0.01)) return null;
  return { gain, pan: clamp(dx, -1, 1) * 0.7 };
}
function sfxAllow(name, now) {
  const cd = SFX_CD[name] != null ? SFX_CD[name] : SFX_GLOBAL_CD, last = _lastSfx[name];
  if (last != null && now - last < cd) return false;
  _lastSfx[name] = now;
  return true;
}
function sfx(name, x, y) {
  // konteks belum berjalan (gesture tak sah/iOS 'interrupted'): jangan antrekan suara yang nanti berbunyi serentak
  if (!AC || AC.state !== 'running' || audioMuted || (typeof paused !== 'undefined' && paused)) return;
  const syn = SYNTH[name];
  if (!syn) return;
  let gain = 1, pan = 0;
  if (x != null) { const v = sfxVolumeAt(x, y, SFX_FAR.has(name)); if (!v) return; gain = v.gain; pan = v.pan; }
  if (!sfxAllow(name, AC.currentTime)) return;
  const p = AC.createStereoPanner();
  p.pan.value = pan;
  p.connect(AU.sfxBus);
  syn(AC, p, AC.currentTime + 0.01, gain);
}

// ---------- Konteks ----------
function audioUnlock() {
  if (!AC) {
    if (typeof AudioContext === 'undefined') return; // browser sangat lama: tanpa suara
    const ac = new AudioContext();
    if (typeof ac.createStereoPanner !== 'function') { if (ac.close) ac.close(); return; }
    AC = ac;
    const comp = AC.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    const master = AC.createGain();
    master.gain.value = audioMuted ? 0 : MASTER_VOL;
    master.connect(comp); comp.connect(AC.destination);
    const sfxBus = AC.createGain(), ambBus = AC.createGain();
    sfxBus.connect(master); ambBus.connect(master);
    AU = { master, comp, sfxBus, ambBus };
  }
  if (AC.state !== 'running' && !(typeof document !== 'undefined' && document.hidden)) AC.resume();
}
if (typeof window !== 'undefined') {
  // pointerdown sentuh bukan aktivasi menurut spesifikasi HTML → daftarkan juga pointerup/touchend/click
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(ev, audioUnlock);
}

// ---------- Bahan sintesis ----------
const vary = (f, r = 0.1) => f * (1 - r + Math.random() * 2 * r);
function noiseBuf(ac) {
  if (ac._noise) return ac._noise;
  const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return (ac._noise = b);
}
// selubung: naik cepat lalu meluruh eksponensial
function env(ac, dest, t, peak, atk, dec) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + atk + dec);
  g.connect(dest);
  return g;
}
function tone(ac, dest, t, o) {
  const { type = 'sine', f, f2, dur, peak, atk = 0.005, lp, vib } = o;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t);
  if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t + atk + dur);
  const g = env(ac, dest, t, peak, atk, dur);
  let out = g;
  if (lp) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; fl.connect(g); out = fl; }
  osc.connect(out);
  if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.5; lg.gain.value = vib; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + atk + dur + 0.05); }
  osc.start(t); osc.stop(t + atk + dur + 0.05);
}
function noise(ac, dest, t, o) {
  const { dur, peak, type = 'bandpass', f = 1000, f2, q = 1, atk = 0.002 } = o;
  const s = ac.createBufferSource();
  s.buffer = noiseBuf(ac); s.loop = true;
  const fl = ac.createBiquadFilter();
  fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + atk + dur);
  s.connect(fl); fl.connect(env(ac, dest, t, peak, atk, dur));
  s.start(t, Math.random() * 0.5); s.stop(t + atk + dur + 0.05);
}

// ---------- Daftar suara: (ac, tujuan, waktu, gain) ----------
const SYNTH = {
  // aksi (posisional)
  hit: (a, d, t, g) => { tone(a, d, t, { type: 'square', f: vary(1800), f2: 1100, dur: 0.06, peak: 0.1 * g, lp: 4000 }); tone(a, d, t, { type: 'triangle', f: vary(3200), dur: 0.09, peak: 0.06 * g }); noise(a, d, t, { type: 'highpass', f: 3000, dur: 0.03, peak: 0.15 * g }); },
  bow: (a, d, t, g) => { noise(a, d, t, { f: 1600, f2: 400, q: 2, dur: 0.12, peak: 0.18 * g }); tone(a, d, t, { type: 'triangle', f: vary(220), f2: 170, dur: 0.08, peak: 0.1 * g }); },
  tower: (a, d, t, g) => { noise(a, d, t, { f: 1000, f2: 300, q: 2, dur: 0.15, peak: 0.2 * g }); tone(a, d, t, { f: vary(160), f2: 110, dur: 0.1, peak: 0.14 * g }); },
  chop: (a, d, t, g) => { tone(a, d, t, { f: vary(150), f2: 70, dur: 0.09, peak: 0.35 * g }); noise(a, d, t, { f: vary(2200), q: 1.5, dur: 0.03, peak: 0.2 * g }); },
  mine: (a, d, t, g) => { tone(a, d, t, { type: 'triangle', f: vary(2400), dur: 0.12, peak: 0.1 * g }); tone(a, d, t, { f: vary(3600), dur: 0.08, peak: 0.05 * g }); noise(a, d, t, { type: 'highpass', f: 4000, dur: 0.02, peak: 0.12 * g }); },
  hammer: (a, d, t, g) => { tone(a, d, t, { type: 'square', f: vary(520), f2: 380, dur: 0.05, peak: 0.07 * g, lp: 2000 }); noise(a, d, t, { f: vary(900), q: 3, dur: 0.04, peak: 0.22 * g }); },
  collapse: (a, d, t, g) => { noise(a, d, t, { type: 'lowpass', f: 900, f2: 120, dur: 1.4, atk: 0.02, peak: 0.5 * g }); tone(a, d, t, { f: 70, f2: 35, dur: 0.8, peak: 0.35 * g }); },
  death: (a, d, t, g) => { tone(a, d, t, { type: 'triangle', f: vary(300), f2: 120, dur: 0.25, peak: 0.15 * g, lp: 1500 }); },
  deer: (a, d, t, g) => { tone(a, d, t, { type: 'triangle', f: vary(900), f2: 600, dur: 0.15, peak: 0.08 * g }); tone(a, d, t + 0.13, { type: 'triangle', f: vary(800), f2: 550, dur: 0.12, peak: 0.06 * g }); },
  // peristiwa (global)
  war: (a, d, t, g) => { tone(a, d, t, { type: 'sawtooth', f: 220, dur: 0.45, atk: 0.06, peak: 0.22 * g, lp: 900 }); tone(a, d, t + 0.45, { type: 'sawtooth', f: 330, dur: 0.8, atk: 0.06, peak: 0.22 * g, lp: 1000 }); },
  peace: (a, d, t, g) => { for (const [f, k] of [[880, 0], [660, 0.4]]) { tone(a, d, t + k, { f, dur: 2.2, peak: 0.18 * g }); tone(a, d, t + k, { f: f * 2.76, dur: 1.2, peak: 0.05 * g }); tone(a, d, t + k, { f: f * 5.4, dur: 0.6, peak: 0.025 * g }); } },
  ally: (a, d, t, g) => { [523, 659, 784].forEach((f, i) => tone(a, d, t + i * 0.04, { type: 'triangle', f, dur: 1.2, atk: 0.05, peak: 0.1 * g })); },
  age: (a, d, t, g) => { [392, 523, 659, 784].forEach((f, i) => tone(a, d, t + i * 0.18, { type: 'sawtooth', f, dur: i === 3 ? 0.9 : 0.16, atk: 0.02, peak: 0.15 * g, lp: 1800 })); },
  boom: (a, d, t, g) => { tone(a, d, t, { f: 90, f2: 30, dur: 0.9, peak: 0.6 * g }); noise(a, d, t, { type: 'lowpass', f: 400, f2: 80, dur: 0.8, peak: 0.4 * g }); },
  leader: (a, d, t, g) => { tone(a, d, t, { f: 330, f2: 220, dur: 1.4, atk: 0.1, peak: 0.18 * g }); tone(a, d, t, { f: 165, f2: 110, dur: 1.6, atk: 0.1, peak: 0.14 * g }); },
  gong: (a, d, t, g) => { [[1, 3.5, 0.3], [1.48, 2.5, 0.15], [2.15, 1.8, 0.1], [3.3, 1, 0.06]].forEach(([m, dur, p]) => tone(a, d, t, { f: 110 * m, dur, atk: 0.01, peak: p * g })); },
  season: (a, d, t, g) => { tone(a, d, t, { f: 1046, dur: 1, peak: 0.12 * g }); tone(a, d, t + 0.18, { f: 1568, dur: 1.2, peak: 0.1 * g }); },
  nomad: (a, d, t, g) => { [[587, 0, 0.3], [659, 0.32, 0.3], [784, 0.64, 0.6]].forEach(([f, k, dur]) => tone(a, d, t + k, { f, dur, atk: 0.06, peak: 0.14 * g, vib: 8 })); },
};

// ---------- Suasana latar (tetap berbunyi saat jeda) ----------
// level target 0..1 tiap lapisan, dari cuaca/malam/musim (0 semi, 1 panas, 2 gugur, 3 dingin)
function ambienceTargets(weather, night, season) {
  const rain = weather === 'hujan';
  return {
    wind: 0.15 + (season === 3 ? 0.25 : 0) + (weather === 'salju' ? 0.15 : 0),
    rain: rain ? 0.5 : 0,
    birds: night || rain ? 0 : season <= 1 ? 0.6 : season === 2 ? 0.25 : 0,
    crickets: night && season !== 3 ? 0.5 : 0,
  };
}
let AMB = null;
function loopNoise(type, f, q) {
  const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf(AC); s.loop = true;
  fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  g.gain.value = 0;
  s.connect(fl); fl.connect(g); g.connect(AU.ambBus);
  s.start();
  return { s, fl, g };
}
function ambPanner(range) { const p = AC.createStereoPanner(); p.pan.value = rnd(-range, range); p.connect(AU.ambBus); return p; }
function birdChirp(t, lvl) {
  const p = ambPanner(0.8), base = rnd(2500, 4200), n = rndi(2, 4);
  for (let k = 0; k < n; k++) tone(AC, p, t + k * 0.09, { f: base * rnd(0.9, 1.1), f2: base * rnd(1.15, 1.4), dur: 0.06, atk: 0.01, peak: 0.05 * lvl });
}
function cricketBurst(t, lvl) {
  const p = ambPanner(0.9), f = rnd(4000, 4600);
  for (let k = 0; k < 4; k++) tone(AC, p, t + k * 0.05, { f, dur: 0.02, atk: 0.004, peak: 0.03 * lvl });
}
function audioUpdate(rdt) {
  try { ambienceStep(rdt); } catch (e) { /* error audio tidak boleh menghentikan loop frame */ }
}
function ambienceStep(rdt) {
  if (!AC || !AU || AC.state !== 'running' || audioMuted || typeof S === 'undefined' || !S) return;
  if (!AMB) AMB = { wind: loopNoise('lowpass', 400, 0.7), rain: loopNoise('bandpass', 2500, 0.6), crickT: 0 };
  const tg = ambienceTargets(S.weather.type, isNight(), seasonIdx()), now = AC.currentTime;
  AMB.wind.g.gain.setTargetAtTime(tg.wind * 0.25, now, 0.8);
  AMB.wind.fl.frequency.setTargetAtTime(380 + 220 * Math.sin(now * 0.23) * Math.sin(now * 0.07), now, 0.5); // embusan angin
  AMB.rain.g.gain.setTargetAtTime(tg.rain * 0.25, now, 0.8);
  if (tg.birds > 0 && Math.random() < rdt * 1.5 * tg.birds) birdChirp(now + 0.02, tg.birds);
  if (tg.crickets > 0 && now >= AMB.crickT) { cricketBurst(now + 0.02, tg.crickets); AMB.crickT = now + rnd(0.35, 1.1); }
}

// ---------- Bisu & tab latar ----------
try { audioMuted = localStorage.getItem('duniaSuku.mute') === '1'; } catch (e) { /* mode privat: anggap tidak bisu */ }
function syncSoundBtn() {
  if (typeof document === 'undefined') return;
  const b = document.getElementById('bSnd');
  if (b) { b.textContent = audioMuted ? '🔇' : '🔊'; b.classList.toggle('on', !audioMuted); }
}
function toggleMute() {
  audioMuted = !audioMuted;
  try { localStorage.setItem('duniaSuku.mute', audioMuted ? '1' : '0'); } catch (e) { /* abaikan */ }
  if (AU) AU.master.gain.setTargetAtTime(audioMuted ? 0 : MASTER_VOL, AC.currentTime, 0.05);
  if (!audioMuted) audioUnlock();
  syncSoundBtn();
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!AC) return;
    if (document.hidden) AC.suspend(); else if (!audioMuted) AC.resume();
  });
}
