// Partita intera senza visore: cubo finto davanti alla telecamera finta, app.js vero, lavoratori veri. Uso: node app.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), R0 = process.env.WEB || path.join(__dirname, '../..'), A = path.join(__dirname, '../app/src/main/assets');
const load = (ctx, ...f) => { for (const x of f) vm.runInContext(fs.readFileSync(x, 'utf8'), ctx, { filename: x }); return ctx; }, web = f => path.join(R0, f), as = f => path.join(A, f);
const make = () => vm.createContext({ console });
const main = load(make(), as('app.js'), ...['core.js', 'scene.js', 'track.js', 'guide.js'].map(web)), io = vm.runInContext('new ArrayBuffer(1048576)', main); main.boot(io);
const det = [0, 1].map(() => load(make(), as('worker.js'), web('core.js'), web('track.js'), web('detector-worker.js'))), sol = load(make(), as('worker.js'), web('cube.js'), web('solve.js'), web('solver-worker.js'));
require(web('core.js')); const { shoot } = require(web('test/scena.js')), C = globalThis.Cubo, inp = new Float64Array(io, 0, 256), res = new Float64Array(io, 2048, 256);
let sd = +(process.env.SEME || 3); const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, pick = a => a[R() * a.length | 0];
const HZ = 72, CAM = 60, LAG = 35, WORK = +(process.env.WORK || 22), LIM = +(process.env.LIM || 90) * 1000, F = 868, W = 1280, H = +(process.env.ALT || 1280);
// telecamera -> testa come sul Quest 3
const M4 = (x, y, z, t) => [...x, 0, ...y, 0, ...z, 0, ...t, 1], rx = (v, a) => C.rotAbout(v, [1, 0, 0], a), PITCH = 0.19;
const camHead = M4(rx([1, 0, 0], -PITCH), rx([0, -1, 0], -PITCH), rx([0, 0, -1], -PITCH), [-0.032, -0.0125, -0.075]), mul4 = (a, b) => { const o = []; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o.push([0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + r] * b[c * 4 + k], 0)); return o; };
const headAt = t => { const y = 0.05 * Math.sin(t / 1700), p = -0.42 + 0.03 * Math.sin(t / 1300), q = v => C.rotAbout(rx(v, p), [0, 1, 0], y); return M4(q([1, 0, 0]), q([0, 1, 0]), q([0, 0, 1]), [0.01 * Math.sin(t / 1100), 1.5, 0]); };
// MEZZI=1: solo mezzi giri, fatti in due quarti con una pausa in mezzo, come li fa la persona sul Quest
// VIA=1: alla quarta mossa il cubo esce dall'inquadratura per 6 s, poi torna
const VIA = !!process.env.VIA; let away = 0;
// DUE=1: finita la partita tocca Nuovo cubo, mostra il cubo risolto per 12 s e poi un cubo mescolato
const DUE = !!process.env.DUE; let again = 0;
const HALF = !!process.env.MEZZI; let real = C.SOLVED; for (let i = 0; i < (DUE ? 2 : HALF ? 9 : 20); i++) real = C.apply(real, pick(HALF ? C.MOVES.filter(m => m[1] === '2') : C.MOVES));
const VIEW = [[-.55, .5, .08], [.9, .45, -.1], [2.45, -.55, .12], [-2.4, -.5, 0], [1.8, .5, .3], [.3, -1.05, .1]];
let Rc = null, vi = 0, vt = 0, turn = null, idx = -1, doneAt = 0, late = [], lost = 0, looks = 0, far = [0, 9], st = {}, solveQ = null, lastRt = 0, resolved = null;
const euler = ([y, p, r]) => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => C.rotAbout(rx(C.rotAbout(v, [0, 1, 0], y), p), [0, 0, 1], r)); // colonne
const scene = []; // storia della posa e dello stato, per scattare con ritardo
function world(t) {
  const want = euler(VIEW[vi % 6]); if (!Rc) Rc = want; const k = 1 - Math.exp(-(t - lastRt) / 130); lastRt = t; let c = Rc.map((a, i) => C.add(C.mul(a, 1 - k), want[i], k)); const x = C.norm(c[0]), y = C.norm(C.add(c[1], x, -C.dot(c[1], x))); Rc = [x, y, C.cross(x, y)];
  let layer = null; if (turn) { const x = (t - turn.t) / turn.d; if (x >= 1 && turn.pause !== undefined && !turn.second) { real = C.apply(real, turn.m[0]); turn = { m: turn.m[0], t: t + turn.pause, d: turn.d, second: true }; } else if (x >= 1) { real = C.apply(real, turn.m); doneAt = t; turn = null; } else if (x > 0) { const q = turn.pause !== undefined ? 1 : C.turns(turn.m); layer = { f: turn.m[0], ang: (q === 3 ? 1 : -q) * Math.PI / 2 * x }; } }
  scene.push({ t, R: Rc, p: [0.02 * Math.sin(t / 2300), 1.31 + 0.01 * Math.cos(t / 1900), -0.36].map((v, i) => i === 1 && away && t - away < 6000 ? v - 0.9 : v), state: real, layer, head: headAt(t) }); if (scene.length > 40) scene.shift();
}
const work = [null, null]; const tab = {}; let camT = 0, T0 = 1000, calc = 0, calcN = 0, frames = 0, jsMs = 0;
(async () => {
  if (HALF) { await sol.solve(JSON.stringify({ id: 1, state: real })); for (let i = 0; i < 50 && !sol.take(); i++) await new Promise(r => setImmediate(r)); inp[0] = T0; main.prova(real, JSON.parse(sol.take()).moves.trim().split(/\s+/)); st.mode = 'guide'; }
  for (let t = T0; t < T0 + LIM; t += 1000 / HZ) {
    world(t); inp[0] = t; inp.set(headAt(t), 2); inp[20] = 0; let shot = null;
    if (t - camT >= 1000 / CAM - 1) { camT = t; shot = scene.findLast(s => s.t <= t - LAG) || scene[0]; inp[20] = 1; inp[21] = shot.t; inp[18] = W; inp[19] = H; inp[38] = F; inp.set(shot.head, 22); inp.set(camHead, 41); }
    for (let i = 0; i < 2; i++) if (work[i] && t >= work[i].end) { main.result(i, work[i].out, WORK); work[i] = null; }
    const a = performance.now(), ev = main.frame(); jsMs += performance.now() - a; frames++; await null;
    for (const e of ev ? JSON.parse(ev) : []) { if (e.solve) { await sol.solve(JSON.stringify(e.solve)); for (let i = 0; i < 50 && !sol.take(); i++) await new Promise(r => setImmediate(r)); main.solved(sol.take()); await new Promise(r => setImmediate(r)); } if (e.log && process.env.DBG) console.log((t / 1000).toFixed(2), e.log); if (e.log?.startsWith('Errore')) console.log(e.log); }
    const free = work.findIndex(w => !w);
    if (shot && free >= 0) { const q = main.ask(free); if (q) {
      const j = JSON.parse(q), m = mul4(shot.head, camHead), P = { m: [0, 1, 2].map(i => shot.R.map(c => m[i * 4] * c[0] + m[i * 4 + 1] * c[1] + m[i * 4 + 2] * c[2])), t: [0, 1, 2].map(i => C.dot([m[i * 4], m[i * 4 + 1], m[i * 4 + 2]], C.add(shot.p, [m[12], m[13], m[14]], -1)) / 0.019) };
      const inv = v => [0, 1, 2].map(k => P.m[0][k] * v[0] + P.m[1][k] * v[1] + P.m[2][k] * v[2]), hands = [-1, 1].map(s => ({ p: inv([s * 2.1, 0.9 + 0.3 * Math.sin(t / 1400), -0.3]), r: 0.55 }));
      const px = shoot({ P, state: shot.state, layer: shot.layer, hands, F, cx: W / 2, cy: H / 2, roi: j.roi, w: j.w, h: j.h, R, noise: 4 }), buf = vm.runInContext(`new ArrayBuffer(${px.length})`, det[free]); new Uint8Array(buf).set(px);
      const a = performance.now(), out = det[free].detect(buf, q); calc += performance.now() - a; calcN++; if (process.env.VEDI && t > T0 + 1000) { const P3 = v => { const X = [0, 1, 2].map(a => C.dot(P.m[a], v) + P.t[a]); return [F * X[0] / X[2] + W / 2, F * X[1] / X[2] + H / 2]; }; for (const f of JSON.parse(out).faces) { let b = null; for (const g of C.FACES) { const G = C.FR[g], cs = [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]].map(([u, v]) => P3(C.add(C.add(C.mul(G.n, 1.5), G.u, u), G.v, v))); for (let k = 0; k < 4; k++) { const e = Math.max(...f.quad.map((p, j) => Math.hypot(p[0] - cs[(j + k) % 4][0], p[1] - cs[(j + k) % 4][1]))); if (!b || e < b.e) b = { e, g }; } } const k = `vista ${vi % 6} ${b.e < 12 ? b.g : 'SBAGLIATA'} n${f.n} ok${f.ok.filter(Boolean).length} ${f.val ? 'contorno' : 'griglia'}`; tab[k] = (tab[k] || 0) + 1; } }
      work[free] = { end: t + WORK + 8, out }; } }
    if (VIA && !away && st.mode === 'guide' && st.idx === 3) away = t; const s = JSON.parse(main.stato()), pd = s.panel ? Math.hypot(...C.add(s.panel, [inp[14], inp[15], inp[16]], -1)) : 0.7; if (t > T0 + 2000) { far[0] = Math.max(far[0], pd); far[1] = Math.min(far[1], pd); }
    if (s.mode === 'scan' && t - vt > 1400) { vi++; vt = t; }
    if (process.env.LETTURA && (s.mode === 'guide' || t - T0 > LIM - 500)) { console.log(JSON.stringify({ lettura: +((t - T0) / 1000).toFixed(1), giusta: s.mode === 'guide' && s.state === real, facce: s.shots })); process.exit(0); } // solo la lettura delle facce
    if (s.mode === 'guide') {
      if (st.mode !== 'guide') console.log(`cubo: ${s.kind}`), console.log(`facce lette e soluzione in ${((t - T0) / 1000).toFixed(1)} s, ${s.len} mosse, stato giusto: ${s.state === real}`);
      if (s.idx !== idx) { if (doneAt) { late.push(t - doneAt); if (s.state !== real) lost++; } idx = s.idx; if (turn) { /* la persona sta ancora girando */ } else if (real === s.state) { turn = { m: s.move, t: t + 500, d: 300 + R() * 300, pause: s.move[1] === '2' && (HALF || R() < 0.5) ? R() * 900 : undefined }; } doneAt = 0; looks = t; }
      else if (away && t - away < 6500) { /* cubo fuori vista: nessuna mossa */ }
      else if (!turn && s.state === real) { turn = { m: s.move, t: t + 300, d: 400 }; doneAt = 0; }
      else if (!turn && doneAt && t - Math.max(doneAt, looks) > 1500) { vi++; looks = t; if (process.env.DBG) console.log('cambio vista', s.move); }
    }
    st = s; if (DUE && again && real === C.SOLVED && (s.mode === 'done' || t - again > 12000)) { console.log(`cubo già risolto: ${s.mode === 'done' ? 'riconosciuto' : 'NON riconosciuto'} in ${((t - again) / 1000).toFixed(1)} s`); for (let i = 0; i < 20; i++) real = C.apply(real, pick(C.MOVES)); main.premi('nuovo', 'prova'); again = t; }
    if (DUE && s.mode === 'guide' && again) { console.log(`seconda partita: lettura in ${((t - again) / 1000).toFixed(1)} s, stato giusto: ${s.state === real}`); process.exit(s.state === real ? 0 : 1); }
    if (DUE && s.mode === 'done' && !again) { console.log('prima partita finita'); main.premi('nuovo', 'prova'); again = t; continue; }
    if (s.mode === 'done' && !again) { resolved = t; break; }
  }
  if (process.env.VEDI) console.log(tab); late.sort((a, b) => a - b); const good = resolved && real === C.SOLVED;
  console.log(JSON.stringify({ risolto: !!good, secondi: resolved && Math.round((resolved - T0) / 1000), mossa: `${st.idx}/${st.len}`, 'ritardo mediano ms': late[late.length >> 1] | 0, 'oltre 1 s': late.filter(x => x > 1000).length, 'letture con stato diverso': lost, 'distanza cubo virtuale m': far.map(x => x.toFixed(2)).join(' max, ') + ' min', 'calcolo ms': +(calc / calcN).toFixed(1), 'frame() ms': +(jsMs / frames).toFixed(2) }));
  process.exit(good ? 0 : 1);
})();
