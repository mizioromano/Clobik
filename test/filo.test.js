// La partita non si butta via da sola: con lo stato creduto sbagliato la guida deve ritrovare quello vero senza tornare alla lettura. Uso: node test/filo.test.js
require('../core.js'); globalThis.Cube = require('../cube.js'); require('../solve.js'); require('../guide.js'); const C = globalThis.Cubo, assert = require('assert'); globalThis.Cube.initSolver();
let clock = 1000, sd = 9; performance.now = () => clock; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647, pick = a => a[R() * a.length | 0], PAL = { U: [225, 195, 168], R: [226, 4, 10], F: [75, 170, 52], D: [240, 218, 2], L: [250, 82, 1], B: [47, 108, 155] };
const swap = (s, pairs) => { s = [...s]; for (const [a, b] of pairs) [s[a], s[b]] = [s[b], s[a]]; return s.join(''); };
const face = (state, f, k) => ({ rgb: C.VIEW[f][k].map(i => PAL[state[i]].map(v => v * 0.6 + (R() - 0.5) * 8)), ok: Array(9).fill(true), n: 9, quad: [[0, 0], [90, 0], [90, 90], [0, 90]], pts: [] });
async function go(real, believed, lock) {
  const ev = [], g = new globalThis.Guide(async s => s === C.SOLVED ? [] : globalThis.Cube.fromString(s).solve().trim().split(/\s+/), e => ev.push(e)); g.means = Object.fromEntries([...C.FACES].map(f => [f, C.lab(PAL[f].map(v => v * 0.6))])); g.state = believed; g.plan = await g.solve(believed); g.mode = 'guide'; g.settle();
  const t0 = clock; let f = 'U', k = 0, next = 0; while (clock - t0 < 90000) { clock += 33; if (clock > next) { next = clock + 1500; f = pick([...C.FACES]); k = R() * 4 | 0; } if (lock) g.track({ ok: true, sure: true, still: true }, clock); g.see([face(real, f, k)], clock); await new Promise(r => setImmediate(r)); if (g.mode === 'scan') break; if (g.state === real && g.mode === 'guide') break; }
  return { s: (clock - t0) / 1000, ok: g.state === real, mode: g.mode, riletture: ev.filter(e => e === 'retry').length };
}
(async () => {
  let base = C.SOLVED; for (let i = 0; i < 25; i++) base = C.apply(base, pick(C.MOVES));
  const res = {}; for (const lock of [false, true]) for (const [n, path] of [['un quarto', ['R']], ['due mosse', ['F', 'U2']], ['tre mosse', ['F', 'U2', "L'"]]]) { const r = await go(path.reduce(C.apply, base), base, lock); console.log(n, lock ? 'con striscia convinta' : '', JSON.stringify(r)); assert(!r.riletture && r.mode !== 'scan'); if (path.length < 3) assert(r.ok); }
  // colori scambiati nella lettura iniziale: un altro cubo valido, diverso in poche caselle
  let pair = null; for (let a = 0; a < 54 && !pair; a++) for (let b = a + 1; b < 54 && !pair; b++) { if (a % 9 === 4 || b % 9 === 4 || base[a] === base[b]) continue; const one = swap(base, [[a, b]]); for (let c = a + 1; c < 54 && !pair; c++) for (let d = c + 1; d < 54; d++) { if (c % 9 === 4 || d % 9 === 4 || base[c] === base[d] || [a, b].includes(c) || [a, b].includes(d)) continue; const s = swap(one, [[c, d]]); if (!C.check(s)) { pair = s; break; } } }
  assert(pair); for (const lock of [false, true]) { const r = await go(base, pair, lock); console.log('colori scambiati', lock ? 'con striscia convinta' : '', JSON.stringify(r)); assert(!r.riletture && r.mode !== 'scan' && r.ok); }
  console.log('filo ok'); process.exit(0);
})();
