# Dunia Suku

An AI civilization simulation in vanilla JS and canvas, with no build step. Open `index.html`. The scripts are global (not modules) and their load order matters: util, sprites, world, sim, ai, save, render, audio, director, cloud, ui. `tests/syntax.test.js` checks that `index.html` loads every file in `js/` and that they parse together. The simulation core (util/world/sim/ai/save) has no DOM, so it can run in Node.

UI text and code comments are in Indonesian.

## Server (optional)

`server/` is a dependency-free Node server (Node ≥ 22.13, `node:sqlite`) that serves the game and stores accounts and saved worlds. Simulation and rendering stay in the browser. `js/cloud.js` turns the account features on only when `/api/me` answers; without the server, file save/load keeps working. Deployment (Dokploy, Docker, env vars, security): `docs/deploy-dokploy.md`.

## Tests

```bash
for t in tests/*.test.js; do node $t; done
```

No dependencies. `tests/load.js` loads the scripts into a `vm` context. Run the whole suite before every commit.

## Required: old worlds must keep working

Worlds are saved only when the player presses a save button: as a `.json` file, or to their account on the server (the same JSON text, stored in SQLite). There is no auto-save and no browser storage for worlds. Every code change must keep old files opening and running. Follow `docs/kompatibilitas-simpanan.md`:

- **New entity or world field:** add it only in `makeUnit` / `makeBuilding` / `makeFaction` (sim.js), `makeRes` / `worldDefaults` (world.js). Old worlds get the default automatically.
- **Renamed type:** add it to `SAVE_RENAMES` (save.js).
- **Field changes meaning or shape:** raise `SAVE_VERSION`, add `SAVE_MIGRATIONS[oldVersion]`, and create `tests/fixtures/save-v<new>.json`. Never edit or delete old example files.
