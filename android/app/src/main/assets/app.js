// Logica dell'app: lega riconoscimento, guida e disegno (file della versione web) al visore. Nessuna chiamata di sistema:
// Java scrive i dati del fotogramma nella memoria condivisa, chiama frame() e disegna ciò che trova nella stessa memoria.
var self = globalThis, clock = 0;
var performance = { now: () => clock };
var boot = io => {
const C = self.Cubo, S = self.Scena, { M, Mesh } = S, { add, mul, dot, cross, norm, rotAbout } = C;
const NAME = { U: 'bianca', R: 'rossa', F: 'verde', D: 'gialla', L: 'arancione', B: 'blu' };
const CUBIE = 0.019, PW = 0.30, PH = 0.114, PX = 1024, PY = Math.round(1024 * PH / PW), PV = 0.12;
const BIG = 0.026, RISE = 0.3, FAR = 0.68; // FAR: distanza fissa dagli occhi. Non dipende dalla distanza letta del cubo, così non può allontanarsi da solo.
const inp = new Float64Array(io, 0, 256), res = new Float64Array(io, 2048, 256), geo = new Float32Array(io, 4096), SLOT = 60000;
const col = (m, i) => [m[i * 4], m[i * 4 + 1], m[i * 4 + 2]], mat = (a, o) => Float32Array.from(a.subarray(o, o + 16));
let events = [], dirty = true; const emit = e => events.push(e), beep = (...f) => emit({ beep: f }), log = t => emit({ log: t });

// ---- risolutore ----
const jobs = new Map(); let nj = 0;
const solve = state => state === C.SOLVED ? Promise.resolve([]) : new Promise((ok, no) => { jobs.set(++nj, [ok, no]); emit({ solve: { id: nj, state } }); });
self.solved = json => { const d = JSON.parse(json), j = jobs.get(d.id); if (!j) return; jobs.delete(d.id); d.error ? j[1](new Error(d.error)) : j[0](d.moves.trim().split(/\s+/).filter(Boolean)); };
const guide = new self.Guide(solve, ev => { dirty = true; if (ev === 'ready' || ev === 'retry') log(`luce della stanza: rosso ${guide.light[0].toFixed(2)} blu ${guide.light[2].toFixed(2)}, colori ${[...C.FACES].map(f => f + (guide.means ? guide.means[f].map(Math.round).join(',') : '')).join(' ')}`); log(`${ev} ${guide?.mode} ${guide?.idx}/${guide?.plan.length} ${guide?.move || ''} ${guide?.note || ''}`); ({ face: () => beep(880), auto: () => beep(988), next: () => beep(660), ready: () => { wholeAt = clock; beep(660, 880); }, done: () => beep(660, 880, 1175), fix: () => beep(330, 262), retry: () => beep(262) })[ev]?.(); });

// ---- riconoscimento ----
const stats = { ms: 0, loop: 0, hz: 0, cam: 0, age: 0 }, tally = { t: 0, cam: 0, det: 0 };
let W = 1280, H = 960, F = 868, camHead = null, shotHead = null, shotAt = 0, frameAt = 0, liveAt = 0, faceAt = 0, light = 99, seenFaces = [], roi = null, roiT = 0, wholeAt = 0, search = 0, jobId = 0, lastId = 0;
const work = [null, null, null, null], SCAN = 300, FOLLOW = 260;
// lavoratore libero: che zona dell'ultimo fotogramma vuole leggere, e con quale domanda
self.ask = slot => {
  if (!['scan', 'guide', 'check', 'done'].includes(guide.mode) || !shotHead) return null; const now = clock;
  const blind = now - wholeAt, wide = blind > 600 && jobId % 2 === 0; // nessuna faccia intera da un po': una lettura su due cerca in tutta l'immagine, perché la striscia può essersi agganciata allo sfondo
  let r = !wide && roi && now - roiT < 350 ? roi : [{ x: W * 0.16, y: H * 0.14, w: W * 0.68, h: H * 0.82, max: 400, min: 6 }, { x: W * 0.28, y: H * 0.25, w: W * 0.44, h: H * 0.6, max: 340, min: 6 }, { x: 0, y: 0, w: W, h: H, max: 480, min: 5 }][++search % 3];
  const x = Math.max(0, r.x), y = Math.max(0, r.y); r = { ...r, x, y, w: Math.min(W, r.x + r.w) - x, h: Math.min(H, r.y + r.h) - y }; if (r.w < 40 || r.h < 40) { roi = null; return null; }
  const s = Math.min(1, r.max / Math.max(r.w, r.h)), w = Math.round(r.w * s), h = Math.round(r.h * s), Q = M.mul(shotHead, camHead);
  const j = work[slot] = { id: ++jobId, at: frameAt, shot: shotAt, roi: r, w, h, Q, ...(wide ? {} : question(Q)) };
  return JSON.stringify({ w, h, roi: r, id: j.id, W, H, f: F / W, q: j.q, lamp: guide.lamped });
};
self.dropped = slot => { work[slot] = null; };
self.result = (slot, json, ms) => {
  const j = work[slot], m = JSON.parse(json); work[slot] = null; if (!j || m.id !== j.id) return; const now = clock; tally.det++;
  stats.ms += (ms - stats.ms) * 0.1; stats.loop += (now - j.at - stats.loop) * 0.1; light = m.light;
  if (m.id < lastId) return; lastId = m.id; seenFaces = m.faces; if (m.faces.length) faceAt = now; if (m.faces.some(f => f.n >= 7)) wholeAt = now; looks(m.look); strip(m.fit, j, now); found(m.faces, j, now);
};

// ---- aspetto del cubo usato: il cubo virtuale gli somiglia ----
let kind = 'liscio', kindN = 0; // parte dal cubo senza bordi; cambia solo con prove costanti
function looks(l) { if (!l || guide.mode !== 'scan') return; const k = l[1] > 0.7 ? 'bianco' : l[0] < 0.5 ? 'nero' : l[0] > 0.68 ? 'liscio' : null; if (!k) return; if (k === kind) { kindN = Math.max(0, kindN - 1); return; } if (looks.k !== k) { looks.k = k; kindN = 0; } if (++kindN >= 15) { kind = k; kindN = 0; log('cubo usato: ' + { liscio: 'senza bordi', nero: 'bordi neri', bianco: 'bordi bianchi' }[k]); } }

// ---- pose ----
const hist = []; let head = null;
function headSpeed() { const a = hist[Math.max(0, hist.length - 8)], b = hist.at(-1); if (!a || b.t <= a.t) return 0; return Math.acos(Math.max(-1, Math.min(1, a.m[8] * b.m[8] + a.m[9] * b.m[9] + a.m[10] * b.m[10]))) / (b.t - a.t) * 1000; }
let leap = 0, cube = null, anchor = null, anchorT = 0, camWorld = null;
function found(faces, j, now) {
  const cx = W / 2, cy = H / 2, Q = camWorld = j.Q, tcap = j.shot;
  if (faces.length) {
    const p = faces.flatMap(f => f.quad), x0 = Math.min(...p.map(q => q[0])), x1 = Math.max(...p.map(q => q[0])), y0 = Math.min(...p.map(q => q[1])), y1 = Math.max(...p.map(q => q[1])), s = Math.max(x1 - x0, y1 - y0) * 1.7;
    roi = { x: (x0 + x1 - s) / 2, y: (y0 + y1 - s) / 2, w: s, h: s, max: guide.mode === 'scan' ? SCAN : FOLLOW, min: 5 }; roiT = now;
  }
  framing(faces, now); watch(faces, j, now);
  const before = guide.canSee; let got = guide.see(faces, now); if (before !== guide.canSee) dirty = true;
  if (guide.mode === 'scan') {
    if (faces.length) { const P = C.pose(faces[0].quad, F, cx, cy)?.sort((a, b) => a.e - b.e)[0]; if (P) { const a = M.pt(Q, mul(P.t, CUBIE)), far = Math.hypot(...add(a, col(Q, 3), -1)); if (far > 0.12 && far < 0.85) { anchor = a; anchorT = now; } } }
    cube = null; return;
  }
  const lead = live && live.t === now && live; if (!got?.length && !lead) return;
  got = got || []; got.sort((a, b) => Math.hypot(b.quad[0][0] - b.quad[2][0], b.quad[0][1] - b.quad[2][1]) - Math.hypot(a.quad[0][0] - a.quad[2][0], a.quad[0][1] - a.quad[2][1]));
  const world = P => { const R = [0, 1, 2].map(j => norm(add(M.pt(Q, [P.m[0][j], P.m[1][j], P.m[2][j]]), M.pt(Q, [0, 0, 0]), -1))); return { x: R[0], y: R[1], z: R[2], p: M.pt(Q, mul(P.t, CUBIE)), rms: P.rms }; };
  let cs = []; if (got.length && !lead?.layer) { const q = got[0].quad, cell = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 3; cs = C.solveCube(got, F, cx, cy).filter(P => P.rms < Math.max(1.2, cell * 0.1)).map(world); }
  if (lead) { const l = world(lead.P); cs = cs.filter(c => dot(c.x, l.x) + dot(c.y, l.y) + dot(c.z, l.z) > 2.75); if (!cs.length) cs = [l]; }
  if (!cs.length) return;
  const near = c => cube ? dot(c.x, cube.x) + dot(c.y, cube.y) + dot(c.z, cube.z) : 0;
  let b = cs[0]; if (cs[1] && cs[1].rms < cs[0].rms * 1.7 + 0.15 && near(cs[1]) > near(cs[0])) b = cs[1];
  const far = Math.hypot(...add(b.p, col(Q, 3), -1)); if (far < 0.12 || far > 0.85) return; // più lontano delle braccia: lettura sbagliata
  if (cube && now - cube.seen < 500 && Math.hypot(...add(b.p, cube.p, -1)) > 0.07) { if (!leap || now - leap > 1000) leap = now; if (now - leap < 250) { cube.seen = now; return; } } leap = 0; // uno scatto improvviso vale solo se dura
  anchor = b.p; anchorT = now;
  if (!cube || now - cube.seen > 500) { cube = { ...b, seen: now, at: tcap, v: [0, 0, 0] }; return; }
  if (headSpeed() > 1.2) { cube.seen = now; return; }
  const dt = Math.max(0.015, (tcap - cube.at) / 1000), v = add(mul(cube.v, 0.65), add(b.p, cube.raw || cube.p, -1), 0.35 / dt);
  const jump = Math.hypot(...add(b.p, cube.p, -1)), turn = 3 - near(b), k = Math.max(0.3, Math.min(1, jump / 0.012, 1), Math.min(1, turn / 0.05));
  const x = norm(add(mul(cube.x, 1 - k), b.x, k)), y0 = add(mul(cube.y, 1 - k), b.y, k), y = norm(add(y0, x, -dot(x, y0)));
  cube = { x, y, z: cross(x, y), p: add(mul(cube.p, 1 - k), b.p, k), raw: b.p, seen: now, at: tcap, v };
}
// diario dei blocchi: se la mossa non arriva entro 4 secondi, ogni 2 secondi annota che cosa vede l'app
let stall = { idx: -1, t: 0, n: 0, seen: 0, next: 0 };
function watch(faces, j, now) {
  if (guide.mode === 'scan') { const k = `facce ${guide.shots.length}`; if (stall.idx !== k) stall = { idx: k, t: now, n: 0, seen: 0, next: now + 5000 }; stall.n++; if (faces.length) stall.seen++; if (now < stall.next) return;
    log(`lettura: ${k}, in corso ${guide.cand.length}, da ${Math.round((now - stall.t) / 1000)}s: con facce ${stall.seen}/${stall.n}, ora ${faces.map(f => `${f.n}${f.known ? 'n' : ''}`).join('+') || 0}, ${frameNow.text}, ${stats.cam}/${stats.hz}/${Math.round(stats.ms)}ms`); stall.n = stall.seen = 0; stall.next = now + 5000; return; }
  if (guide.mode !== 'guide') { stall.idx = -1; return; } const k = `${guide.idx}/${guide.plan.length}`; if (stall.idx !== k) stall = { idx: k, t: now, n: 0, seen: 0, next: now + 4000 }; stall.n++; if (faces.length) stall.seen++; if (now < stall.next) return;
  const r = v => v === undefined || v === null ? '-' : Math.round(v * 100) / 100, o = guide.observe(faces), m = guide.move, a = o && m ? guide.score(guide.state, o).cost : null, b = o && m ? guide.score(C.apply(guide.state, m), o).cost : null;
  log(`fermo ${k} ${m} da ${Math.round((now - stall.t) / 1000)}s: con facce ${stall.seen}/${stall.n}, ora ${faces.map(f => f.n).join('+') || 0}, ${frameNow.text}, prima ${r(a)} dopo ${r(b)}, striscia fermo ${r(track.s)} giro ${r(track.t)} a ${r(track.th)} altro ${r(track.o)}, visibile ${guide.canSee} dubbio ${guide.doubt}, zona ${Math.round(j.roi.w)}, ${stats.cam}/${stats.hz}/${Math.round(stats.ms)}ms`); stall.n = stall.seen = 0; stall.next = now + 2000;
}
let track = {};
const tracker = new self.Striscia.Tracker(); let live = null, camAt = null;
const steer = (T, P) => { const o = M.pt(T, [0, 0, 0]), c = [0, 1, 2].map(j => add(M.pt(T, [P.m[0][j], P.m[1][j], P.m[2][j]]), o, -1)); return { m: [0, 1, 2].map(i => c.map(v => v[i])), t: mul(M.pt(T, mul(P.t, CUBIE)), 1 / CUBIE) }; };
function question(Q) {
  if (!['guide', 'check', 'done'].includes(guide.mode) || !guide.means) { tracker.reset(); live = null; return {}; }
  const T = camAt && M.mul(M.inv(Q), camAt), q = tracker.ask(guide.state, guide.move, T ? P => steer(T, P) : undefined); q.means = guide.means; if (stats.ms > 45 && jobId % 2) delete q.probe; return { q };
}
function strip(r, j, now) {
  if (!r?.still || !j.q || j.q.state !== guide.state || j.q.move !== guide.move) return;
  track = { s: r.still?.c, t: r.turn?.c, th: r.turn ? r.turn.th * 57.3 : null, o: r.other?.c };
  if (now - wholeAt > 2500) { if (live || tracker.P) { log('striscia lasciata: nessuna faccia da 2,5 s'); tracker.reset(); live = null; roi = null; } return; } // senza una faccia intera a conferma non può decidere nulla
  const o = tracker.feed(r, guide.move, now, j.q); camAt = j.Q; live = o.ok && o.P ? { P: o.P, layer: o.layer, t: now } : live && now - live.t < 300 ? live : null; guide.track(o, now);
  if (live?.t === now) { const { t } = live.P, s = Math.min(W, F * 7.4 / t[2]); roi = { x: F * t[0] / t[2] + W / 2 - s / 2, y: F * t[1] / t[2] + H / 2 - s / 2, w: s, h: s, max: FOLLOW, min: 5 }; roiT = now; } // continua a guardare lì anche se le mani coprono le facce
}
guide.closest = (d, alts) => {
  if (!cube || clock - cube.seen > 1500 || !camWorld) return alts[0];
  let best = alts[0], b = -9; for (const a of alts) { const P = C.solveCube([{ ...d, f: a.f, k: a.k }], F, W / 2, H / 2)[0]; if (!P) continue; const o = M.pt(camWorld, [0, 0, 0]), v = ['x', 'y', 'z'].reduce((n, e, j) => n + dot(norm(add(M.pt(camWorld, [P.m[0][j], P.m[1][j], P.m[2][j]]), o, -1)), cube[e]), 0); if (v > b) { b = v; best = a; } }
  return best;
};

// ---- segnale di inquadratura ----
let frameNow = { ok: false, text: 'Cubo non inquadrato' }, frameNext = '', frameN = 0, frameT = 0;
function framing(faces, now) {
  const say = (ok, text) => { if (frameNow.text !== text) { frameNow = { ok, text }; dirty = true; } };
  if (!faces.length) { if (now - frameT > (guide.mode === 'guide' ? 1200 : 600)) say(false, 'Cubo non inquadrato'); return; }
  const p = faces.flatMap(f => f.quad), xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const edge = Math.max(...faces.map(f => Math.max(Math.hypot(f.quad[1][0] - f.quad[0][0], f.quad[1][1] - f.quad[0][1]), Math.hypot(f.quad[2][0] - f.quad[1][0], f.quad[2][1] - f.quad[1][1])))) / W, m = 0.06;
  const text = edge < 0.05 ? 'Avvicina il cubo' : edge > 0.3 ? 'Allontana il cubo' : x0 < W * m ? 'Sposta il cubo a destra' : x1 > W * (1 - m) ? 'Sposta il cubo a sinistra' : y0 < H * m ? 'Abbassa il cubo' : y1 > H * (1 - m) ? 'Alza il cubo' : 'Cubo inquadrato';
  frameT = now; frameN = text === frameNext ? frameN + 1 : 1; frameNext = text; if (frameN >= 4) say(text === 'Cubo inquadrato', text);
}

// ---- cubo virtuale: fermo. Lo strato gira una volta sola, quando la mossa è stata fatta davvero. ----
const TURN = 300; let shown3 = '', spins = [], spin = null;
function shownCube(now) {
  if (!['guide', 'check', 'done'].includes(guide.mode) || !guide.state) { shown3 = ''; spins = []; spin = null; return null; }
  if (!shown3) shown3 = guide.state;
  let end = shown3; if (spin) end = C.apply(end, spin.m); for (const m of spins) end = C.apply(end, m);
  if (end !== guide.state) {
    const one = s => C.MOVES.find(m => C.apply(s, m) === guide.state); let m = one(end), p = m ? [m] : null;
    if (!p) for (const a of C.MOVES) if ((m = one(C.apply(end, a)))) { p = [a, m]; break; }
    if (p) spins.push(...p); else { shown3 = guide.state; spins = []; spin = null; }
  }
  if (spin && now - spin.t >= TURN) { shown3 = C.apply(shown3, spin.m); spin = null; }
  if (!spin && spins.length) spin = { m: spins.shift(), t: now };
  if (!spin) return { state: shown3, layer: null };
  const x = Math.min(1, (now - spin.t) / TURN), q = C.turns(spin.m); return { state: shown3, layer: { f: spin.m[0], ang: (q === 3 ? 1 : -q) * Math.PI / 2 * x * x * (3 - 2 * x) } };
}
const VIEWS = [];
for (const f of C.FACES) for (const u of C.FACES) { const y = C.FR[f].n, z = C.FR[u].n; if (!dot(y, z)) for (const side of [-0.7, 0.7]) { const t = [cross(y, z), y, z]; VIEWS.push([0, 1, 2].map(i => rotAbout(rotAbout([t[0][i], t[1][i], t[2][i]], [0, 1, 0], side), [1, 0, 0], 0.55))); } }
let pose = VIEWS.find(t => t[0][0] > 0.7 && t[1][1] > 0.7), iso = null, poseNext = null, poseT = 0, posed = false, isoT = 0;
function isometric(now, busy) {
  if (!busy && cube && now - cube.seen < 100 && headSpeed() < 0.6) {
    const z = norm(add(col(head, 3), cube.p, -1)), x = norm(cross([0, 1, 0], z)), V = [x, cross(z, x), z], A = [cube.x, cube.y, cube.z].map(a => V.map(v => dot(a, v)));
    const fit = t => dot(t[0], A[0]) + dot(t[1], A[1]) + dot(t[2], A[2]), best = VIEWS.reduce((a, b) => fit(b) > fit(a) ? b : a);
    if (fit(best) < fit(pose) + 0.9) poseNext = null; else if (best !== poseNext) { poseNext = best; poseT = now; } else if (now - poseT > (posed ? 1000 : 200)) { posed = true; pose = best; poseNext = null; }
  } else if (cube && now - cube.seen > 600) poseNext = null;
  const want = pose, k = 1 - Math.exp(-Math.min(100, now - isoT) / 90); isoT = now; iso = iso ? iso.map((a, i) => add(mul(a, 1 - k), want[i], k)) : want;
  const x = norm(iso[0]), y = norm(add(iso[1], x, -dot(iso[1], x))); if (!(Math.abs(x[0]) <= 1 && Math.abs(y[0]) <= 1) || dot(x, want[0]) < -0.9) iso = want; else iso = [x, y, cross(x, y)];
  return iso;
}
function onCube(now) {
  const s = Math.hypot(...cube.v), k = Math.max(0, Math.min(1, (s - 0.03) / 0.07)), t = Math.min(0.13, (now - cube.at) / 1000) * k;
  return M.from(cube.x, cube.y, cube.z, add(cube.p, cube.v, Math.min(t, 0.05 / Math.max(s, 1e-6))), CUBIE * 1.03);
}

// ---- pannello ----
let over = false, panel = null, moving = true, hover = null, buttons = [], snapAt = -1e9, leaveAt = -1e9, againAt = -1e9, startAt = 0;
function words() {
  if (clock - snapAt < 2500) return ['Foto presa', 'La trovi nei File del visore, cartella Pictures/Clobik.'];
  if (inp[250]) return ['Serve il permesso', 'Tocca Consenti, poi accetta le telecamere del visore.'];
  const n = guide.shots.length;
  if (clock - Math.max(liveAt, startAt) > 3000) return ['Telecamera ferma', 'La sto riaprendo…'];
  if (guide.mode === 'scan') {
    if (light < 12) return ['Immagine troppo buia', 'Accendi una luce: nel riquadro devi vedere bene il cubo.'];
    if (!guide.note && !guide.covered && clock - Math.max(faceAt, startAt) > 3500) return [n ? `${n} facce lette su 6` : 'Non vedo ancora il cubo', 'Gira una faccia verso di te e tieni le dita sui bordi.'];
    return [n ? `${n} facce lette su 6` : 'Guarda il cubo', guide.covered ? 'Sposta le dita: una casella è coperta.' : guide.note || (n ? 'Giralo e mostrami le altre, in qualsiasi ordine.' : 'Tienilo davanti a te, a circa 35 cm.')];
  }
  if (guide.mode === 'solving') return ['Calcolo la soluzione…', ''];
  if (guide.mode === 'check') return ['Mosse finite', guide.note || 'Fammi vedere due facce vicine, intere: controllo che sia in ordine.'];
  if (guide.mode === 'done') return ['Cubo risolto!', guide.plan.length ? `Fatto in ${guide.plan.length} mosse.` : 'Era già in ordine: mescolalo e tocca Nuovo cubo.'];
  if (guide.doubt && guide.help) return ['Non ritrovo il filo', 'Mostrami altre due o tre facce con calma. Se non basta, tocca Rileggi.'];
  if (guide.doubt) return ['Un attimo, mi riallineo', 'Non girare gli strati: fammi vedere bene il cubo da un altro lato.'];
  const m = guide.move, t = C.turns(m), what = `Faccia ${NAME[m[0]]}: ${t === 2 ? 'mezzo giro' : t === 3 ? 'antiorario' : 'orario'}`;
  if (frameNow.ok && guide.canSee === false) return [`Mostrami la faccia ${NAME[m[0]]}`, `Da qui non vedrei la mossa. Poi: ${what.toLowerCase()}.`];
  return [what, guide.note || `Mossa ${guide.idx + 1} di ${guide.plan.length}`];
}
let lastKey = '';
function paint() {
  const leaving = clock - leaveAt < 3000, [a, b] = words(), blocked = !!inp[250], inGuide = guide.mode === 'guide', scan = guide.mode === 'scan', done = guide.mode === 'done', check = guide.mode === 'check', key = [a, b, hover, guide.mode, guide.shots.length, guide.idx, frameNow.text, over, blocked, leaving, clock - againAt < 3000].join('|'); if (key === lastKey && !dirty) return; lastKey = key; dirty = false;
  const items = blocked ? [['permesso', 'Consenti']] : done ? [['nuovo', 'Nuovo cubo']] : inGuide ? [['sopra', over ? 'Accanto' : 'Sovrapponi'], ['nuovo', clock - againAt < 3000 ? 'Sicuro?' : 'Rileggi'], ['back', 'Indietro'], ['next', 'Fatto']] : check ? [['nuovo', 'Rileggi'], ['back', 'Indietro']] : scan ? [['nuovo', 'Ricomincia']] : [], bw = done || scan || blocked ? 260 : 222, bx = PX - 40 - items.length * bw - (items.length - 1) * 14;
  buttons = items.map(([id, label], i) => ({ id, label, x: bx + i * (bw + 14), y: 256, w: bw, h: 96, main: id === 'next' || id === 'permesso' || done })); buttons.push({ id: 'foto', label: 'Foto', x: PX - 320, y: 30, w: 132, h: 66, main: false }, { id: 'esci', label: leaving ? 'Sicuro?' : 'Esci', x: PX - 172, y: 30, w: 132, h: 66, main: leaving });
  emit({ panel: { a, b, signal: scan || inGuide || check ? frameNow : null, stats: `${stats.cam} img/s · ${Math.round(stats.loop)} ms`, hover, buttons, cells: scan ? Array.from({ length: 6 }, (_, i) => Array.from({ length: 9 }, (_, j) => { const s = guide.shots[i]; return s ? s.rgb[j] ? s.rgb[j].map(Math.round) : [0, 0, 0] : [0, 41, 107]; })) : null } });
}
function press(id, how) {
  log(`pulsante ${id} (${how})`);
  if (id === 'next') guide.next(false); else if (id === 'back') guide.back(); else if (id === 'foto') { emit({ photo: { quads: clock - faceAt < 400 ? seenFaces.map(f => f.quad) : [], text: [`${guide.mode} · mossa ${guide.idx + 1}/${guide.plan.length}: ${guide.move || '-'}`, `${frameNow.text} · luce ${Math.round(light)} · ${stats.cam} img/s · ${stats.hz} letture/s · ${Math.round(stats.loop)} ms`, guide.state || ''] } }); snapAt = clock; beep(1175, 1568); }
  else if (id === 'esci') { if (clock - leaveAt < 3000) emit({ exit: 1 }); else { leaveAt = clock; beep(550); } } else if (id === 'permesso') emit({ permission: 1 }); else if (id === 'sopra') { over = !over; beep(550); } else if (id === 'nuovo') { if (guide.mode === 'guide' && clock - againAt >= 3000) { againAt = clock; beep(550); } else { againAt = -1e9; guide.reset(); beep(440); } } // a partita in corso chiede conferma
  dirty = true;
}
function placePanel(now) {
  const hp = col(head, 3), fwd = norm([-head[8], 0, -head[10]]), near = anchor && now - anchorT < 2500, down = near ? add(anchor, hp, -1) : add(fwd, [0, 1, 0], -0.45), side = norm(cross(fwd, [0, 1, 0]));
  const low = Math.max(-0.75, Math.min(-0.1, Math.atan2(down[1], Math.hypot(down[0], down[2])) + RISE)), flat = norm([down[0], 0, down[2]]);
  let goal = add(hp, add(mul(flat, Math.cos(low)), [0, 1, 0], Math.sin(low)), FAR);
  if (guide.mode === 'guide') goal = add(goal, [0, 1, 0], PH / 2 + BIG * 2.6 + 0.012); else goal = add(goal, side, 0.08);
  if (!panel) panel = { p: goal, t: now }; const d = Math.hypot(...add(goal, panel.p, -1)), k = 1 - Math.exp(-Math.min(100, now - panel.t) / 90); panel.t = now;
  if (d > 0.08) moving = true; else if (d < 0.008) moving = false; if (reaching) moving = false; if (moving) panel.p = add(mul(panel.p, 1 - k), goal, k);
  const z = norm(add(hp, panel.p, -1)), x = norm(cross([0, 1, 0], z)); panel.m = M.from(x, cross(z, x), z, panel.p);
}
const hit = (x, y) => { const px = (x / PW + 0.5) * PX, py = (0.5 - y / PH) * PY; return buttons.find(b => px > b.x - 7 && px < b.x + b.w + 7 && py > b.y - 16 && py < b.y + b.h + 24)?.id ?? null; };

// ---- mani e controller ----
// Tre modi: toccare il pulsante con l'indice; puntarlo (raggio della mano, o il dito che lo copre alla vista) e pizzicare; controller e grilletto.
const PRESS = 0.015, READY = 0.03; // il tocco scatta 15 mm prima del pannello e si riarma oltre 3 cm
const held = [false, false], own = [false, false], aimed = [null, null], poke = [0, 1].map(() => ({ armed: false, t: -1e9 })); let cursors = [], reaching = false;
const through = (inv, o, p) => { const a = M.pt(inv, o), b = M.pt(inv, p), dz = b[2] - a[2]; if (dz > -1e-3 || a[2] <= 0) return null; const t = -a[2] / dz; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
const inside = (q, m) => Math.abs(q[0]) < PW / 2 + m && Math.abs(q[1]) < PH / 2 + m;
// Mani sul cubo: finché una mano lo tiene, per lei il pannello non esiste. Si sblocca solo quando si stacca, dopo un attimo.
const grip = [-1e9, -1e9]; let hold = null; // ultimo istante in cui ogni mano era sul cubo; ultimo posto in cui il cubo era in mano
function grips(now) {
  const tips = [0, 1].map(i => { const o = 100 + i * 12; return inp[o] && inp[o + 1] ? [inp[o + 2], inp[o + 3], inp[o + 4]] : null; }), far = (a, b) => Math.hypot(...add(a, b, -1)), seen = cube && now - cube.seen < 1000 ? cube.p : null;
  const pair = tips[0] && tips[1] && far(tips[0], tips[1]) < 0.15; if (seen) hold = { p: seen, t: now }; else if (pair) hold = { p: mul(add(tips[0], tips[1]), 0.5), t: now };
  const at = hold && now - hold.t < 20000 ? hold.p : null, keeper = at && !seen && tips[0] && tips[1] ? (far(tips[0], at) < far(tips[1], at) ? 0 : 1) : -1; // cubo nascosto: lo tiene la mano rimasta più vicina
  tips.forEach((p, i) => { if (p && (pair || (at && far(p, at) < (keeper === i ? 0.25 : 0.12)))) grip[i] = now; });
}
function hands(now) {
  grips(now);
  const inv = M.inv(panel.m); let ray = null, tip = null; cursors = []; reaching = false;
  for (let i = 0; i < 2; i++) {
    const o = 100 + i * 12, v = k => [inp[o + k], inp[o + k + 1], inp[o + k + 2]], gap = inp[126 + i], k = poke[i]; let id = null, at = null, close = false;
    if (gap > 0) own[i] = gap < (own[i] ? 0.03 : 0.016); else own[i] = false; const down = !!inp[124 + i] || own[i];
    if (now - grip[i] < 300) { k.armed = false; aimed[i] = null; held[i] = down; continue; }
    if (inp[o] && inp[o + 1]) { // indice
      const q = M.pt(inv, v(2)), near = inside(q, 0.03); close = near && q[2] < 0.09 && q[2] > -0.12; if (inside(q, 0.1) && q[2] < 0.2 && q[2] > -0.12) reaching = true;
      if (!near || q[2] > READY) k.armed = q[2] > 0; // deve arrivare da davanti
      if (close) { const b = hit(q[0], q[1]); at = q; tip = b || tip; if (b && k.armed && q[2] < PRESS) { k.armed = false; if (now - k.t > 350) { k.t = now; press(b, 'dito'); } } }
    } else k.armed = false;
    if (!close) { // da lontano
      const look = inp[o + 1] ? through(inv, col(head, 3), v(2)) : null, line = inp[o + 5] ? through(inv, v(6), add(v(6), v(9))) : null;
      for (const q of [line, look]) if (q && !id) { const b = hit(q[0], q[1]); if (b) { id = b; at = q; } } if (!at && line && inside(line, 0)) at = line;
      if (id) { ray = id; aimed[i] = { id, t: now }; }
      if (down && !held[i] && now - k.t > 500) { const a = id || (aimed[i] && now - aimed[i].t < 300 ? aimed[i].id : null); if (a) { k.t = now; press(a, gap > 0 ? 'pizzico' : 'grilletto'); } }
    }
    held[i] = down; if (at) cursors.push({ x: at[0], y: at[1], r: down ? 0.0035 : 0.0055, on: !!(id || tip) });
  }
  hover = tip || ray;
}

// ---- un fotogramma del visore ----
const broken = new Set(), safe = (what, f) => { try { f(); } catch (e) { if (!broken.has(what)) { broken.add(what); log(`Errore (${what}): ${e.stack || e}`); } } };
const write = (slot, mesh) => { const n = Math.min(mesh.a.length, SLOT); geo.set(n < mesh.a.length ? mesh.a.slice(0, n) : mesh.a, slot * SLOT); return n / 6; };
let cubeKey = '';
self.frame = () => {
  const now = clock = inp[0]; startAt ||= now; head = mat(inp, 2); hist.push({ t: now, m: head }); if (hist.length > 60) hist.shift();
  if (inp[20]) { W = inp[18]; H = inp[19]; F = inp[38]; camHead = mat(inp, 41); shotHead = mat(inp, 22); shotAt = inp[21]; frameAt = liveAt = now; tally.cam++; stats.age += (now - shotAt - stats.age) * 0.1; }
  const s = (now - tally.t) / 1000; if (s >= 0.7) { stats.cam = Math.round(tally.cam / s); stats.hz = Math.round(tally.det / s); tally.t = now; tally.cam = tally.det = 0; dirty = true; }
  placePanel(now); safe('mani', () => hands(now)); safe('pannello', paint);
  res[0] = -1; res[1] = res[2] = res[3] = res[4] = 0; // 0 cubo (-1: uguale a prima), 1 frecce, 2 contorni, 3 cubo sovrapposto, 4 cubo da disegnare
  safe('cubo', () => {
    const sh = shownCube(now); if (!sh) return; const m = guide.move, R = isometric(now, !!sh.layer), face = M.mul(M.from(col(panel.m, 0), col(panel.m, 1), col(panel.m, 2), [0, 0, 0]), M.from(...R, [0, 0, 0]));
    const big = M.from(col(face, 0), col(face, 1), col(face, 2), M.pt(panel.m, [0, -PH / 2 - BIG * 2.6 - 0.012, 0]), BIG), key = sh.state + (sh.layer ? sh.layer.f + sh.layer.ang : ''); res.set(big, 30); res[4] = 1;
    if (key !== cubeKey) { const c = new Mesh(); S.cube(c, sh.state, sh.layer, kind); res[0] = write(0, c); cubeKey = key; }
    if (m && !guide.doubt && !sh.layer) { const a = new Mesh(); S.arrows(a, m, now, M.pt(M.inv(big), col(head, 3))); res[1] = write(1, a); }
    if (m && over && cube && now - cube.seen < 400) { const o = new Mesh(), y = live && live.layer && now - live.t < 250 ? live.layer : null; S.cube(o, guide.state, y ? { f: y.f, ang: y.th } : null, kind); res.set(onCube(now), 50); res[3] = write(3, o); }
  });
  // riquadro con quello che vede la telecamera, e il contorno delle facce trovate
  const pw = PV * W / H, marks = new Mesh(), Z = [0, 0, 1], at = ([x, y]) => [(x / W - 0.5) * pw, (0.5 - y / H) * PV, 0.002], bx = pw / 2 + 0.002, by = PV / 2 + 0.002, corner = [[-bx, -by, 0], [bx, -by, 0], [bx, by, 0], [-bx, by, 0]];
  for (let i = 0; i < 4; i++) marks.line(corner[i], corner[(i + 1) % 4], Z, 0.002, frameNow.ok ? [0.18, 0.88, 0.5] : [1, 0.84, 0]);
  if (now - faceAt < 250) for (const f of seenFaces) for (let i = 0; i < 4; i++) marks.line(at(f.quad[i]), at(f.quad[(i + 1) % 4]), Z, 0.0008, S.PINK);
  // dove punta il dito o la mano
  const off = (PW + pw) / 2 + 0.012; for (const c of cursors) { const p = r => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => [c.x + off + (a + b) * 0.7, c.y + (b - a) * 0.7, 0.004]), lift = q => q.map(z => [z[0], z[1], 0.005]); marks.quad(p(c.r + 0.0015), [0.03, 0.03, 0.04]).quad(lift(p(c.r)), c.on ? S.PINK : S.WHITE); }
  res[2] = write(2, marks); res.set(panel.m, 10); res.set(M.from(col(panel.m, 0), col(panel.m, 1), col(panel.m, 2), M.pt(panel.m, [-(PW + pw) / 2 - 0.012, 0, 0])), 70); res[5] = pw; res[6] = PV; res[7] = PW; res[8] = PH;
  if (!events.length) return null; const e = JSON.stringify(events); events = []; return e;
};
// tornando dopo una pausa: si riparte da dove si era, con la posizione nuova
self.resumed = () => { panel = null; cube = null; hist.length = 0; iso = null; posed = false; roi = null; startAt = 0; dirty = true; cubeKey = ''; for (let i = 0; i < 4; i++) work[i] = null; };
self.prova = (state, plan) => { guide.means = Object.fromEntries([...C.FACES].map(f => [f, [...C.REFLAB[f]]])); guide.state = state; guide.plan = plan; guide.idx = 0; guide.mode = 'guide'; guide.settle(); wholeAt = clock; }; // solo per i test: salta la lettura delle facce
self.premi = press; // solo per i test
self.fatta = m => guide.track({ done: m }, clock); // solo per i test: mossa riconosciuta
self.mostra = p => { cube = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], p, seen: clock, at: clock, v: [0, 0, 0] }; }; // solo per i test: cubo visto in quel punto
self.stato = () => JSON.stringify({ kind, mode: guide.mode, idx: guide.idx, len: guide.plan.length, state: guide.state, move: guide.move, shots: guide.shots.length, cube, panel: panel && panel.p, stats, shown: shown3 });
};
