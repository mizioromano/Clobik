// Due letture arrivate nello stesso fotogramma, la seconda senza posa: non deve dare errore. Uso: node esito.test.js
const fs = require('fs'), vm = require('vm'), path = require('path'), R = path.join(__dirname, '../..');
const c = vm.createContext({ console }); for (const f of ['android/app/src/main/assets/app.js', 'core.js', 'scene.js', 'track.js', 'guide.js']) vm.runInContext(fs.readFileSync(path.join(R, f), 'utf8'), c);
const io = vm.runInContext('new ArrayBuffer(1048576)', c), d = new Float64Array(io, 0, 256); c.boot(io); d.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.5, 0, 1], 2); d[0] = 5000; c.frame();
c.prova('UUDUUDDDURLRRRRRRRBFFBFFFBBDDUUDDUUDLRLLLLLLLFFBBBFBBF', ['F2', 'U']); d[0] += 20; c.frame();
const P = { m: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 20] }, out = [{ ok: true, P, layer: null, done: null }, { ok: false, P: null, layer: null, done: null }]; c.Striscia.Tracker.prototype.feed = () => out.shift();
c.prova('UUDUUDDDURLRRRRRRRBFFBFFFBBDDUUDDUUDLRLLLLLLLFFBBBFBBF', ['F2', 'U']); const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
d[0] += 20; d[20] = 1; d[21] = d[0] - 35; d[18] = d[19] = 1280; d[38] = 868; d.set(I, 22); d.set(I, 41); c.frame();
const ids = [0, 1].map(i => JSON.parse(c.ask(i)).id); ids.forEach((id, i) => c.result(i, JSON.stringify({ id, faces: [], light: 80, fit: { still: { c: 0.1, P } } }), 20)); require('assert').equal(out.length, 0);
console.log('ok'); process.exit(0);
