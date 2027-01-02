// Prova la guida senza browser: un cubo simulato con luci diverse, dita, riflessi e una persona che salta o sbaglia mosse.
require('../core.js'); require('../guide.js'); const C = globalThis.Cubo;
let Cube; try { Cube = require('cubejs'); } catch { Cube = require('../cube.js'); globalThis.Cube = Cube; require('../solve.js'); } Cube.initSolver();
let sd = +(process.env.SEME || 5); const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, pick = a => a[R() * a.length | 0];
// colori misurati sul Quest 3; esp: l'esposizione che cambia da una vista all'altra
const PAL = { U: [225, 195, 168], R: [226, 4, 10], F: [75, 170, 52], D: [240, 218, 2], L: [250, 82, 1], B: [47, 108, 155] };
let clock = 1000; performance.now = () => clock;
// oltre questa inclinazione il riconoscitore trova la faccia; sotto, la legge solo come lato di sbieco (se SBIECO non è spento)
let DI_LATO = 0.4; const SBIECO = process.env.SBIECO !== '0';
let HANDS = null; // mani realistiche, solo in alcune prove
let esp = 1, storti = {}; // storti: caselle lette del colore sbagliato finché non si cambia vista (riflessi, ombre)
function look(state, V, light, tint, finger, hard) { // V: assi dell'immagine (destra, su, verso chi guarda) in coordinate del cubo
  const out = [];
    const colors = (idx, n, ok, more) => { const g = esp * (0.62 + 0.45 * Math.max(0, C.dot(n, light))); return idx.map((i, j) => {
      let c = PAL[storti[i] || state[i]].map((x, q) => x * g * tint[q]); ok[j] = true;
      if (Object.values(finger).includes(i)) { if (R() < 0.7) ok[j] = false; c = [215 * g, 105 * g, 76 * g]; } else if (R() < 0.02 * hard) c = c.map(x => x * 0.4 + 150);
      return c.map(x => Math.max(0, Math.min(255, x + (R() + R() - 1) * 7 * hard * more)));
    }); };
  for (const f of C.FACES) {
    const n = C.FR[f].n, z = C.dot(n, V[2]); if (z < DI_LATO || R() < 0.12) continue;
    let k = 0, b = -9; for (let q = 0; q < 4; q++) { const u = C.AXES[f][q][0], x = C.dot(u, V[0]), y = -C.dot(u, V[1]), c = x / Math.hypot(x, y); if (c > b) { b = c; k = q; } }
    const [u, v] = C.AXES[f][k], P = (a, b) => { const p = C.add(C.add(C.mul(n, 1.5), u, a), v, b); return [300 + 40 * C.dot(p, V[0]), 300 - 40 * C.dot(p, V[1])]; };
    const ok = [], rgb = colors(C.VIEW[f][k], n, ok, 1);
    out.push({ rgb, ok, n: ok.filter(Boolean).length, quad: [P(-1.5, -1.5), P(1.5, -1.5), P(1.5, 1.5), P(-1.5, 1.5)], pts: [], z, f, k });
  }
  if (HANDS) for (const d of out) { // mani: coprono un angolo della faccia, pelle letta a volte come casella buona
    const c = pick([0, 2, 6, 8]), side = pick([-1, 1]), m = R() < 0.5 ? [c] : [c, 3 * (c / 3 | 0) + 1]; if (R() < 0.25) m.push(c < 3 ? c + 3 : c - 3);
    for (const i of HANDS.cover(d.f, m)) { d.rgb[i] = [150 + R() * 40, 74 + R() * 18, 54 + R() * 15].map(x => x * esp); d.ok[i] = R() < 0.4; }
    if (HANDS.turning && R() < 0.7) { const row = pick([0, 2]); for (const i of [0, 1, 2]) { d.rgb[row * 3 + i] = PAL[pick([...C.FACES])].map(x => x * esp * (0.6 + R() * 0.4)); d.ok[row * 3 + i] = R() < 0.6; } } // strato a metà giro
    d.n = d.ok.filter(Boolean).length;
  }
  const l = out.filter(d => d.n >= 6).sort((a, b) => b.n - a.n || b.z - a.z).slice(0, 3), t = l[0];
  if (t && SBIECO) { const w = []; for (let s = 0; s < 4; s++) { const [g, h] = C.SIDE[t.f][t.k][s], z = C.dot(C.FR[g].n, V[2]); if (z < 0.2) continue; const ok = [], rgb = colors(C.VIEW[g][h], C.FR[g].n, ok, z < 0.35 ? 2 : 1.3); if (HANDS) for (let i = 0; i < 9; i++) if (HANDS.side[g] && HANDS.side[g][i]) { rgb[i] = [150, 74, 54].map(x => x * esp * (0.8 + R() * 0.4)); ok[i] = R() < 0.6; } w.push({ s, rgb, ok }); } t.sides = R() < 0.5 ? [w, []] : [w.map(x => ({ ...x, s: (x.s + 2) % 4 })), w]; }
  for (const x of l) { delete x.f; delete x.k; } return l;
}
const view = () => { const z = C.norm([R() - .5, R() - .5, R() - .5]), x = C.norm(C.cross(C.norm([R() - .5, R() - .5, R() - .5]), z)); return [x, C.cross(z, x), z]; };
async function run(n, hard, flaws, still, hands) {
  let changes = 0, wrongTurn = 0, alone = 0, lastReal = '', lastIdx = -1;
  DI_LATO = still ? 0.6 : 0.4; const waits = []; let doneAt = 0, before = 0;
  let real = C.SOLVED, last = ''; for (let i = 0; i < n; i++) { let m; do m = pick(C.MOVES); while (m[0] === last); last = m[0]; real = C.apply(real, m); }
  const g = new globalThis.Guide(async s => s === C.SOLVED ? [] : Cube.fromString(s).solve().trim().split(/\s+/), () => { }), light = C.norm([R() - .5, 1, R()]), tint = [0.9 + R() * .15, 0.95, 0.8 + R() * .25];
  let V = view(), finger = {}, wrongState = 0, rescans = 0, first = 240, lag = 0, maxLag = 0, sinceMove = 0, moves = 0, badShow = 0, shown = 0, wasGuide = false, start = clock;
  const grip = () => { const memo = {}; HANDS = { turning: false, cover: (f, m) => memo[f] ||= R() < 0.75 ? m : [], side: Object.fromEntries([...C.FACES].map(f => [f, R() < 0.35 ? Array(9).fill(1) : Array.from({ length: 9 }, () => R() < 0.3)])) }; };
  const turnView = () => { V = view(); if (hands) grip(); esp = hands ? 0.3 + R() * 0.35 : 0.5 + R() * 0.55; finger = {}; storti = {}; if (hands === 2 && g.mode === 'guide') for (let i = 0; i < 54; i++) if (i % 9 !== 4 && R() < 0.05) storti[i] = pick([...C.FACES]); for (const f of C.FACES) if (R() < 0.5) finger[f] = C.VIEW[f][0][pick([0, 1, 2, 3, 5, 6, 7, 8])]; };
  let stuckAt = 0, puzzled = 0, asked = 0, shownBy = 0, nextView = 0, nextMove = 0;
  while (clock - start < 240000) {
    clock += 33; await 0; await 0; await 0;
    if (g.mode !== 'guide' && nextView > clock + 5000) nextView = clock;
    if (clock > nextView) { turnView(); nextView = clock + (still && g.mode === 'guide' ? 1e9 : 700 + R() * 700); }
    // «Fammi vedere la faccia…»: la persona la mostra dopo circa un secondo
    if (still && g.mode === 'guide' && g.canSee === false) { if (!(asked ||= clock)) ; else if (clock - asked > 1000) { do turnView(); while (C.dot(C.FR[g.move?.[0] || 'U'].n, V[2]) < 0.45); asked = clock; shownBy++; } } else asked = 0;
    if (still && g.doubt) { if (!(puzzled ||= clock)) ; else if (clock - puzzled > 1500) { turnView(); puzzled = clock; } } else puzzled = 0; // «fammelo vedere da un altro lato»
    if (still && doneAt && clock - doneAt > 5000) { turnView(); doneAt += 2500; } // non se n'è accorta: la persona gira il cubo
    if (doneAt && g.moves0 !== undefined && g.state === real) { waits.push((clock - before) / 1000); doneAt = 0; if (still && R() < 0.3) turnView(); }
    if (hands) { // il cubo non sta mai fermo; subito dopo la mossa lo strato è a metà giro e spesso non si legge niente
      const a = (R() - 0.5) * 0.05, ax = C.norm([R() - 0.5, R() - 0.5, R() - 0.5]); V = V.map(v => C.rotAbout(v, ax, a)); HANDS.turning = clock - before < 500;
    }
    g.see(hands && clock - before < 500 && R() < 0.6 ? [] : look(real, V, light, tint, finger, hard), clock); await new Promise(r => setImmediate(r));
    if (g.mode === 'guide' && real === lastReal && g.state !== real && lastIdx >= 0 && wasState === real) alone++; lastReal = real; lastIdx = g.mode === 'guide' ? g.idx : -1; if (wasState && g.mode === 'guide' && g.state !== wasState && lastMode === 'guide') { changes++; if (g.state !== real) wrongTurn++; } var wasState = g.state, lastMode = g.mode;
    if (g.help) { if (!(stuckAt ||= clock)) ; else if (clock - stuckAt > 15000) { g.reset(); stuckAt = 0; } } else stuckAt = 0; // dopo 15 s la persona tocca Rileggi
    if (g.mode === 'guide') {
      if (!wasGuide) { wasGuide = true; first = Math.min(first, (clock - start) / 1000); nextMove = clock + 1500; if (g.state !== real) wrongState++; }
      if (!g.doubt) { shown++; if (g.state !== real) { badShow++; lag += 33; maxLag = Math.max(maxLag, lag); } else lag = 0; } else lag = 0;
      if (clock > nextMove && (!still || !doneAt) && !g.doubt && g.move) { // la persona esegue ciò che vede; a volte sbaglia o fa anche la mossa dopo
        moves++; const x = R(); let ms = [g.move];
        if (x < flaws) ms = [pick(C.MOVES)]; else if (x < flaws * 2) ms = g.plan.slice(g.idx, g.idx + 2); else if (x < flaws * 2.5) ms = [pick(C.MOVES), pick(C.MOVES)];
        for (const m of ms) real = C.apply(real, m); doneAt = before = clock; g.moves0 = 1; nextMove = clock + 1500 + R() * 1500;
      }
    } else if (g.mode === 'scan' && wasGuide) { wasGuide = false; rescans++; }
    if (g.mode === 'done' && (g.state === real || clock > nextMove + 9000)) break;
  }
  if (process.env.DBG && !(real === C.SOLVED && g.mode === 'done')) console.log('FALLITO', g.mode, g.idx + '/' + g.plan.length, 'shots', g.shots.length, g.note, 'giusto', g.state === real, 'dubbio', g.doubt, 'canSee', g.canSee, 'riletture', rescans, 'mosse', moves);
  HANDS = null; return { wrongTurn, shownBy, alone, waits, first, ok: real === C.SOLVED && g.mode === 'done', wrongState, rescans, moves, maxLag, bad: badShow / Math.max(1, shown), sec: (clock - start) / 1000 };
}
(async () => {
  let fail = 0;
  for (const [name, n, hard, flaws, still, hands] of [['normale', 25, 1, 0], ['pochi giri', 4, 1, 0], ['colori difficili', 25, 2, 0], ['mosse sbagliate', 25, 1, 0.12], ['tutto insieme', 12, 1.7, 0.1], ['cubo tenuto fermo', 25, 1, 0, true], ['fermo, difficile', 25, 2, 0.05, true], ['mani vere', 25, 1, 0, true, true], ['mani, sbagli', 25, 1.3, 0.08, true, true], ['letture storte', 25, 1, 0, true, 2]].filter(x => !process.env.SOLO || x[0].includes(process.env.SOLO))) {
    const N = +(process.env.N || 12), r = []; const t = process.hrtime.bigint(); for (let i = 0; i < N; i++) r.push(await run(n, hard, flaws, still, hands)); const m = f => r.reduce((s, x) => s + f(x), 0) / N;
    console.log(name.padEnd(18), JSON.stringify({ risolti: `${r.filter(x => x.ok).length}/${N}`, letturaSbagliata: r.reduce((s, x) => s + x.wrongState, 0), 'lettura s': m(x => x.first).toFixed(0) + ' max ' + Math.max(...r.map(x => x.first)).toFixed(0), 'richieste': m(x => x.shownBy).toFixed(1), 'cambi falsi': r.reduce((s, x) => s + x.wrongTurn, 0), 'avanti da sola': r.reduce((s, x) => s + x.alone, 0), riletture: m(x => x.rescans).toFixed(2), 'vista entro 1 s %': (w => (w.filter(x => x < 1).length / w.length * 100).toFixed(0))(r.flatMap(x => x.waits)), 'attesa media': (w => (w.reduce((a, b) => a + b, 0) / w.length).toFixed(1))(r.flatMap(x => x.waits)), mosse: m(x => x.moves).toFixed(0), 'non allineato %': (m(x => x.bad) * 100).toFixed(1), 'max s': (Math.max(...r.map(x => x.maxLag)) / 1000).toFixed(1), durata: m(x => x.sec).toFixed(0) })); if (r.some(x => !x.ok)) fail++;
  }
  process.exit(fail ? 1 : 0);
})();
