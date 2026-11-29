// Semua skrip browser harus bisa diurai (skrip yang gagal diurai mematikan seluruh UI tanpa tes lain menyadarinya).
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const tags = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="(js\/[\w.-]+\.js)"><\/script>/g)].map(m => m[1]);
assert(tags.length >= 10 && tags.includes('js/cloud.js') && tags.indexOf('js/cloud.js') < tags.indexOf('js/ui.js'), 'urutan skrip di index.html');
for (const f of fs.readdirSync(path.join(ROOT, 'js'))) assert(tags.includes('js/' + f), 'skrip tidak dimuat index.html: ' + f);
// diurai sebagai satu kesatuan, seperti di browser (nama global ganda antar-file juga ketahuan)
const all = tags.map(t => fs.readFileSync(path.join(ROOT, t), 'utf8').replace("'use strict';", '')).join('\n;\n');
assert.doesNotThrow(() => new vm.Script(all, { filename: 'index-scripts.js' }));
for (const f of ['server/server.js', 'server/store.js']) assert.doesNotThrow(() => new vm.Script(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f }), f);
console.log('syntax OK');
