# Sound effects for Dunia Suku: short design

**Why:** The game is complete except for sound. Sound should make the world feel alive for someone watching it.

**Goals:** action sounds tied to positions, global event sounds, and a background ambience that follows the weather, season and day/night cycle (the user picked option C).
**Non-goals:** music, audio files, character voices.
**Anti-goals:** noise at 16× speed, and breaking the headless simulation (Node).

## Approaches
1. **Procedural Web Audio (chosen).** No files and no libraries, matching the code-drawn sprites. Each sound can be randomized slightly.
2. Audio files (mp3/ogg). More realistic, but needs licensed assets and goes against the no-asset style.
3. Libraries (Tone.js/ZzFX). Add a CDN dependency, while the game currently runs offline from `index.html`.

## Design
- New file `js/audio.js`, loaded after `render.js` and before `ui.js`. The sim calls `sfx(name, x, y)` behind a `typeof sfx === 'function'` guard.
- **Positional:** only plays when the event is inside the viewport (plus a margin). Volume follows zoom, and panning follows the event's screen x-position. Each sound type has a cooldown and a voice limit.
- **Actions:** sword, arrow, tower shot, axe, pickaxe, hammer, building collapse, unit death, deer hunting.
- **Global events:** war (horn), peace (bell), alliance, age up (fanfare), village hall/fortress destroyed, leader killed, faction wiped out (gong), season change, nomads arriving.
- **Ambience:** birds (day, spring/summer), crickets (night), wind (stronger in winter), rain. Ambience keeps playing while paused, but action sounds stop.
- **Controls:** 🔊/🔇 button in the top bar, **M** key, setting saved in localStorage. Audio unlocks on the first click or key press.

**Left to the builder:** the synth details of each sound, cooldown values, and the volume mix.
