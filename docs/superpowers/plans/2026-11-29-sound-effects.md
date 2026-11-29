# Sound Effects Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add procedural action sounds, global event sounds, and background ambience to Dunia Suku.

**Architecture:** One new file, `js/audio.js`, builds every sound with the Web Audio API, without audio files. The simulation reports events through `playSfx(name, x, y)`, a safe wrapper that does nothing when `sfx` doesn't exist (for example in Node). `audio.js` decides whether a sound is audible: it must be on screen, its volume follows zoom, it is panned left/right by screen position, and each sound name has a cooldown. Ambience is updated every frame from the frame loop in `ui.js`.

**Tech Stack:** Vanilla JS (global scripts, no modules), Web Audio API. Tests are plain Node scripts with `assert` + `vm`, no dependencies.

**Spec:** `docs/superpowers/specs/2026-11-29-sound-effects-design.md`

## Global Constraints

- No audio files, no libraries, no CDN. The game must keep running offline from `index.html`.
- The sim (`util.js`, `world.js`, `sim.js`, `ai.js`) must keep running in Node without `audio.js`.
- No music, no character voices.
- `audio.js` must not touch `AudioContext`, `window`, or `localStorage` when loaded, beyond `typeof` checks. The context is created on the first user gesture.
- The project is not a git repo, so there are no commit steps. Each task ends with a passing test.
- Script order in `index.html`: `util, sprites, world, sim, ai, render, audio, ui`.

## Review Focus

1. **Big war at 16× speed while fully zoomed out.** It must not be a wall of noise or clip. Per-name cooldowns plus a `DynamicsCompressor` on the master bus. Test: `sfxAllow` rejects a second call within the cooldown (Task 2).
2. **Sounds before the first click.** No errors and no sound. Test: `sfx()` without a context doesn't throw (Task 2).
3. **`localStorage` throws (private mode).** Mute still works, no crash. Test: load with a throwing `localStorage` stub, then `toggleMute()` (Task 3).
4. **Game paused.** Action sounds are silent, ambience keeps going. Test: `sfx()` while `paused = true` returns without playing anything, and `ambienceTargets` while paused is still > 0 (Tasks 2 and 3).
5. **Browser tab in the background.** The context is suspended on `visibilitychange` hidden and resumed when visible again, unless muted. Manual check (Task 3).

---

### Task 1: Event hooks in the simulation + test harness

**Files:**
- Create: `tests/load.js`, `tests/sim-hooks.test.js`
- Modify: `js/sim.js` (wrapper next to `chron`, around line 48, plus the hook points below), `js/ai.js:~410, 425, 460`

**Interfaces:**
- Produces: `playSfx(name: string, x?: number, y?: number): void` in `sim.js`. It calls `sfx(name, x, y)` if `typeof sfx === 'function'`. Coordinates are in tiles. With no coordinates the sound is global.
- Produces: `tests/load.js` exports `loadSim(extraGlobals = {}) => ctx`, a vm context that has loaded `util, world, sim, ai` (strip `'use strict';`), with `extraGlobals` copied into the context before the code runs. It also exports `loadFiles(files: string[], extraGlobals) => ctx`, the general version.
- Sound names (fixed, used by Task 2):
  - Positional: `hit, bow, tower, chop, mine, hammer, collapse, death, deer`
  - Global: `war, peace, ally, age, boom, leader, gong, season, nomad`

Hook points (each one line, next to the existing particle or chron line):

| Location | Call |
|---|---|
| `attack()` sim.js:290 | ranged → `playSfx('bow', u.x, u.y)`; else `playSfx('hit', tx, ty)` |
| `updateBuilding` sim.js:714 (tower/hall shoots) | `playSfx('tower', cx, cy)` |
| harvest sim.js:385, inside the same `chance(dt*1.5)` block | wood → `'chop'`, stone/gold → `'mine'`, food → none; at `r.x+0.5, r.y+0.5` |
| build sim.js:439, inside the same `chance(dt*2)` block | `playSfx('hammer', b.x + b.w/2, b.y + b.h/2)` |
| `destroyBuilding` sim.js:133 | `playSfx('collapse', b.x + b.w/2, b.y + b.h/2)`; at line 141 (hall/fortress/monument chron) add `playSfx('boom')` |
| `killUnit` sim.js:212 | `playSfx(u.f < 0 ? 'deer' : 'death', u.x, u.y)`; in the kepala branch line 209 add `playSfx('leader')` |
| `worldSecond` season sim.js:755 (inside `if (S.lastSeason >= 0)`) | `playSfx('season')` |
| age up in `factionSecond` (~sim.js:815) | `playSfx('age')` |
| `eliminateFaction` sim.js:844 | `playSfx('gong')` |
| `trySpawnNomads` (~sim.js:858) | `playSfx('nomad')` |
| `declareWar` ai.js (main chron) | `playSfx('war')` |
| `makePeace` ai.js:425 | `playSfx('peace')` |
| alliance ai.js:460 | `playSfx('ally')` |

- [ ] **Step 1: Write the failing test** `tests/sim-hooks.test.js`

```js
const assert = require('assert'); const { loadSim } = require('./load');
// 1) runs without sfx
const a = loadSim();
a.run('createWorld({factions:3,w:120,h:84,villagers:8,seed:7}); for(let i=0;i<DAY*10*3;i++) simTick(0.1);');
// 2) with an sfx stub
const calls = [];
const b = loadSim({ sfx: (n, x, y) => calls.push([n, x, y]) });
b.run('createWorld({factions:3,w:120,h:84,villagers:8,seed:7}); for(let i=0;i<DAY*10*3;i++) simTick(0.1);');
const names = new Set(calls.map(c => c[0]));
assert(names.has('chop') && names.has('hammer'), 'economy sounds missing');
assert(calls.filter(c => c[0] === 'chop').every(c => typeof c[1] === 'number' && typeof c[2] === 'number'));
b.run('declareWar(S.factions[0], S.factions[1], "uji"); makePeace(S.factions[0], S.factions[1]);');
const after = new Set(calls.map(c => c[0]));
assert(after.has('war') && after.has('peace'));
b.run('const hb = S.buildings.find(x => x.type === "rumah" && x.done) || S.buildings.find(x=>x.type!=="balai"); destroyBuilding(hb, -1); killUnit(S.units.find(u => u.f >= 0 && u.type === "warga"), null);');
const fin = new Set(calls.map(c => c[0]));
assert(fin.has('collapse') && fin.has('death'));
const war = calls.find(c => c[0] === 'war'); assert(war[1] === undefined, 'global event must not have coordinates');
console.log('sim-hooks OK');
```

(`ctx.run(code)` = `vm.runInContext(code, ctx)`. Add it in `load.js`.)

- [ ] **Step 2: Run it.** `node tests/sim-hooks.test.js` → FAIL (`economy sounds missing`).
- [ ] **Step 3: Add `playSfx` to `sim.js` and all the hook points in the table.**
- [ ] **Step 4: Run it.** `node tests/sim-hooks.test.js` → `sim-hooks OK`.

---

### Task 2: `js/audio.js` core: context, positional, throttle, sound synths

**Files:**
- Create: `js/audio.js`, `tests/audio.test.js`
- Modify: `index.html:109-110` (add `<script src="js/audio.js"></script>` between render and ui)

**Interfaces:**
- Consumes: globals `CAM {x,y,z}` (world pixels), `TS` (16), `SW`, `SH` (CSS pixels), `paused` (from ui.js; read it with `typeof paused !== 'undefined' && paused`).
- Produces:
  - `sfxVolumeAt(x: number, y: number): {gain: number, pan: number} | null`
    - Screen position: `sx = (x*TS - CAM.x)*CAM.z + SW/2`, same for `sy`.
    - Off screen with a 40px margin → `null`.
    - `gain = clamp((CAM.z - 0.3) / 2.1, 0.08, 1)`.
    - `pan = clamp((sx - SW/2) / (SW/2), -1, 1) * 0.7`.
  - `sfxAllow(name: string, now: number): boolean`
    - Per-name cooldown in seconds, `SFX_CD = { hit:.06, bow:.08, tower:.15, chop:.12, mine:.12, hammer:.12, death:.15, deer:.3, collapse:.3 }`. Global events: 1.0.
    - Returns `true` and records `now` when allowed.
  - `sfx(name: string, x?: number, y?: number): void`
    - Returns immediately if there's no context, it's muted, or the game is paused.
    - Positional → `sfxVolumeAt`, returning if `null`. Global → `{gain:1, pan:0}`.
    - Then `sfxAllow(name, AC.currentTime)`, then `SYNTH[name](AC, panNode, t, gain)`.
  - `audioUnlock(): void`
    - Creates `AC` if it doesn't exist yet. The chain is `master Gain → DynamicsCompressor → destination`, with master gain 0.6.
    - Calls `AC.resume()`.
    - In `audio.js`, register `audioUnlock` on window `pointerdown` and `keydown` (once), guarded by `typeof window !== 'undefined'`.
  - `SYNTH`: an object with the 18 names from Task 1. Each is `(ac, dest, t, gain) => void`, built from oscillator/noise + envelope, with a ±10% random pitch.
    - A shared helper `noiseBuffer(ac)` caches a 1-second white-noise buffer.
    - Character guide: hit = short metal clink, bow = twang/swish, chop = thud + noise click, mine = high clink, hammer = wood knock, collapse = long lowpassed rumble, death = short falling grunt, deer = high bleat, war = horn (saw + lowpass, 2 notes), peace = bell (sine + harmonics, long decay), ally = major chord, age = rising 3-note fanfare, boom = low thump + noise, leader = slow falling low tone, gong = inharmonic tone with long decay, season = 2-note chime, nomad = short flute (sine + vibrato).

- [ ] **Step 1: Write the failing test** `tests/audio.test.js`

```js
const assert = require('assert'); const { loadFiles } = require('./load');
const g = { CAM: { x: 800, y: 800, z: 2 }, TS: 16, SW: 1000, SH: 600, paused: false };
const c = loadFiles(['util', 'audio'], g);
const v = c.run('sfxVolumeAt(50, 50)');            // exactly at the screen centre
assert(v && Math.abs(v.pan) < 1e-9 && v.gain > 0.7);
assert.strictEqual(c.run('sfxVolumeAt(500, 50)'), null);  // far off screen
assert(c.run('sfxVolumeAt(60, 50)').pan > 0);      // right of centre → pan right
c.run('CAM.z = 0.3'); assert(Math.abs(c.run('sfxVolumeAt(50,50)').gain - 0.08) < 1e-9); c.run('CAM.z = 2');
assert.strictEqual(c.run('sfxAllow("hit", 10)'), true);
assert.strictEqual(c.run('sfxAllow("hit", 10.03)'), false);
assert.strictEqual(c.run('sfxAllow("hit", 10.07)'), true);
assert.strictEqual(c.run('sfxAllow("war", 10)'), true);
assert.strictEqual(c.run('sfxAllow("war", 10.5)'), false);
c.run('sfx("hit", 50, 50); sfx("war")');           // no context yet → must not throw
c.run('paused = true; sfx("hit", 50, 50)');
assert.strictEqual(Object.keys(c.run('SYNTH')).length, 18);
console.log('audio OK');
```

- [ ] **Step 2: Run it.** `node tests/audio.test.js` → FAIL (file `js/audio.js` not found).
- [ ] **Step 3: Implement `js/audio.js` as described in the Interfaces, and add the script tag to `index.html`.**
- [ ] **Step 4: Run it.** `node tests/audio.test.js` → `audio OK`; `node tests/sim-hooks.test.js` still `OK`.
- [ ] **Step 5: Browser check.** Open `index.html` in Chrome, click "Mulai Menonton", zoom into a village. The console has no errors. In the console, `Object.keys(SYNTH).forEach((n,i)=>setTimeout(()=>sfx(n),i*700))` plays all 18 sounds (have the user listen).

---

### Task 3: Ambience, mute button, M key, background tab

**Files:**
- Modify: `js/audio.js`, `js/ui.js` (frame loop around line 290, keydown around line 181, help text), `index.html:93` (button after `bLbl`)
- Test: `tests/audio.test.js` (extend it)

**Interfaces:**
- Consumes: `S.weather.type` (`'cerah'|'hujan'|'salju'`), `isNight()`, `seasonIdx()` (0 spring … 3 winter).
- Produces:
  - `ambienceTargets(weather: string, night: boolean, season: number): {wind, rain, birds, crickets}`. Each value is in 0..1. This is a pure function. Values:
    - wind = `0.15` + `0.25` in winter + `0.15` when it snows
    - rain = `0.5` when it rains, else 0
    - birds = `0.6` when (not night and season ≤ 1 and not raining), `0.25` in autumn during the day, otherwise 0
    - crickets = `0.5` when night and season ≠ 3, otherwise 0
  - `audioUpdate(rdt: number): void`, called every frame after `render(rdt)`.
    - Without a context or `S`, or when muted → return.
    - Wind and rain: looping noise sources (wind lowpass about 400Hz, rain bandpass about 2.5kHz), started once. Their gain moves toward `target * 0.25` with `setTargetAtTime(…, 0.8)`.
    - Birds and crickets: random chirps scheduled by probability per second, proportional to their target (birds about 1.5/s at 1.0, crickets a continuous fast pulse about 4kHz).
    - Ambience does not read `paused`, so it keeps playing while the game is paused.
  - `toggleMute(): void`. Flips `audioMuted`, sets master gain to 0/0.6, writes `localStorage['duniaSuku.mute']` inside try/catch, and updates the `#bSnd` button text (`🔇`/`🔊`) if the element exists.
  - `audioMuted` is read from localStorage when loaded (try/catch, default `false`).
  - `visibilitychange`: hidden → `AC.suspend()`, visible → `AC.resume()` (if not muted).
- UI:
  - `index.html`: `<button class="tbtn" id="bSnd" onclick="toggleMute()" title="Suara (M)">🔊</button>`.
  - `ui.js`: in keydown, add `else if (k === 'm') toggleMute();`.
  - `syncToggles()` sets the `bSnd` text from `audioMuted`.
  - Help: add **M** suara to the controls line.

- [ ] **Step 1: Extend the test**

```js
const t = (w, n, s) => c.run(`ambienceTargets(${JSON.stringify(w)}, ${n}, ${s})`);
assert(t('cerah', false, 0).birds > 0 && t('cerah', false, 0).crickets === 0);
assert(t('cerah', true, 1).crickets > 0 && t('cerah', true, 1).birds === 0);
assert(t('hujan', false, 0).rain > 0 && t('hujan', false, 0).birds === 0);
assert(t('salju', false, 3).wind > t('cerah', false, 1).wind);
assert(t('cerah', true, 3).crickets === 0);
// localStorage throws → still safe
const bad = loadFiles(['util', 'audio'], { ...g, localStorage: { getItem() { throw 1; }, setItem() { throw 1; } } });
bad.run('toggleMute()'); assert.strictEqual(bad.run('audioMuted'), true);
console.log('ambience OK');
```

- [ ] **Step 2: Run it.** `node tests/audio.test.js` → FAIL (`ambienceTargets is not defined`).
- [ ] **Step 3: Implement the ambience, `toggleMute`, visibility, and the UI changes.**
- [ ] **Step 4: Run it.** `node tests/audio.test.js` → `audio OK` + `ambience OK`; `node tests/sim-hooks.test.js` → `OK`.
- [ ] **Step 5: Browser check.** There are no console errors.
  - 🔊 toggles to 🔇 and the state survives a reload.
  - **M** toggles mute.
  - Moving to another tab makes `AC.state === 'suspended'`.
  - The user listens for: birds during the day, crickets at night, wind/rain following the weather, action sounds disappearing when the camera moves away, quieter sounds when zoomed out, and silent actions while paused.
