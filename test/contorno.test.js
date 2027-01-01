// Facce senza fessure visibili (cubo risolto o quasi): vanno lette lo stesso. Uso: node test/contorno.test.js
require('../core.js'); const C = globalThis.Cubo, { shoot } = require('./scena.js'), assert = require('assert'); let sd = 7; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647;
const F = 863, N = 30; for (const [name, moves, min] of [['risolto', [], 0.95], ['F2', ['F2'], 0.85], ['F2 R2 U2', ['F2', 'R2', 'U2'], 0.85]]) {
  const state = moves.reduce(C.apply, C.SOLVED); let good = 0;
  for (let i = 0; i < N; i++) {
    const [a, b, d] = [(R() - 0.5) * 0.8, 0.3 + (R() - 0.5) * 0.9, (R() - 0.5) * 1.1], c = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => C.rotAbout(C.rotAbout(C.rotAbout(v, [0, 0, 1], a), [1, 0, 0], b), [0, 1, 0], d)), P = C.cubePose({ r1: c[0], r2: c[1], r3: c[2], t: [0, 0, 19 + R() * 8] }, C.FACES[R() * 6 | 0], 0);
    const w = 260, k = w / 380, roi = { x: P.t[0] / P.t[2] * F + 450, y: P.t[1] / P.t[2] * F + 450, w: 380, h: 380 }, px = shoot({ P, state, F, cx: 640, cy: 640, roi, w, h: w, R, noise: 4 }), faces = C.detect(px, w, w, 5, null, true).filter(f => f.n > 6), o = C.outline(px, w, w, { F: F * k, cx: (640 - roi.x) * k, cy: (640 - roi.y) * k }, 5, faces);
    const at = v => { const X = [0, 1, 2].map(a => C.dot(P.m[a], v) + P.t[a]); return [(F * X[0] / X[2] + 640 - roi.x) * k, (F * X[1] / X[2] + 640 - roi.y) * k]; };
    if ([...faces, ...o].some(f => [...C.FACES].some(g => { const G = C.FR[g], q = [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]].map(([u, v]) => at(C.add(C.add(C.mul(G.n, 1.5), G.u, u), G.v, v))); return [0, 1, 2, 3].some(j => f.quad.every((p, i) => Math.hypot(p[0] - q[(i + j) % 4][0], p[1] - q[(i + j) % 4][1]) < 9)); }))) good++;
  }
  console.log(name, `${good}/${N}`); assert(good / N >= min);
}
console.log('contorno ok');
