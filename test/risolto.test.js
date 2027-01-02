// «Risolto» solo se il cubo è davvero in ordine, anche quando la guida crede di aver finito le mosse. Uso: node test/risolto.test.js
require('../core.js'); require('../guide.js'); const C = globalThis.Cubo, assert = require('assert');
let clock = 1000, sd = 7; performance.now = () => clock; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647, pick = a => a[R() * a.length | 0], PAL = { U: [225, 195, 168], R: [226, 4, 10], F: [75, 170, 52], D: [240, 218, 2], L: [250, 82, 1], B: [47, 108, 155] };
const face = (st, f, k, dito, x) => ({ rgb: C.VIEW[f][k].map((i, j) => (j === dito ? [149, 69, 51] : PAL[st[i]]).map(v => v * 0.6 + (R() - 0.5) * 8)), ok: Array(9).fill(true), n: 9, quad: [[x, 0], [x + 90, 0], [x + 90, 90], [x, 90]], pts: [] });
function go(real, dita, striscia) {
  const ev = [], g = new globalThis.Guide(async () => [], e => ev.push(e)); g.means = Object.fromEntries([...C.FACES].map(f => [f, C.lab(PAL[f].map(v => v * 0.6))])); g.plan = ['R']; g.state = C.apply(C.SOLVED, "R'"); g.mode = 'guide'; g.settle(); g.next(true); assert(g.mode === 'check' && !ev.includes('done'));
  const t0 = clock; let f, k, next = 0; while (clock - t0 < 30000) { clock += 33; if (clock > next) { next = clock + 1200; f = pick([...C.FACES]); k = R() * 4 | 0; } if (striscia) g.track({ ok: true, still: true }, clock); g.see([face(real, f, k, dita && R() < 0.5 ? R() * 9 | 0 : -1, 0)], clock); if (g.mode !== 'check') break; }
  return { mode: g.mode, state: g.state, s: (clock - t0) / 1000 };
}
for (const dita of [false, true]) for (const st of [false, true]) {
  let t = []; for (let i = 0; i < 10; i++) { const r = go(C.SOLVED, dita, st); assert.equal(r.mode, 'done'); t.push(r.s); } console.log('in ordine', dita ? 'con dita' : '', 'risolto dopo', Math.max(...t), 's al massimo');
  for (const m of C.MOVES) { const r = go(C.apply(C.SOLVED, m), dita, st); assert(r.mode !== 'done', m + ' detto risolto'); }
  const n = {}; for (let i = 0; i < 20; i++) { let s = C.SOLVED; for (let j = 0; j < 4 + i; j++) s = C.apply(s, pick(C.MOVES)); if (s === C.SOLVED) continue; const r = go(s, dita, st); assert(r.mode !== 'done'); n[r.mode] = (n[r.mode] || 0) + 1; t.push(r.s); } console.log('in disordine, finisce in', JSON.stringify(n), 'entro', Math.max(...t), 's');
}
console.log('risolto ok');
