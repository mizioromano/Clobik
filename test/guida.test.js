// Prova la guida senza browser: un cubo simulato con luci diverse, dita, riflessi e una persona che salta o sbaglia mosse.
require('../core.js'); require('../guide.js'); const C = globalThis.Cubo;
let Cube; try { Cube = require('cubejs'); } catch { Cube = require('../cube.js'); globalThis.Cube = Cube; require('../solve.js'); } Cube.initSolver();
let sd = +(process.env.SEME || 5); const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, pick = a => a[R() * a.length | 0];
// colori misurati sul Quest 3; esp: l'esposizione che cambia da una vista all'altra
const PAL = { U: [225, 195, 168], R: [226, 4, 10], F: [75, 170, 52], D: [240, 218, 2], L: [250, 82, 1], B: [47, 108, 155] };
let clock = 1000; performance.now = () => clock;
let esp = 1;
function look(state, V, light, tint, finger, hard) { // V: assi dell'immagine (destra, su, verso chi guarda) in coordinate del cubo
  const out = [];
  for (const f of C.FACES) {
    const n = C.FR[f].n, z = C.dot(n, V[2]); if (z < 0.4 || R() < 0.12) continue;
    let k = 0, b = -9; for (let q = 0; q < 4; q++) { const u = C.AXES[f][q][0], x = C.dot(u, V[0]), y = -C.dot(u, V[1]), c = x / Math.hypot(x, y); if (c > b) { b = c; k = q; } }
    const [u, v] = C.AXES[f][k], P = (a, b) => { const p = C.add(C.add(C.mul(n, 1.5), u, a), v, b); return [300 + 40 * C.dot(p, V[0]), 300 - 40 * C.dot(p, V[1])]; };
    const g = esp * (0.62 + 0.45 * Math.max(0, C.dot(n, light))), ok = [], rgb = C.VIEW[f][k].map((i, j) => {
      let c = PAL[state[i]].map((x, q) => x * g * tint[q]); ok[j] = true;
      if (finger[f] === i) { if (R() < 0.7) ok[j] = false; c = [215 * g, 105 * g, 76 * g]; } else if (R() < 0.02 * hard) c = c.map(x => x * 0.4 + 150);
      return c.map(x => Math.max(0, Math.min(255, x + (R() + R() - 1) * 7 * hard)));
    });
    out.push({ rgb, ok, n: ok.filter(Boolean).length, quad: [P(-1.5, -1.5), P(1.5, -1.5), P(1.5, 1.5), P(-1.5, 1.5)], pts: [], z });
  }
  return out.sort((a, b) => b.n - a.n || b.z - a.z).slice(0, 3);
}
const view = () => { const z = C.norm([R() - .5, R() - .5, R() - .5]), x = C.norm(C.cross(C.norm([R() - .5, R() - .5, R() - .5]), z)); return [x, C.cross(z, x), z]; };
async function run(n, hard, flaws) {
  let real = C.SOLVED, last = ''; for (let i = 0; i < n; i++) { let m; do m = pick(C.MOVES); while (m[0] === last); last = m[0]; real = C.apply(real, m); }
  const g = new globalThis.Guide(async s => s === C.SOLVED ? [] : Cube.fromString(s).solve().trim().split(/\s+/), () => { }), light = C.norm([R() - .5, 1, R()]), tint = [0.9 + R() * .15, 0.95, 0.8 + R() * .25];
  let V = view(), finger = {}, wrongState = 0, rescans = 0, first = 240, lag = 0, maxLag = 0, sinceMove = 0, moves = 0, badShow = 0, shown = 0, wasGuide = false, start = clock;
  const turnView = () => { V = view(); esp = 0.5 + R() * 0.55; finger = {}; for (const f of C.FACES) if (R() < 0.5) finger[f] = C.VIEW[f][0][pick([0, 1, 2, 3, 5, 6, 7, 8])]; };
  let nextView = 0, nextMove = 0;
  while (clock - start < 240000) {
    clock += 33; await 0; await 0; await 0;
    if (clock > nextView) { turnView(); nextView = clock + 700 + R() * 700; }
    g.see(look(real, V, light, tint, finger, hard), clock); await new Promise(r => setImmediate(r));
    if (g.mode === 'guide') {
      if (!wasGuide) { wasGuide = true; first = Math.min(first, (clock - start) / 1000); nextMove = clock + 1500; if (g.state !== real) wrongState++; }
      if (!g.doubt) { shown++; if (g.state !== real) { badShow++; lag += 33; maxLag = Math.max(maxLag, lag); } else lag = 0; } else lag = 0;
      if (clock > nextMove && !g.doubt && g.move) { // la persona esegue ciò che vede; a volte sbaglia o fa anche la mossa dopo
        moves++; const x = R(); let ms = [g.move];
        if (x < flaws) ms = [pick(C.MOVES)]; else if (x < flaws * 2) ms = g.plan.slice(g.idx, g.idx + 2); else if (x < flaws * 2.5) ms = [pick(C.MOVES), pick(C.MOVES)];
        for (const m of ms) real = C.apply(real, m); nextMove = clock + 1500 + R() * 1500;
      }
    } else if (g.mode === 'scan' && wasGuide) { wasGuide = false; rescans++; }
    if (g.mode === 'done' && (g.state === real || clock > nextMove + 9000)) break;
  }
  return { first, ok: real === C.SOLVED && g.mode === 'done', wrongState, rescans, moves, maxLag, bad: badShow / Math.max(1, shown), sec: (clock - start) / 1000 };
}
(async () => {
  let fail = 0;
  for (const [name, n, hard, flaws] of [['normale', 25, 1, 0], ['pochi giri', 4, 1, 0], ['colori difficili', 25, 2, 0], ['mosse sbagliate', 25, 1, 0.12], ['tutto insieme', 12, 1.7, 0.1]]) {
    const N = +(process.env.N || 12), r = []; const t = process.hrtime.bigint(); for (let i = 0; i < N; i++) r.push(await run(n, hard, flaws)); const m = f => r.reduce((s, x) => s + f(x), 0) / N;
    console.log(name.padEnd(18), JSON.stringify({ risolti: `${r.filter(x => x.ok).length}/${N}`, letturaSbagliata: r.reduce((s, x) => s + x.wrongState, 0), 'lettura s': m(x => x.first).toFixed(0) + ' max ' + Math.max(...r.map(x => x.first)).toFixed(0), riletture: m(x => x.rescans).toFixed(2), mosse: m(x => x.moves).toFixed(0), 'non allineato %': (m(x => x.bad) * 100).toFixed(1), 'max s': (Math.max(...r.map(x => x.maxLag)) / 1000).toFixed(1), durata: m(x => x.sec).toFixed(0) })); if (r.some(x => !x.ok)) fail++;
  }
  process.exit(fail ? 1 : 0);
})();
