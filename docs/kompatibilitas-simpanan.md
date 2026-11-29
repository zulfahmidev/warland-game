# Keeping old worlds working

Worlds are saved only as `.json` files. Every time the code changes, those files must still open and run normally. The framework in `js/save.js` handles this automatically in four layers:

| Layer | What it does | Where |
|---|---|---|
| **Default values** | Fields missing from an old file are filled from the newest entity shape | `fillDefaults`, `applyDefaults` |
| **Renamed types** | An old type name is mapped to its new name | `SAVE_RENAMES` |
| **Unknown types** | Units are replaced with `warga` (villager) or `prajurit` (soldier). Buildings, resources and animals are removed and their tiles freed. All of this is listed for the player. | `adjustWorld` |
| **Format migration** | Files are upgraded step by step, v1 → v2 → … → `SAVE_VERSION` | `SAVE_MIGRATIONS` |

After a file is loaded, the player sees a list of everything that was upgraded or adjusted.

## What to do for each kind of change

**1. Adding a field to an entity or the world.** This is the most common case and needs no extra work.
- Add the field **only** in its shape function: `makeUnit`, `makeBuilding`, `makeFaction` (sim.js), `makeRes` or `worldDefaults` (world.js).
- Old worlds get the value from that function automatically. Nested objects such as `f.stats` are filled too.
- If the default for an old world has to be *computed* from other data (not a fixed value), go to step 4.
- Fields only set while the game runs (for example `u.px`, `u.farm`, `u.dropB`) are fine, but the code must tolerate `undefined`.

**2. Renaming a unit, building or resource type.** Add `oldName: 'newName'` to `SAVE_RENAMES.unit`, `.bld` or `.res`.

**3. Removing a type.** Nothing has to be done: old worlds are adjusted automatically. If there is a more suitable replacement, use step 2 to point the old type at it.

**4. Changing the meaning or shape of an existing field** (units, format, structure).
1. Raise `SAVE_VERSION` by one.
2. Add `SAVE_MIGRATIONS[oldVersion] = o => { ... }`. It changes the **raw** save object (JSON, before decode) from the old version to the new one. Entity references in the raw object look like `{ $r: id }`.
3. Create an example file for the new version (command below). **Never edit or delete old example files.** They are the proof that old worlds still open.

## Checking

```bash
for t in tests/*.test.js; do node $t; done
```

`tests/compat.test.js` checks that:
- there is an example file `tests/fixtures/save-v<N>.json` for **every** version from 1 to `SAVE_VERSION`;
- every example file opens with the current code, is reported as upgraded when it comes from an older version, and the world keeps running for 2 days;
- default values, renamed types and unknown types are handled.

If a change breaks old worlds, this test fails before the commit.

## Creating an example file for a new version

```bash
node -e "
const { loadFiles } = require('./tests/load');
const c = loadFiles(['util','world','sim','ai','save']);
c.run('createWorld({factions:3,w:120,h:84,villagers:6,seed:4}); for(let i=0;i<DAY*10*3;i++) simTick(0.1); declareWar(S.factions[0], S.factions[1], \"uji\");');
const v = c.run('SAVE_VERSION');
require('fs').writeFileSync('tests/fixtures/save-v' + v + '.json', c.run('serializeWorld({ cam: { x: 800, y: 600, z: 2 }, speed: 2 })'));
console.log('tests/fixtures/save-v' + v + '.json');
"
```

Make sure the example contains the data your change touches (for example, projectiles in flight for a projectile change). See how `save-v1.json` and `save-v2.json` were made in the commit history.
