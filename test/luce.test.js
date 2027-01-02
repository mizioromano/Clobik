// Lettura delle sei facce con luci diverse: naturale, calda, fredda, con il bianco della telecamera che cambia. Uso: node test/luce.test.js
require('../core.js'); globalThis.Cube = require('../cube.js'); require('../solve.js'); require('../guide.js'); const C = globalThis.Cubo, N = +(process.env.N || 20); globalThis.Cube.initSolver();
let clock = 1000, sd = 5; performance.now = () => clock; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647, pick = a => a[R() * a.length | 0], PAL = { U: [225, 195, 168], R: [226, 4, 10], F: [75, 170, 52], D: [240, 218, 2], L: [250, 82, 1], B: [47, 108, 155] };
const turnQ = k => { const q = [[0, 0], [90, 0], [90, 90], [0, 90]]; return q; };
async function go(luce, deriva) {
  let real = C.SOLVED; for (let i = 0; i < 25; i++) real = C.apply(real, pick(C.MOVES));
  const ev = [], g = new globalThis.Guide(async s => s === C.SOLVED ? [] : globalThis.Cube.fromString(s).solve().trim().split(/\s+/), e => ev.push(e)), t0 = clock;
  let order = [], f, k, next = 0, riv = 0, esp = 0.6, tilt = 0; while (clock - t0 < 60000 && g.mode === 'scan') {
    clock += 33; if (clock > next) { next = clock + 1100; if (!order.length) order = [...C.FACES].sort(() => R() - 0.5); f = order.pop(); k = R() * 4 | 0; esp = 0.35 + R() * 0.4; riv = R() < 0.4 ? 15 + R() * 35 : 0; }
    const d = Math.sin(clock / 2500) * deriva, tint = [luce[0] * (1 + d), luce[1], luce[2] * (1 - d)], V = C.VIEW[f][k];
    const cell = (i, j) => PAL[real[i]].map((v, c) => Math.max(0, Math.min(255, (v * esp + riv * (j % 3) / 2 * 0.5) * tint[c] + (R() - 0.5) * 9))); // riv: riflesso diffuso della lampada, da un lato della faccia
    const faces = [{ rgb: V.map(cell), ok: Array(9).fill(true), n: 9, quad: turnQ(k), pts: [] }];
    // spesso si vede anche la faccia accanto, a destra
    const ax = C.AXES[f][k][0], n = [...C.FACES].find(x => C.dot(C.FR[x].n, ax) > 0.5); if (R() < 0.3) { const up = C.AXES[f][k][1], h = [0, 1, 2, 3].find(h => C.dot(C.AXES[n][h][1], up) > 0.5); faces.push({ rgb: C.VIEW[n][h].map(cell), ok: Array(9).fill(true), n: 9, quad: [[90, 0], [180, 0], [180, 90], [90, 90]], pts: [] }); }
    g.see(faces, clock); await new Promise(r => setImmediate(r));
  }
  return { ok: g.mode !== 'scan' && g.state === real, falsa: g.mode !== 'scan' && g.state !== real, s: (clock - t0) / 1000, ev, shots: g.shots };
}
(async () => {
  let male = 0; for (const [nome, luce, der] of [['naturale', [1, 1, 1], 0], ['un po\u2019 calda', [1.1, 1, 0.8], 0], ['calda', [1.15, 1, 0.65], 0], ['molto calda', [1.25, 1, 0.5], 0], ['fredda', [0.85, 1, 1.2], 0], ['verdognola', [0.9, 1.1, 0.8], 0], ['bianco che cambia', [1.1, 1, 0.8], 0.1]]) {
    const r = []; for (let i = 0; i < N; i++) r.push(await go(luce, der)); const t = r.filter(x => x.ok).map(x => x.s).sort((a, b) => a - b); male += N - t.length;
    console.log(nome.padEnd(18), `giuste ${t.length}/${N}, sbagliate ${r.filter(x => x.falsa).length}, mediana ${t[t.length >> 1]?.toFixed(1)} s, peggiore ${t.at(-1)?.toFixed(1)} s`);
  }
  console.log(male ? `luce: ${male} letture non riuscite` : 'luce ok'); process.exit(process.env.SOLO || !male ? 0 : 1);
})();
