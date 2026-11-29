# Dunia Suku

An AI civilization simulation in vanilla JS and canvas, with no build step. Open `index.html`. The scripts are global (not modules) and their load order matters: util, sprites, world, sim, ai, save, render, audio, ui. The simulation core (util/world/sim/ai/save) has no DOM, so it can run in Node.

UI text and code comments are in Indonesian.

## Tests

```bash
for t in tests/*.test.js; do node $t; done
```

No dependencies. `tests/load.js` loads the scripts into a `vm` context. Run the whole suite before every commit.

## Required: old worlds must keep working

Worlds are saved only as `.json` files (no auto-save, no browser storage). Every code change must keep old files opening and running. Follow `docs/kompatibilitas-simpanan.md`:

- **New entity or world field:** add it only in `makeUnit` / `makeBuilding` / `makeFaction` (sim.js), `makeRes` / `worldDefaults` (world.js). Old worlds get the default automatically.
- **Renamed type:** add it to `SAVE_RENAMES` (save.js).
- **Field changes meaning or shape:** raise `SAVE_VERSION`, add `SAVE_MIGRATIONS[oldVersion]`, and create `tests/fixtures/save-v<new>.json`. Never edit or delete old example files.
