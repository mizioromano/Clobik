// Prova l'inseguimento della striscia con immagini finte: ogni mossa è un giro vero, fotogramma per fotogramma, con le dita davanti e il cubo che si muove.
require('../core.js'); require('../track.js'); const { shoot } = require('./scena.js'), C = globalThis.Cubo, S = globalThis.Striscia, RAD = S.RAD;
let sd = +(process.env.SEME || 7); const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, pick = a => a[R() * a.length | 0], N = +(process.env.N || 25), HZ = +(process.env.HZ || 30), VERBOSE = process.env.DBG;
const F = 868, cx = 640, cy = 480, SZ = 240, sum = {};
const err = (A, B) => Math.acos(Math.max(-1, Math.min(1, ([0, 1, 2].reduce((q, i) => q + C.dot(A.m[i], B.m[i]), 0) - 1) / 2))) / RAD;
const rotate = (P, ax, a) => { const c = [0, 1, 2].map(j => C.rotAbout([P.m[0][j], P.m[1][j], P.m[2][j]], ax, a)); return { m: [0, 1, 2].map(i => c.map(q => q[i])), t: P.t }; };
function view(m, how) { // inquadratura da cui lo strato si vede: di spigolo, di piatto, oppure la faccia che gira di fronte
  for (;;) {
    const f = how === 'fronte' ? m[0] : pick([...C.FACES]), k = R() * 4 | 0, flat = how === 'piatto' || how === 'fronte'; let P = C.cubePose({ r1: [1, 0, 0], r2: [0, 1, 0], r3: [0, 0, 1], t: [0, 0, 0] }, f, k);
    P = rotate(P, [0, 1, 0], (flat ? 0.5 : 1.2) * (R() - 0.5)); P = rotate(P, [1, 0, 0], flat ? (R() - 0.5) * 0.5 : -0.3 - R() * 0.5); P = rotate(P, [0, 0, 1], (R() - 0.5) * 0.5); P.t = [(R() - 0.5) * 4, (R() - 0.5) * 3, 17 + R() * 5];
    const see = C.CELLS.filter((c, i) => S.LAY[m[0]][i] && -(P.m[2][0] * c.n[0] + P.m[2][1] * c.n[1] + P.m[2][2] * c.n[2]) > 0.35).length; if (see >= 3) return P;
  }
}
function play(how, wrong, whole) { // whole: si volta tutto il cubo e nessuna striscia gira
  const spin = pick([[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1], [0, 0, -1]]);
  let state = C.SOLVED; for (let i = 0; i < 25; i++) state = C.apply(state, pick(C.MOVES)); const move = pick(C.MOVES), T = S.target(move), other = wrong ? pick(C.MOVES.filter(m => m[0] !== move[0])) : null, P0 = view(other || move, how), real = other || move, RT = S.target(real);
  const means = Object.fromEntries([...C.FACES].map(f => [f, C.REFLAB[f].map(x => x + (R() - 0.5) * 6)])), esp = 0.35 + R() * 0.6, tr = new S.Tracker(), t1 = 400 + R() * 300, dur = (C.turns(real) === 2 ? 1.6 : 1) * (200 + R() * 450), ph = R() * 6, ax = C.norm([R() - 0.5, R() - 0.5, R() - 0.5]);
  const grip = [-1, 1].flatMap(sg => [0, 1, 2].slice(0, 1 + R() * 2.5).map(i => ({ p: [P0.m[0], P0.m[1], P0.m[2]].reduce((o, r, j) => C.add(o, r, [sg * (1.5 + R() * 0.5), i * 0.9 - 0.6 + R() * 0.5, -0.9 - R() * 0.7][j]), [0, 0, 0]), r: 0.45 + R() * 0.25 })));
  let q, turnedAll = 0, frames = 0, ms = 0, lay = 0, layN = 0, wrongLayer = 0;
  for (let t = 0; t < t1 + dur + 2500; t += 1000 / HZ) {
    const w = 0.16 * Math.sin(t / 420 + ph) + 0.05 * Math.sin(t / 130), x = Math.max(0, Math.min(1, (t - t1) / dur)), e = whole ? 0 : x * x * (3 - 2 * x), P = rotate(whole ? rotate(P0, spin, Math.PI / 2 * x) : P0, ax, w); P.t = C.add(P0.t, [0.5 * Math.sin(t / 500 + ph), 0.4 * Math.sin(t / 390), 0.6 * Math.sin(t / 700)]);
    const s = F * 7.4 / P.t[2], px0 = F * P.t[0] / P.t[2] + cx + (R() - 0.5) * 12, py0 = F * P.t[1] / P.t[2] + cy + (R() - 0.5) * 12, roi = { x: px0 - s / 2, y: py0 - s / 2, w: s, h: s };
    const px = shoot({ P, state, layer: e ? { f: real[0], ang: RT * e } : null, hands: grip, esp, noise: 5, F, cx, cy, roi, w: SZ, h: SZ, R }), a = performance.now();
    const faces = C.detect(px, SZ, SZ, 5, null, true); for (const d of faces) d.quad = d.quad.map(([x, y]) => [(x + 0.5) * s / SZ + roi.x - 0.5, (y + 0.5) * s / SZ + roi.y - 0.5]);
    const r = S.analyse(new S.Picture(px, SZ, SZ, roi, F, cx, cy, means), faces, q = tr.ask(state, move)); if (!r.still) continue; const o = tr.feed(r, move, t, q); ms += performance.now() - a; frames++;
    if (VERBOSE) console.log(t | 0, 'x', x.toFixed(2), 'facce', faces.length, 'fermo', r.still.c.toFixed(3), err(r.still.P, P) | 0, 'giro', r.turn?.c.toFixed(3), r.turn && err(r.turn.P, P) | 0, 'th', r.turn && (r.turn.th / RAD) | 0, 'altro', r.other && r.other.f + r.other.c.toFixed(3) + ' ' + (r.other.th / RAD | 0), 'strato', o.layer && o.layer.f + (o.layer.th / RAD | 0), o.done || '');
    if (x > 0 && o.P) { const q = err(o.P, P); if (q > 25) turnedAll++; }
    if (e > 0.25 && e < 0.9) { layN++; if (o.layer?.f === real[0] && Math.abs(S.wrap(o.layer.th - RT * e)) < 15 * RAD) lay++; else if (o.layer && o.layer.f !== real[0]) wrongLayer++; }
    if (o.done) return { late: t - t1 - dur, ok: !whole && o.done === real && x > 0.8, false: x < 0.8, turnedAll, frames, ms, lay, layN, wrongLayer, move, real, how, done: o.done };
  }
  return { late: null, ok: !!whole, turnedAll, frames, ms, lay, layN, wrongLayer, move, real, how };
}
let bad = 0; if (process.env.ELENCO) { const p = play; play = (...a) => { const x = p(...a); console.log('#', x.move, x.real, x.done, x.late | 0, 'girato', x.turnedAll + '/' + x.frames); return x; }; }
for (const [name, how, wrong, whole] of [['di spigolo', '', 0], ['di piatto', 'piatto', 0], ['faccia di fronte', 'fronte', 0], ['mossa sbagliata', '', 1], ['cubo voltato', '', 0, 1], ['voltato di piatto', 'piatto', 0, 1]].filter(x => !process.env.SOLO || x[0].includes(process.env.SOLO))) {
  const r = Array.from({ length: N }, () => play(how, wrong, whole)), hit = r.filter(x => x.ok).map(x => x.late).sort((a, b) => a - b), S1 = f => r.reduce((a, x) => a + f(x), 0);
  console.log(name.padEnd(17), JSON.stringify({ riconosciute: `${hit.length}/${N}`, false: r.filter(x => x.done && !x.ok).map(x => `${x.move}:${x.real}->${x.done}`).join(' '), perse: r.filter(x => !x.done).map(x => x.real).join(' '), 'ritardo ms': `${hit[hit.length >> 1] | 0} max ${hit.at(-1) | 0}`, 'cubo intero girato %': (S1(x => x.turnedAll) / S1(x => x.frames) * 100).toFixed(1), 'striscia vista durante il giro %': (S1(x => x.lay) / Math.max(1, S1(x => x.layN)) * 100).toFixed(0), 'strato sbagliato': S1(x => x.wrongLayer), ms: (S1(x => x.ms) / S1(x => x.frames)).toFixed(1) })); if (hit.length < N * 0.9) bad++;
}
process.exit(bad ? 1 : 0);
