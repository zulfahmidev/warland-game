# Save to file + smooth movement: short design

**Why:** The user wants the world not to be lost, and smoother movement if possible. They have no performance complaint; smoothness is a bonus.

**Goals:**
- Download the world as a JSON file and open it again later (on the same or another computer).
- Unit and projectile movement looks smooth at low speeds.

**Non-goals:**
- Auto-save
- Saving to the browser (localStorage/IndexedDB)
- Multiple slots
- Web Worker
- Server

**Anti-goals:**
- A broken or wrong-version file must not destroy the world that is currently running.
- Saving must not change how the simulation behaves.

## Approaches
1. **One JSON format with ID references (chosen).** Object references (u.tgt etc.) become `{$r:id}` and are reconnected on load.
2. Structured clone for the browser plus a separate format for files. Ruled out, since saving to the browser is cut.
3. Seed + replay. Ruled out: the sim uses `Math.random` without a seed.

## Design
- **💾 Dunia button in the top bar**, opening a modal with two actions:
  - **⬇️ Unduh file:** downloads `dunia-suku-tahun{Y}-hari{D}.json`.
  - **⬆️ Buka file:** after a file is picked, a modal shows its contents (Tahun/Hari, number of tribes and people) with **Muat** / **Batal** buttons.
- **The "Dunia Baru" modal** gets a warning: the current world will be lost if it hasn't been downloaded.
- **What gets saved:**
  - All of `S`: terrain, resources, units, buildings, factions, diplomacy, chronicle, history, weather, saplings, marks, projectiles.
  - `_secAcc`, the camera, and the speed.
  - Particles are not saved.
  - Derived data is rebuilt on load: `byId`, `rgrid`, `ugrid`, `f.m`, the terrain/minimap images, and the territory overlay.
- **Rejections:** invalid JSON, the wrong `game`, or a mismatched version get a clear message. The old `S` is restored if anything fails.
- **Interpolation:** each tick stores the previous position. Rendering draws `lerp(prev, now, simAcc/0.1)`, except for jumps over 1.5 tiles (going into or out of a building, unsticking), which are drawn at the current position.

**Left to the builder:** the details of the data format (typed arrays, Set), the modal text, and the exact layout of the button.
