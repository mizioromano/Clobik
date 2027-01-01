// A metà di un mezzo giro deve suonare come una mossa giusta; una mossa sbagliata no. Uso: node suoni.test.js
const fs = require('fs'), vm = require('vm'), path = require('path'), R = path.join(__dirname, '../..'), assert = require('assert');
const c = vm.createContext({ console }); for (const f of ['android/app/src/main/assets/app.js', 'core.js', 'scene.js', 'track.js', 'guide.js']) vm.runInContext(fs.readFileSync(path.join(R, f), 'utf8'), c);
const io = vm.runInContext('new ArrayBuffer(1048576)', c), d = new Float64Array(io, 0, 256); c.boot(io); d.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.5, 0, 1], 2); d[0] = 5000; c.frame();
const C = c.Cubo, play = (plan, ...done) => { c.prova('UUDUUDDDURLRRRRRRRBFFBFFFBBDDUUDDUUDLRLLLLLLLFFBBBFBBF', plan); d[0] += 20; c.frame(); return done.map(m => { c.fatta(m); d[0] += 20; return JSON.parse(c.frame()).filter(e => e.beep).map(e => e.beep.join()).join('|'); }); };
assert.deepEqual(play(['F2', 'U', 'R'], 'F', 'F', 'U'), ['988', '988', '988']);    // doppio giro in due tempi
assert.deepEqual(play(['F2', 'U'], "F'", "F'"), ['988', '988']);                  // nell'altro verso
assert.deepEqual(play(['F2', 'U'], 'F2'), ['988']);                               // tutto insieme
assert.deepEqual(play(['F', 'U'], "F'"), ['330,262']);                            // verso sbagliato
assert.deepEqual(play(['F', 'U'], 'F2'), ['330,262']);                            // giro di troppo
assert.deepEqual(play(['F2', 'U'], 'R'), ['330,262']);                            // faccia sbagliata
console.log('ok'); process.exit(0);
