// Partita intera simulata: immagini finte, riconoscimento, striscia e guida insieme. Una persona segue le mosse, volta il cubo, lo copre con le dita e a volte esce dall'inquadratura.
require('../core.js'); require('../track.js'); require('../guide.js'); const { shoot } = require('./scena.js'), C = globalThis.Cubo, S = globalThis.Striscia, RAD = S.RAD;
let sd = +(process.env.SEME || 3); const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, pick = a => a[R() * a.length | 0];
let clock = 1000, wholeAt = 1000, nth = 0, drops = 0; const real0 = performance.now.bind(performance); performance.now = () => clock;
const F = 868, cx = 640, cy = 480, SZ = 200, FE = F * +(process.env.FOC || 1.04), DT = 1000 / +(process.env.HZ || 30), MOVES = +(process.env.N || 20), LOG = process.env.DBG, MEZZI = +(process.env.MEZZI || 0), STACCO = +(process.env.STACCO || 0);
const rotate = (P, ax, a) => { const c = [0, 1, 2].map(j => C.rotAbout([P.m[0][j], P.m[1][j], P.m[2][j]], ax, a)); return { m: [0, 1, 2].map(i => c.map(q => q[i])), t: P.t }; };
const err = (A, B) => Math.acos(Math.max(-1, Math.min(1, ([0, 1, 2].reduce((q, i) => q + C.dot(A.m[i], B.m[i]), 0) - 1) / 2))) / RAD;
const ortho = m => { const x = C.norm([m[0][0], m[1][0], m[2][0]]), y0 = [m[0][1], m[1][1], m[2][1]], y = C.norm(C.add(y0, x, -C.dot(x, y0))), z = C.cross(x, y); return [0, 1, 2].map(i => [x[i], y[i], z[i]]); };
function pose(face) { // presa a tre quarti, con una faccia a caso verso chi guarda (o quella chiesta)
  let P = C.cubePose({ r1: [1, 0, 0], r2: [0, 1, 0], r3: [0, 0, 1], t: [0, 0, 0] }, face || pick([...C.FACES]), R() * 4 | 0); P = rotate(P, [0, 1, 0], 1.3 * (R() - 0.5)); P = rotate(P, [1, 0, 0], -0.1 - R() * 0.7); P = rotate(P, [0, 0, 1], (R() - 0.5) * 0.6); return P;
}
(async () => {
  let state = C.SOLVED; const back = []; for (let i = 0; i < MOVES; i++) { let m; do m = pick(MEZZI ? C.MOVES.filter(m => m[1] === '2') : C.MOVES); while (back.length && m[0] === back[0][0]); state = C.apply(state, m); back.unshift(C.makeMove(m[0], -C.turns(m))); }
  const g = new globalThis.Guide(async () => [], () => { }); g.mode = 'guide'; g.state = state; g.plan = back; g.idx = 0; g.means = Object.fromEntries([...C.FACES].map(f => [f, C.REFLAB[f].map(x => x + (R() - 0.5) * 8)])); g.settle();
  const tr = new S.Tracker(), Posa = S.Posa && new S.Posa(); let rest = state, cur = pose(), goal = cur, t = [0, 0, 20], turn = null, next = clock + 1000, done = null, holdT = 0, grip = [], out = 0, moves = 0, tries = 0, wrong = 0, resets = 0, ms = 0, frames = 0, last = '', jumps = 0, zmax = 0, zmin = 9, zn = 0, off = 0, offN = 0, zl = 0, queue = [], desync = 0, back0 = 0, how = '', lastShow = 0; const waits = [], lost = [];
  const regrip = () => { grip = [-1, 1].flatMap(sg => [0, 1, 2, 3].slice(0, 2 + R() * 2.5).map(i => ({ p: [cur.m[0], cur.m[1], cur.m[2]].reduce((o, r, j) => C.add(o, r, [sg * (1.25 + R() * 0.6), i * 0.8 - 1.1 + R() * 0.4, -1 - R() * 0.8][j]), [0, 0, 0]), r: 0.42 + R() * 0.25 }))); }; regrip();
  const end = clock + MOVES * 9000;
  while (clock < end && !(g.mode === 'done' && rest === C.SOLVED)) {
    clock += DT * (R() < 0.08 ? 2 : 1); await 0;
    // la persona
    if (!turn && !done && clock > next && g.move && !g.doubt) {
      const see = C.CELLS.filter((c, i) => S.LAY[g.move[0]][i] && -(cur.m[2][0] * c.n[0] + cur.m[2][1] * c.n[1] + cur.m[2][2] * c.n[2]) > 0.3).length;
      if (see < 3) { if (goal === cur || err(goal, cur) < 5) goal = pose(R() < 0.5 ? g.move[0] : null); next = clock + 400; }
      else { const d = C.turns(g.move) === 2 ? 1.6 : 1; turn = { m: g.move, t: clock, d: d * (180 + R() * 420) * (MEZZI ? 2 : 1), pause: MEZZI && C.turns(g.move) === 2 }; moves++; }
    }
    if ((g.mode === 'check' || (g.mode === 'done' && rest !== C.SOLVED)) && !turn && clock > next + 1500) { goal = pose(); next = clock; } // «risolto» ma non è vero: la persona guarda il cubo
    // l'app perde il filo: il cubo vero è avanti di qualche mossa che lei non ha visto. Quanto ci mette a riprendersi?
    if (STACCO && !turn && !done && !desync && clock > 4000 && g.mode === 'guide') { let l = ''; for (let i = 0; i < STACCO; i++) { let m; do m = pick(C.MOVES); while (m[0] === l); l = m[0]; rest = C.apply(rest, m); } desync = clock; }
    if (desync > 0 && !back0) { if (g.state === rest || g.mode === 'scan') { back0 = clock - desync; how = g.mode === 'scan' ? 'rilettura' : 'da sola'; break; } if (clock - lastShow > 1500) { goal = pose(); lastShow = clock; } next = clock + 500; if (clock - desync > 40000) { how = 'MAI'; break; } }
    const x = turn ? Math.min(1, (clock - turn.t) / turn.d) : 0, y0 = turn?.pause ? (x < 0.3 ? x / 0.6 : x < 0.7 ? 0.5 : 0.5 + (x - 0.7) / 0.6) : x, e = y0 * y0 * (3 - 2 * y0); let layer = e ? { f: turn.m[0], ang: S.target(turn.m) * e } : null;
    if (turn && x >= 1) { rest = C.apply(rest, turn.m); done = { m: turn.m, t: clock }; turn = null; layer = null; tries = 0; if (R() < 0.4) goal = pose(); if (R() < 0.07) out = clock + 500 + R() * 700; }
    if (done && g.state === rest) { waits.push(clock - done.t); if (clock - done.t > 1500) lost.push(done.m + ' ' + Math.round(clock - done.t)); done = null; next = clock + 250 + R() * 900; if (R() < 0.3) { goal = pose(); } regrip(); }
    if (done && clock - done.t > 1800 * (tries + 1)) { tries++; goal = pose(tries % 2 ? done.m[0] : null); }
    const k = 1 - Math.exp(-DT / 110); cur = { m: ortho(cur.m.map((r, i) => r.map((v, j) => v + (goal.m[i][j] - v) * k))), t }; if (err(goal, cur) > 170) cur = rotate(cur, [0, 1, 0], 0.1); if (goal !== cur && err(goal, cur) < 2) goal = cur;
    t = [1.5 * Math.sin(clock / 900), Math.sin(clock / 700), 19 + 3 * Math.sin(clock / 1500)]; const P = rotate(cur, [1, 0, 0], 0.08 * Math.sin(clock / 300)); P.t = clock < out ? [30, 0, 20] : t;
    const s = F * 7.4 / P.t[2], roi = { x: F * t[0] / t[2] + cx - s / 2 + (R() - 0.5) * 16, y: F * t[1] / t[2] + cy - s / 2 + (R() - 0.5) * 16, w: s, h: s };
    const px = shoot({ P, state: rest, layer, hands: grip, esp: 0.45 + 0.2 * Math.sin(clock / 4000), noise: 5, F, cx, cy, roi, w: SZ, h: SZ, R });
    const was = g.state, m0 = g.mode, a = real0(); const cam = { lamp: [1, 1, 1], F: FE * SZ / s, cx: (cx - roi.x) * SZ / s, cy: (cy - roi.y) * SZ / s }, faces = C.detect(px, SZ, SZ, 5, null, true).filter(f => C.skew(f.quad, cam) < 0.025), full = faces.filter(f => f.n >= 7); // come in detector-worker.js
    if (!full.length && (!tr.P || ++nth % 2)) { const o = C.outline(px, SZ, SZ, cam, 5, full); if (o.length) faces.splice(0, 9, ...full, ...o); } if (faces.some(f => f.n >= 7)) wholeAt = clock;
    for (const d of faces) { d.quad = d.quad.map(([x, y]) => [(x + 0.5) * s / SZ + roi.x - 0.5, (y + 0.5) * s / SZ + roi.y - 0.5]); for (const p of d.pts) { p.x = (p.x + 0.5) * s / SZ + roi.x - 0.5; p.y = (p.y + 0.5) * s / SZ + roi.y - 0.5; } }
    let o = null, r = null; if (g.mode !== 'scan' && g.mode !== 'solving') { const q = tr.ask(g.state, g.move); r = S.analyse(new S.Picture(px, SZ, SZ, roi, FE, cx, cy, g.means), faces, q); if (clock - wholeAt > 2500) { if (tr.P) { tr.reset(); drops++; } } else if (r.still) { o = tr.feed(r, g.move, clock, q); g.track(o, clock); } else r = null; }
    if (faces[0]?.n >= 6) { const at = (x, y) => { const a = Math.round((x - roi.x + 0.5) * SZ / s - 0.5), b = Math.round((y - roi.y + 0.5) * SZ / s - 0.5); if (a < 1 || b < 1 || a > SZ - 2 || b > SZ - 2) return null; const i = (b * SZ + a) * 4; return [px[i], px[i + 1], px[i + 2]]; }; faces[0].sides = C.sides(faces[0].quad, FE, cx, cy, at); }
    g.see(faces, clock); ms += real0() - a; frames++;
    if (g.state !== was && g.state !== rest && !(turn && (C.apply(rest, turn.m) === g.state || (turn.pause && x > 0.25 && [1, 3].some(z => C.apply(rest, C.makeMove(turn.m[0], z)) === g.state)))) && m0 === 'guide') { wrong++; if (LOG) console.log('CAMBIO FALSO', clock | 0, o?.done, 'giro', r?.turn?.c.toFixed(3), r?.turn && r.turn.th / RAD | 0, 'fermo', r?.still?.c.toFixed(3), 'key', JSON.stringify(r?.key), 'proof', tr.dbg, 'idx', g.idx, g.note); }
    if (g.mode === 'scan') { resets++; if (LOG) console.log('RILETTURA', g.note); g.mode = 'guide'; g.state = rest; g.plan = Cubi(rest); g.idx = 0; g.means = { ...C.REFLAB }; g.settle(); tr.reset(); done = null; }
    if (o?.ok && o.P && clock > out) { const z = o.P.t[2] / (t[2] * FE / F); zn++; if (z > 1.15 || z < 0.87) { jumps++; zmax = Math.max(zmax, z); zmin = Math.min(zmin, z); } offN++; if (err(o.P, P) > 30) { off++; if (process.env.STORTO) { const I = new S.Picture(px, SZ, SZ, roi, FE, cx, cy, g.means), T = { m: P.m, t: [P.t[0], P.t[1], P.t[2] * FE / F] }; console.log(clock | 0, 'storto', err(o.P, P) | 0, 'z', z.toFixed(2), 'usato', Math.min(r.still.c, r.turn?.c ?? 1, r.other?.c ?? 1).toFixed(3), 'vero', I.fit(T, S.digits(rest), layer?.f, layer?.ang || 0).toFixed(3), 'giro', x.toFixed(2), 'facce', faces.length, 'seme', !!r.still.seed, 'strato', o.layer ? o.layer.f + (o.layer.th / RAD | 0) : '-', 'vere', turn?.m || '-'); } } }
    if (LOG && (done || turn || process.env.DBG > 1)) console.log(clock | 0, 'x', x.toFixed(2), done ? 'FATTA ' + done.m + ' ' + (clock - done.t | 0) : '', 'attesa', g.move, 'facce', faces.length, 'fermo', r?.still?.c.toFixed(3), r?.still && err(r.still.P, P) | 0, 'giro', r?.turn?.c.toFixed(3), r?.turn && err(r.turn.P, P) | 0, 'th', r?.turn && (r.turn.th / RAD) | 0, 'altro', r?.other && r.other.f + r.other.c.toFixed(3) + ' ' + (r.other.th / RAD | 0), o?.ok ? 'ok' : '--', 'z', r?.still && (r.still.P.t[2] / t[2]).toFixed(2), g.doubt ? 'dubbio' : '', g.canSee);
  }
  function Cubi() { return back.slice(back.length - 1); }
  waits.sort((a, b) => a - b); if (STACCO) return console.log('stacco', STACCO, how, back0 | 0, 'dubbio', g.doubt, 'sicuro', tr.mean.toFixed(2));
  console.log(JSON.stringify({ seme: process.env.SEME || 3, finito: g.mode === 'done' && rest === C.SOLVED, mosse: moves, 'attesa mediana': waits[waits.length >> 1] | 0, 'oltre 1,5 s': lost, 'cambi falsi': wrong, sganci: drops, riletture: resets, 'distanza sbagliata %': +(jumps / Math.max(1, zn) * 100).toFixed(1), da: +zmin.toFixed(2), a: +zmax.toFixed(2), 'orientamento sbagliato %': +(off / Math.max(1, offN) * 100).toFixed(1), ms: +(ms / frames).toFixed(1), s: (clock - 1000) / 1000 | 0 }));
})();
