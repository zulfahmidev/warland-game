# Save File + Smooth Movement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Download/open the world as a JSON file, and interpolate unit/projectile positions so movement looks smooth.

**Architecture:**
- New file `js/save.js` (DOM-free, so it can be tested in Node): it turns `S` into JSON, with entity references converted to `{$r:id}`, and turns it back.
- The UI (`ui.js`) adds a 💾 Dunia modal for downloading and opening files.
- Interpolation: `simTick` stores `px/py` before moving things, and the renderer draws `interpPos(...)` with `alpha = simAcc/0.1`.

**Tech Stack:** Vanilla JS global scripts, Blob/FileReader, Node `assert` + `vm` tests (`tests/load.js` already exists).

**Spec:** `docs/superpowers/specs/2026-11-29-save-file-smooth-design.md`

## Global Constraints

- No auto-save and no localStorage/IndexedDB storage for the world.
- A failed load must leave the running world exactly as it was (`S` stays the same object).
- `save.js` must not touch the DOM; it loads after `ai.js` and before `render.js`.
- The format is `{ game: 'dunia-suku', v: 1, savedAt: ISO string, meta: {...}, data: {...}, extra: {...} }`.
- The project is not a git repo, so there are no commits. Back up the files before you change them.
- Text shown to the user is in Indonesian.

## Review Focus

1. **Saving in the middle of a war or campaign** (projectiles in flight, a `campaign` holding unit IDs, `wallPlan.set`): loading and continuing must not throw. Test `roundtrip at war` (Task 1).
2. **Opening a file whose world size differs from the current one** (big world into small): grids and pathfinding scratch arrays must follow the new size. Test `load bigger world into small` (Task 1).
3. **Opening a file while a unit is selected or being followed:** the inspector must not hold onto an object from the old world. `afterWorldReady` resets `VIEW.sel`. Browser check (Task 3).
4. **References to objects that are already dead or gone:** they become `null` and the sim keeps running. Covered by the roundtrip test plus running 2 more days (Task 1).
5. **The largest world, late in the game:** file size and load time must be reasonable (target < 5 MB, load < 1 s). Measure in the browser check and record the result (Task 3).

---

### Task 1: `js/save.js`: serialize, validate, apply

**Files:**
- Create: `js/save.js`, `tests/save.test.js`
- Modify: `tests/load.js` (add `btoa`, `atob` to the base globals), `index.html` (`<script src="js/save.js">` after `ai.js`)

**Interfaces:**
- Consumes: the globals `S` (`let`, world.js), `_secAcc` (`let`, sim.js), `CELL`, `computeTerritory`, `factionMetrics` (ai.js).
- Produces:
  - `SAVE_VERSION = 1`
  - `serializeWorld(extra: object = {}): string`: JSON of the format above.
    - `meta = { year, day, factions: number of live factions, pop: units with f>=0 }`.
    - `extra` is stored as is, plus `secAcc: _secAcc`.
  - `parseSave(text: string): { meta, data, extra }`. It throws an `Error` with an Indonesian message for:
    - invalid JSON: message contains `bukan file simpanan`
    - `game !== 'dunia-suku'`: same message
    - `v !== SAVE_VERSION`: message contains `versi`
  - `applySave(parsed): extra`. It replaces `S` with the rebuilt world, sets `_secAcc`, and returns `extra`.
    - Validate first: `data.w*data.h === terrain.length`, and units/buildings/resources/factions are arrays. Otherwise throw `Error('File simpanan rusak')`.
    - On any error, restore the old `S` and `_secAcc`, then rethrow.

**Encoding rules** (a generic walker, so fields added later are covered automatically):

| Value | Encoded as |
|---|---|
| Elements of `S.units`, `S.buildings`, `S.resources` (only `!dead`) | full objects |
| An object anywhere else with `kind ∈ {unit,bld,res}` and a numeric `id` | `{$r:id}` (this includes the pseudo `src` of tower projectiles, which then resolves to the real building) |
| `Uint8Array/Int16Array/Int32Array/Float32Array` | `{$t:'<name>', b:<base64 of the bytes>}` |
| `Set` | `{$s:[...]}` |

- Skip `S.byId`, `S.ugrid`, `S.rgrid`, `S.borderPaths`.
- Write `S.particles` as `[]` and `f.m` as `null`.

**Load order:**
1. Decode.
2. Rebuild `byId` from units/buildings/resources.
3. Rebuild `rgrid`/`ugrid` with the new `gw/gh`.
4. Resolve every `{$r}` to `byId.get(id) || null`.
5. For each live faction, set `f.m = factionMetrics(f)`.
6. `territory`/`contact`/`territoryDirty` are kept as saved (don't recompute), so the world is identical to the moment it was saved.

- [ ] **Step 1: Write the failing test** `tests/save.test.js`

```js
const assert = require('assert'); const { loadSim, loadFiles } = require('./load');
const files = ['util', 'world', 'sim', 'ai', 'save'];
const A = loadFiles(files);
A.run('createWorld({factions:3,w:120,h:84,villagers:8,seed:11}); for(let i=0;i<DAY*10*3;i++) simTick(0.1);');
A.run('declareWar(S.factions[0], S.factions[1], "uji"); S.factions[2].wallPlan = makeWallPlan(S.factions[2]); for(let i=0;i<DAY*10;i++) simTick(0.1);');
const before = JSON.parse(A.run('JSON.stringify({u:S.units.filter(u=>!u.dead).length,b:S.buildings.length,r:S.resources.length,t:S.t,sec:_secAcc,log:S.log.length,res:S.factions.map(f=>f.res),terr:Array.from(S.territory).join(","),blk:Array.from(S.block).join(",")})'));
const text = A.run('serializeWorld({ cam: { x: 1, y: 2, z: 3 }, speed: 4 })');
// roundtrip at war
const B = loadFiles(files);
B.run('createWorld({factions:2,w:120,h:84,villagers:6,seed:1})');
const extra = B.run(`applySave(parseSave(${JSON.stringify(text)}))`);
assert.deepStrictEqual({ cam: extra.cam, speed: extra.speed }, { cam: { x: 1, y: 2, z: 3 }, speed: 4 });
const after = JSON.parse(B.run('JSON.stringify({u:S.units.length,b:S.buildings.length,r:S.resources.length,t:S.t,sec:_secAcc,log:S.log.length,res:S.factions.map(f=>f.res),terr:Array.from(S.territory).join(","),blk:Array.from(S.block).join(",")})'));
assert.deepStrictEqual(after, before, 'world must survive the roundtrip');
assert(B.run('S.units.some(u => u.tgt) && S.units.every(u => !u.tgt || u.tgt === S.byId.get(u.tgt.id) || u.tgt.kind === undefined)'), 'refs restored by identity');
assert(B.run('S.factions[2].wallPlan === null || S.factions[2].wallPlan.set instanceof Set'), 'Set restored');
assert.strictEqual(B.run('S.particles.length'), 0);
B.run('for(let i=0;i<DAY*10*2;i++) simTick(0.1);');              // continues without error
// load bigger world into small
const C = loadFiles(files); C.run('createWorld({factions:4,w:210,h:140,villagers:8,seed:5}); for(let i=0;i<DAY*10;i++) simTick(0.1);');
const big = C.run('serializeWorld()');
B.run(`applySave(parseSave(${JSON.stringify(big)})); for(let i=0;i<DAY*10;i++) simTick(0.1);`);
assert.strictEqual(B.run('S.w'), 210);
// rejections leave the world intact
const t0 = B.run('S.t');
assert.throws(() => B.run('parseSave("{rusak")'), /bukan file simpanan/);
assert.throws(() => B.run('parseSave(JSON.stringify({game:"lain",v:1}))'), /bukan file simpanan/);
assert.throws(() => B.run('parseSave(JSON.stringify({game:"dunia-suku",v:999}))'), /versi/);
B.run('globalThis.__old = S');
assert.throws(() => B.run(`const p = parseSave(${JSON.stringify(text)}); delete p.data.terrain; applySave(p)`), /rusak/);
assert(B.run('S === __old') && B.run('S.t') === t0, 'failed load must keep the running world');
console.log('save OK');
```

- [ ] **Step 2: Run it.** `node tests/save.test.js` → FAIL (ENOENT `js/save.js`).
- [ ] **Step 3: Implement `js/save.js` according to the Interfaces, add `btoa`/`atob` to the loader, and add the script tag.**
- [ ] **Step 4: Run it.** `node tests/save.test.js` → `save OK`. The existing suite (`audio`, `sim-hooks`, `review-fixes`) is still OK.

---

### Task 2: Movement interpolation

**Files:**
- Modify: `js/util.js` (add `interpPos`), `js/sim.js` (start of `simTick`), `js/render.js` (`drawUnit`, projectile drawing), `js/ui.js` (`frame`: set `VIEW.alpha`)
- Create: `tests/interp.test.js`

**Interfaces:**
- Produces:
  - `interpPos(px: number|undefined, py: number|undefined, x: number, y: number, a: number): [number, number]`
    - Returns `[x, y]` if `px` is undefined or the jump distance is > 1.5 tiles.
    - Otherwise returns `[lerp(px,x,a), lerp(py,y,a)]`.
  - `simTick`: at the very start, set `u.px=u.x; u.py=u.y` for every unit and `p.px=p.x; p.py=p.y` for every projectile.
  - `VIEW.alpha`: set in `frame()` after the sim loop to `clamp(simAcc / 0.1, 0, 1)`.
  - `drawUnit` uses the interpolated position for `cx`/`by`. The projectile line uses the interpolated position. Sorting, picking, and following the camera keep using `u.x/u.y`.

- [ ] **Step 1: Write the failing test** `tests/interp.test.js`

```js
const assert = require('assert'); const { loadFiles } = require('./load');
const c = loadFiles(['util', 'world', 'sim', 'ai']);
assert.deepStrictEqual(c.run('interpPos(1, 1, 2, 3, 0)'), [1, 1]);
assert.deepStrictEqual(c.run('interpPos(1, 1, 2, 2, 1)'), [2, 2]);
assert.deepStrictEqual(c.run('interpPos(1, 1, 2, 2, 0.5)'), [1.5, 1.5]);
assert.deepStrictEqual(c.run('interpPos(1, 1, 5, 1, 0.5)'), [5, 1]);          // jump > 1.5 tiles → no sliding
assert.deepStrictEqual(c.run('interpPos(undefined, undefined, 4, 4, 0.3)'), [4, 4]);
c.run('createWorld({factions:2,w:120,h:84,villagers:6,seed:2}); for(let i=0;i<300;i++) simTick(0.1);');
const ok = c.run('(() => { const pre = S.units.map(u => [u, u.x, u.y]); simTick(0.1); return pre.every(([u, x, y]) => u.px === x && u.py === y); })()');
assert(ok, 'simTick must record previous positions');
console.log('interp OK');
```

- [ ] **Step 2: Run it.** `node tests/interp.test.js` → FAIL (`interpPos is not defined`).
- [ ] **Step 3: Implement it (`util.js`, `sim.js`, `render.js`, `ui.js`).**
- [ ] **Step 4: Run it.** `node tests/interp.test.js` → `interp OK`. The whole suite is still OK.

---

### Task 3: 💾 Dunia UI: download, open, warning

**Files:**
- Modify: `index.html` (💾 Dunia button after 🌱 Dunia Baru, plus `<input type="file" id="fileIn" accept=".json,application/json" class="hidden">`), `js/ui.js`

**Interfaces:**
- Consumes: `serializeWorld`, `parseSave`, `applySave` (Task 1).
- Produces in `ui.js`:
  - `afterWorldReady(cam?)`:
    - Shared tail of `startWorld` and loading: `selectObj(null)`, clear the `u|`/`b|` sprite caches, `buildTerrain()`, `setupMini()`, `chronDirty=true`, and update the panels.
    - If a `cam` is given, set `CAM` from it. Otherwise centre the camera on a random faction as before.
    - `startWorld` now calls it.
  - `openSaveMenu()`: a modal with the buttons **⬇️ Unduh file** and **⬆️ Buka file**, plus a one-line note that the world is only saved when downloaded.
  - `downloadWorld()`:
    - `serializeWorld({ cam: {...CAM}, speed })` → Blob `application/json`.
    - A temporary `<a download="dunia-suku-tahun{Y}-hari{D}.json">`, then `URL.revokeObjectURL`.
  - `loadSaveText(text)`:
    - `parseSave(text)` → a confirmation modal: "Tahun X · Hari Y · N suku · M jiwa — dunia yang sedang berjalan akan diganti." with **Muat** / **Batal**.
    - **Muat** → `applySave` → `speed = extra.speed || speed; syncSpeed(); afterWorldReady(extra.cam)`, then close the modal and add a chronicle line "💾 Dunia dimuat dari file."
    - Errors → a modal with `e.message`.
  - `#fileIn` change → FileReader `readAsText` → `loadSaveText`, then reset `value` so the same file can be picked again.
  - `openNewWorld()`: add a line "⚠️ Dunia yang sedang berjalan akan hilang kalau belum diunduh (💾 Dunia)."
  - Help: add 💾 to the list of controls.

- [ ] **Step 1: Implement.** This task is DOM wiring and is covered by the browser check below plus the Task 1 tests on its logic. There are no new Node tests.
- [ ] **Step 2: Run the whole suite.** `for t in tests/*.test.js; do node $t; done` → all OK.
- [ ] **Step 3: Browser check** (local server, Chrome).
  - No console errors.
  - Download: intercept `URL.createObjectURL` to capture the Blob. Its text passes `parseSave`. The file name follows the pattern.
  - Open: `loadSaveText(text)` shows the confirmation modal, and clicking **Muat** brings back the world (`S.t` and the unit count match).
  - Select a unit, then load → the inspector closes and nothing errors.
  - A broken file shows a message and the world keeps running.
  - Biggest world (8 tribes, Besar, about 30 days): record the file size and the `applySave` time.
  - Interpolation: at 1×, units look like they glide. The user should confirm this visually.
