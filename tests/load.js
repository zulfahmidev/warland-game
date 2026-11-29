// Muat skrip game (global, non-modul) ke dalam konteks vm Node untuk pengujian.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
function loadFiles(files, extraGlobals = {}) {
  const ctx = { console, Math, Map, Set, Array, Object, JSON, Float32Array, Int32Array, Int16Array, Uint8Array, Uint32Array, Date, btoa, atob, ...extraGlobals };
  vm.createContext(ctx);
  const src = files.map(f => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n');
  vm.runInContext(src, ctx);
  ctx.run = code => vm.runInContext(code, ctx);
  return ctx;
}
const loadSim = (extraGlobals = {}) => loadFiles(['util', 'world', 'sim', 'ai'], extraGlobals);
module.exports = { loadFiles, loadSim };
