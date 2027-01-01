// Inseguimento della singola striscia: confronta l'immagine con un cubo in cui uno strato è girato di un angolo qualsiasi.
// Così il giro di una striscia non viene mai scambiato per il giro di tutto il cubo. Nessuna dipendenza dal DOM.
(function (root) {
'use strict';
const C = root.Cubo, { FACES, FR, CELLS, dot, cross, norm, add, mul, rotAbout } = C, RAD = Math.PI / 180;
const LAY = Object.fromEntries([...FACES].map(f => [f, CELLS.map(c => C.inLayer(c, f))]));
const SPOT = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]], LOOSE = 0.3, TIGHT = 0.42; // punti letti in ogni casella: larghi per cercare, vicini ai bordi per decidere (altrimenti un cubo più lontano o storto sembra uguale)
const target = m => ({ 1: -90, 2: -180, 3: 90 })[C.turns(m)] * RAD; // angolo finale della mossa, stesso verso di rotAbout
const FARR = { U: 20, L: 22, R: 27, D: 32, F: 38, B: 38 };

// Immagine pronta: costo di ogni pixel per ognuno dei sei colori, calcolato solo dove serve
class Picture {
  constructor(px, w, h, roi, F, cx, cy, means) { Object.assign(this, { px, w, h, F, cx, cy }); this.kx = w / roi.w; this.ky = h / roi.h; this.x0 = roi.x; this.y0 = roi.y; this.T = new Float32Array(w * h * 6); this.has = new Uint8Array(w * h); this.means = [...FACES].map(f => means[f]); this.far = [...FACES].map(f => FARR[f]); }
  cost(i) {
    this.has[i] = 1; const p = i * 4, l = C.lab([this.px[p], this.px[p + 1], this.px[p + 2]]), o = i * 6, T = this.T; let m = 1e9, b = 0;
    for (let j = 0; j < 6; j++) { const d = C.dist(l, this.means[j]); T[o + j] = d; if (d < m) { m = d; b = j; } }
    const odd = m > this.far[b] || Math.max(this.px[p], this.px[p + 1], this.px[p + 2]) < 14; for (let j = 0; j < 6; j++) T[o + j] = odd ? 0.5 : Math.min(1, (T[o + j] - m) / 16);
  }
  // costo medio (0 = identico) di uno stato con lo strato f girato di th, visto dalla posa P. S: colore 0..5 di ogni casella
  // solo: conta solo le caselle che cambiano colore con la mossa. Restituisce anche quanto pesano
  fit(P, S, f, th, near = LOOSE, solo = null) {
    const { m, t } = P, [a, b, c] = m, { F, w, h, kx, ky, T, has } = this, ox = this.cx - this.x0 + 0.5, oy = this.cy - this.y0 + 0.5, lay = f && th ? LAY[f] : null; let sum = 0, tot = 0;
    for (let g = 0; g < 6; g++) for (let turned = 0; turned < (lay ? 2 : 1); turned++) {
      const G = FR[FACES[g]], own = lay && dot(G.n, FR[f].n); if (lay && (turned ? own < -0.5 : own > 0.5)) continue;
      const R = turned ? [G.u, G.v, G.n].map(v => rotAbout(v, FR[f].n, th)) : [G.u, G.v, G.n];
      const [u, v, n] = R; const ux = dot(a, u), uy = dot(b, u), uz = dot(c, u), vx = dot(a, v), vy = dot(b, v), vz = dot(c, v), nx = dot(a, n), ny = dot(b, n), nz = dot(c, n);
      const X0 = t[0] + 1.5 * nx, Y0 = t[1] + 1.5 * ny, Z0 = t[2] + 1.5 * nz; if (X0 * nx + Y0 * ny + Z0 * nz > 0) continue; // faccia non rivolta verso la telecamera
      for (let i = g * 9; i < g * 9 + 9; i++) {
        if (lay && lay[i] !== !!turned || solo && !solo[i]) continue;
        const q = i % 3 - 1, r = ((i / 3 | 0) % 3) - 1, X = X0 + ux * q + vx * r, Y = Y0 + uy * q + vy * r, Z = Z0 + uz * q + vz * r, tilt = -(X * nx + Y * ny + Z * nz) / Math.sqrt(X * X + Y * Y + Z * Z); if (tilt < 0.16) continue;
        const W = Math.min(1, tilt * 1.6) / 5, col = S[i];
        for (let k = 0; k < 5; k++) {
          const e = SPOT[k][0] * near, d = SPOT[k][1] * near, z = F / (Z + uz * e + vz * d), x = ((z * (X + ux * e + vx * d) + ox) * kx) | 0, y = ((z * (Y + uy * e + vy * d) + oy) * ky) | 0;
          tot += W; if (x < 1 || y < 1 || x > w - 2 || y > h - 2) { sum += W * 0.5; continue; }
          const j = y * w + x; if (!has[j]) this.cost(j); sum += W * T[j * 6 + col];
        }
      }
    }
    if (solo) return [sum, tot]; if (!tot) return 1;
    // la distanza vera cambia piano: un cubo che si rimpicciolisce o si allontana di colpo è una lettura sbagliata
    const z = this.z0 ? Math.abs(Math.log(t[2] / this.z0)) : 0; return sum / tot + (t[2] < 8 || t[2] > 45 ? 1 : 0) + 0.8 * Math.max(0, z - 0.03);
  }
}
const bump = (P, k, s) => { // piccoli spostamenti nella telecamera: 0-2 rotazioni, 3-4 di lato, 5 distanza
  if (k > 4) return { m: P.m, t: mul(P.t, 1 + s) }; if (k > 2) { const t = [...P.t]; t[k - 3] += s; return { m: P.m, t }; }
  const n = [0, 0, 0]; n[k] = 1; const c = [0, 1, 2].map(j => rotAbout([P.m[0][j], P.m[1][j], P.m[2][j]], n, s)); return { m: [0, 1, 2].map(i => c.map(q => q[i])), t: P.t };
};
// affina posa e angolo dello strato con passi sempre più piccoli
function refine(I, S, x, f, levels = 3, fine = 0) {
  let best = { P: x.P, th: x.th || 0, f, c: I.fit(x.P, S, f, x.th || 0) };
  const dirs = f ? 7 : 6;
  for (let l = fine; l < levels; l++) {
    const r = 6 * RAD / 2 ** l, d = 0.28 / 2 ** l, z = 0.04 / 2 ** l, a = 11 * RAD / 2 ** l;
    const near = l ? TIGHT : LOOSE; if (l === 1 || l === fine) best.c = I.fit(best.P, S, f, best.th, near);
    for (let it = 0; it < 3; it++) {
      const c0 = best.c;
      for (let k = 0; k < dirs; k++) for (const s of [1, -1]) {
        let moved = false; for (let go = 0; go < 3; go++) { const y = k === 6 ? { P: best.P, th: best.th + s * a } : { P: bump(best.P, k, s * (k > 4 ? z : k > 2 ? d : r)), th: best.th }; y.c = I.fit(y.P, S, f, y.th, near); if (y.c < best.c - 5e-4) { best = { ...y, f }; moved = true; } else break; }
        if (moved) break;
      }
      if (c0 - best.c < 0.004) break;
    }
  }
  return best;
}
const digits = s => { const o = new Uint8Array(54); for (let i = 0; i < 54; i++) o[i] = FACES.indexOf(s[i]); return o; };
// pose possibili dalle facce trovate, per uno stato intero
function seeds(I, S, faces, own = 1) {
  const out = [], go = (q, u, v) => { for (const f of FACES) for (let k = 0; k < 4; k++) { const P = C.cubePose(u || v ? { ...q, t: add(add(q.t, q.r1, u), q.r2, v) } : q, f, k); out.push({ P, th: 0, c: I.fit(P, S, null, 0) }); } }, list = faces.slice(0, 2).flatMap(d => C.pose(d.quad, I.F, I.cx, I.cy) || []);
  for (const q of list) go(q, 0, 0); out.sort((a, b) => a.c - b.c);
  if (out.length && Math.min(own, out[0].c) > 0.15) { for (const q of list) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) go(q, u, v); out.sort((a, b) => a.c - b.c); } // riquadro spostato di una fila: una mano o lo sfondo contati come caselle
  return out.slice(0, own > 0.2 ? 3 : 2);
}
// Filo perso: tutte le sequenze di una o due mosse che potrebbero essere sfuggite, provate un po' per fotogramma
const PATHS = []; for (const a of C.MOVES) PATHS.push([a]); for (const a of C.MOVES) for (const b of C.MOVES) if (a[0] !== b[0] && !(dot(FR[a[0]].n, FR[b[0]].n) < -0.5 && a[0] > b[0])) PATHS.push([a, b]);
const CHUNK = 54;
function hunt(I, state, faces, at) {
  const poses = []; for (const d of faces.slice(0, 2)) if (d.n >= 7) for (const q of C.pose(d.quad, I.F, I.cx, I.cy) || []) for (const f of FACES) for (let k = 0; k < 4; k++) poses.push(C.cubePose(q, f, k)); if (!poses.length) return null;
  const out = []; for (const i of at === 0 ? [-1, ...PATHS.keys()].slice(0, CHUNK + 1) : [...PATHS.keys()].slice(at, at + CHUNK)) {
    let st = state; if (i >= 0) for (const m of PATHS[i]) st = C.apply(st, m); const S = digits(st); let c = 1, P = null; for (const p of poses) { const e = I.fit(p, S, null, 0); if (e < c) { c = e; P = p; } } out.push({ i, c, P });
  }
  out.sort((a, b) => a.c - b.c); return out.filter(x => x.P).slice(0, 4).map(x => { let st = state; if (x.i >= 0) for (const m of PATHS[x.i]) st = C.apply(st, m); return { i: x.i, c: refine(I, digits(st), { P: x.P, th: 0 }, null, 3, 1).c }; });
}
// Una richiesta per fotogramma. q: {state, move, still: {P}|null, turn: {P, th}|null, probe: faccia da provare}
function analyse(I, faces, q) {
  const S = digits(q.state), r = {};
  { const d = faces[0], p = d && d.n >= 7 && C.pose(d.quad, I.F, I.cx, I.cy); if (p) r.z = p[0].t[2] + 1.5 * p[0].r3[2]; } // la grandezza della faccia dice la distanza, anche se i colori non tornano
  I.z0 = q.z0 && r.z && Math.abs(Math.log(q.z0 / r.z)) < 0.12 ? (q.z0 + r.z) / 2 : q.z0 || r.z || 0;
  const A = []; if (q.still) A.push(refine(I, S, q.still, null)); // già spiegata bene: non serve cercare altrove
  const near = A.length && A[0].c < 0.06 ? [] : seeds(I, S, faces, A[0]?.c);
  for (const s of near) if (!A.length || s.c < A[0].c + 0.12) { const x = refine(I, S, s, null, 3, 1); x.seed = true; A.push(x); }
  const own = A.find(x => !x.seed), top = A.sort((a, b) => a.c - b.c)[0]; r.still = own && own.c < top.c + 0.04 ? own : top || null;
  const from = q.still || r.still; if (!from) return r;
  const layer = (f, T, old) => {
    const c = []; if (old) for (const d of [0, 16, -16, 32, -32]) c.push({ P: old.P, th: old.th + d * RAD }); for (const P of [from.P, r.still.P]) for (const d of T) c.push({ P, th: d * RAD });
    for (const x of c) x.c = I.fit(x.P, S, f, x.th); c.sort((a, b) => a.c - b.c); let b = null; for (const x of c.slice(0, 2)) { const y = refine(I, S, x, f); if (!b || y.c < b.c) b = y; } return b;
  };
  if (q.move) {
    const f = q.move[0], T = target(q.move); r.turn = layer(f, [15, -15, 35, -35, 60, -60, 90, -90, 180], q.turn);
    const low = Math.min(r.still.c, r.turn.c), s = low < 0.06 ? null : seeds(I, digits(C.apply(q.state, q.move)), faces, low)[0]; if (s && s.c < r.turn.c + 0.1) { const y = refine(I, S, { P: s.P, th: T }, f, 3, 1); if (y.c < r.turn.c - 0.03) r.turn = { ...y, seed: true }; }
  }
  if (q.hunt !== undefined) r.hunt = hunt(I, q.state, faces, q.hunt);
  if (q.twist && r.turn) { const y = refine(I, S, q.twist, q.move[0], 3, 1); if (y.c < r.turn.c + 0.02 && y.c < r.still.c + 0.03) r.turn = { ...y, twist: true }; }
  if (r.turn && r.still) { // prova mirata: nella posa migliore, le sole caselle che la mossa cambia danno ragione al prima o al dopo?
    const A = S, B = digits(C.apply(q.state, q.move)), solo = A.map((x, i) => x !== B[i] ? 1 : 0), P = (r.turn.c < r.still.c ? r.turn : r.still).P, [a, n] = I.fit(P, A, null, 0, LOOSE, solo), [b] = I.fit(P, B, null, 0, LOOSE, solo); r.key = { a: n ? a / n : 0, b: n ? b / n : 0, n };
  }
  if (q.probe) for (const p of q.probe) {
    let x = layer(p.f, [25, -25, 55, -55, 90, -90, 180], p.th ? p : null);
    if (!p.th && Math.min(x.c, r.still.c, r.turn?.c ?? 1) > 0.15) for (const z of [1, 2, 3]) { const s = seeds(I, digits(C.apply(q.state, C.makeMove(p.f, z))), faces)[0]; if (s && s.c < x.c + 0.05) { const y = refine(I, S, { P: s.P, th: target(C.makeMove(p.f, z)) }, p.f, 3, 1); if (y.c < x.c) x = y; } }
    if (!r.other || x.c < r.other.c) r.other = x;
  }
  return r;
}
const near90 = th => Math.round(th / (90 * RAD)), wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const tiltOf = (A, B) => Math.acos(Math.max(-1, Math.min(1, ([0, 1, 2].reduce((q, i) => q + dot(A.m[i], B.m[i]), 0) - 1) / 2)));

// quanto B è girata rispetto ad A attorno all'asse n del cubo
function twist(A, B, n) {
  const R = [0, 1, 2].map(i => [0, 1, 2].map(j => A.m[0][i] * B.m[0][j] + A.m[1][i] * B.m[1][j] + A.m[2][i] * B.m[2][j])), v = [R[2][1] - R[1][2], R[0][2] - R[2][0], R[1][0] - R[0][1]], w = 1 + R[0][0] + R[1][1] + R[2][2];
  if (w > 0.02) return wrap(2 * Math.atan2(dot(v, n), w)); const e = [0, 1, 2].find(i => Math.abs(n[i]) < 0.5), x = [0, 0, 0]; x[e] = 1; const y = R.map(r => dot(r, x)); return Math.atan2(dot(cross(x, y), n), dot(x, y)); // mezzo giro
}
const spun = (P, n, a) => { const c = [0, 1, 2].map(j => { const e = [0, 0, 0]; e[j] = 1; return rotAbout(e, n, a); }); return { m: P.m.map(r => c.map(q => dot(r, q))), t: P.t }; };

// Memoria fra un fotogramma e l'altro. Tiene due storie separate: «cubo intero, strati fermi» e «strato che ruota, resto fermo».
class Tracker {
  constructor() { this.reset(); }
  reset() { this.P = null; this.anchor = null; this.turn = null; this.others = []; this.next = 0; this.bad = 0; this.zs ||= []; this.mean ??= 0.1; this.restart(); }
  restart() { this.turn = null; this.others = []; this.proof = 0; this.ends = 0; this.reach = 0; this.firm = true; this.swept = -1e9; this.slow = 0; this.calm = 0; this.since = 0; this.stay = null; this.tie = 0; this.page = 0; this.found = []; this.guess = null; this.lead = 0; this.c = 1; }
  // cosa chiedere per il prossimo fotogramma. carry: porta una posa dal vecchio punto di vista della testa al nuovo
  ask(state, move, carry = P => P) {
    if (state !== this.state || move !== this.move) { this.state = state; this.move = move; this.restart(); }
    const mv = x => x && { ...x, P: carry(x.P) }, q = { state, move, still: this.P && { P: carry(this.P) }, turn: mv(this.turn), z0: this.zs.length > 2 ? this.zs.map(x => x.z).sort((a, b) => a - b)[Math.floor(this.zs.length * 0.3)] : 0 }; q.anchor = this.anchor && carry(this.anchor);
    if (move && this.P && q.anchor) { const n = FR[move[0]].n, a = twist(q.anchor, q.still.P, n); if (Math.abs(a) > 7 * RAD) q.twist = { P: spun(q.still.P, n, -a), th: a }; } // il cubo sembra girato attorno all'asse della mossa: forse gira solo la striscia
    if (this.c > 0.1 || this.others.length) { const l = [...FACES].filter(f => f !== move?.[0]); q.probe = this.others.map(mv); if (this.c > 0.1) { const f = l[this.next++ % l.length]; if (!q.probe.some(p => p.f === f)) q.probe.push({ f }); } if (!q.probe.length) delete q.probe; }
    if (this.lost) q.hunt = this.page * CHUNK;
    return q;
  }
  // esito: { ok, P, layer: {f, th} | null, done: mossa finita | null }
  feed(r, move, now, q) {
    if (this.anchor && q.anchor) this.anchor = q.anchor;
    if (r.z) this.zs.push({ z: r.z, t: now }); this.zs = this.zs.filter((x, i, a) => now - x.t < (i > a.length - 4 ? 4000 : 1200)).slice(-7);
    if (this.zs.length < 3) { this.P = null; this.anchor = null; this.restart(); return { ok: false, P: null, layer: null, done: null }; }
    const s = r.still, t = r.turn, o = r.other, best = Math.min(s?.c ?? 1, t?.c ?? 1, o?.c ?? 1); this.c = Math.min(s?.c ?? 1, t?.c ?? 1);
    const w = Math.max(0.5, Math.min(3, (now - (this.last || now)) / 33)); this.last = now; this.mean += (Math.min(0.5, best) - this.mean) * 0.03 * w; if (this.mean > 0.2) this.lost = true; else if (this.mean < 0.16) this.lost = false; // visore lento: ogni lettura vale per il tempo che copre
    if (!this.lost) { this.page = 0; this.found = []; this.guess = null; }
    else if (r.hunt?.length && q.hunt === this.page * CHUNK) { // a giro completo: la spiegazione più corta, se è chiara e se regge per due giri
      this.found.push(...r.hunt); if (++this.page * CHUNK >= PATHS.length) {
        const len = x => x.i < 0 ? 0 : PATHS[x.i].length, l = this.found.sort((a, b) => a.c - b.c), good = l.filter(x => x.c < Math.min(0.14, l[0].c + 0.03)).sort((a, b) => len(a) - len(b) || a.c - b.c), x = good[0], clear = x && (good.length === 1 || len(good[1]) > len(x));
        this.page = 0; this.found = []; if (!clear || x.i < 0) this.guess = null; else if (this.guess === x.i) { const path = PATHS[x.i]; this.mean = 0.1; this.lost = false; this.anchor = null; this.P = null; this.restart(); return { ok: false, P: null, layer: null, done: null, path }; } else this.guess = x.i;
      } }
    if (best > 0.3) { this.badAt ||= now; if (++this.bad > 8 && now - this.badAt > 1300) this.reset(); return { ok: false, P: null, layer: null, done: null }; }
    this.bad = this.badAt = 0; const gain = t ? s.c - t.c : 0, T = t && target(move), end = t && Math.abs(wrap(t.th - T)) < 14 * RAD, speed = t && this.turn ? Math.abs(wrap(t.th - this.turn.th)) : 1; let done = null, layer = null;
    if (o && o.c < 0.24 && o.c < this.c - 0.04) this.others = [o]; else this.others = [];
    if (s.c < 0.22 && gain < 0.02) this.calm++;
    const held = this.P; // il resto del cubo sta fermo se lo strato basta a spiegare l'immagine
    if (this.others.length) { // sta girando un altro strato
      layer = { f: o.f, th: wrap(o.th) }; const q = near90(o.th), z = ((q % 4) + 4) % 4; this.P = this.P || s.P; this.turn = null; this.proof = 0;
      if (z && Math.abs(o.th - q * 90 * RAD) < 12 * RAD) { const m = C.makeMove(o.f, -z); if (this.stay?.m !== m) this.stay = { m, t: now, n: 1 }; else if ((this.stay.n += o.c < 0.17 ? w : -w) > 8 && now - this.stay.t > 900) done = m; /* una mossa non chiesta è rara: serve una prova netta e lunga */ } else this.stay = null;
    } else if (t && gain > 0.03) {
      this.turn = t; this.lead = Math.min(20, this.lead + 1); if (Math.abs(wrap(t.th)) > 10 * RAD) layer = { f: t.f, th: wrap(t.th) }; this.tie = 0;
      if (end) { this.stay = null; if (t.c < 0.24) this.proof += Math.min(0.2, gain * Math.min(2, w)) * (speed < 9 * RAD ? 1 : 0.5); this.since ||= now; this.ends++;
        // se la striscia si è vista girare basta poco; se compare già girata servono più prove
        // ultimo mezzo giro: vale subito solo se si è visto il secondo quarto, altrimenti deve durare. Una posa sbagliata può farlo sembrare già fatto, e «risolto» detto a metà è l'errore peggiore
        const last = C.turns(move) === 2 && C.apply(q.state, move) === C.SOLVED, seen = now - this.swept < 1500 && (!last || this.reach > 100 * RAD); this.firm = !last || seen || now - this.since >= 400;
        if (this.firm && t.c < 0.24 && (seen ? this.proof > 0.2 : this.ends > 2 && this.proof > (this.calm > 1 ? 0.4 : 0.7)) && now - this.since >= 60) done = move; }
      else { this.proof = Math.max(0, this.proof - 0.1); this.since = 0; this.ends = 0; if (t.c < 0.2 && Math.abs(wrap(t.th)) > 20 * RAD && Math.abs(wrap(t.th - T)) > 20 * RAD) { this.swept = now; this.reach = Math.max(this.reach, Math.abs(wrap(t.th))); } const q = near90(t.th), z = ((q % 4) + 4) % 4; // si è fermato a un altro quarto di giro
        if (z && gain > 0.05 && Math.abs(t.th - q * 90 * RAD) < 12 * RAD) { const m = C.makeMove(t.f, -z); if (this.stay?.m !== m) this.stay = { m, t: now, n: 1 }; else if ((this.stay.n += w) > 8 && now - this.stay.t > 800) done = m; } else this.stay = null; }
    } else {
      this.stay = null; this.proof = Math.max(0, this.proof - 0.05); this.since = 0; this.ends = 0; this.lead = Math.max(0, this.lead - 1);
      // faccia guardata di piatto: striscia girata e cubo girato si vedono uguali. Se il verso è quello della mossa chiesta, gira la striscia
      const way = t && t.twist && gain > -0.02 && t.c < 0.2 && (C.turns(move) === 2 || wrap(t.th) * T > 0 || Math.abs(t.th) > 150 * RAD);
      if (way) { this.turn = t; layer = { f: t.f, th: wrap(t.th) }; this.tie = Math.abs(wrap(t.th - T)) < 32 * RAD && speed < 6 * RAD * w ? this.tie + w : Math.max(0, this.tie - 1); if (this.tie > (end ? 4 : 7)) done = move; }
      else { this.turn = null; this.tie = Math.max(0, this.tie - 0.5); }
    }
    // riferimento per il resto del cubo: segue piano, e si ferma mentre la striscia potrebbe girare
    // prova lenta: poche caselle visibili, ma per molti fotogrammi di fila danno ragione al dopo
    if (!done && t && move && r.key && !this.others.length && best < 0.24) { const k = r.key, d = k.a - k.b, good = Math.min(k.a, k.b) < 0.3 && k.n > 0.8;
      if (good && d > 0.25 && end && gain > -0.01) this.slow += w * Math.min(1, d) * Math.min(2, k.n) / 2; else if (good && d < -0.15 || !end && gain > 0.03 && t.c < 0.08) this.slow = Math.max(0, this.slow - 1.5); /* strato visto bene a un altro angolo: la mossa non è finita, anche se una lettura storta ogni tanto dice di sì */ else this.slow = Math.max(0, this.slow - 0.1);
      if (this.slow > 5 && end && this.firm) done = move; }
    const n = move && FR[move[0]].n, a = this.anchor && n ? twist(this.anchor, s.P, n) : 0;
    if (Math.abs(a) < 15 * RAD) this.hang = now;
    if (!this.anchor || !n || gain < -0.03 || now - this.hang > 4000) { this.anchor = s.P; this.hang = now; } else if (!layer) this.anchor = spun(s.P, n, -a * (Math.abs(a) > 15 * RAD ? 1 : Math.abs(a) > 7 * RAD ? 0.95 : 0.85));
    if (done) { this.P = (layer && layer.f === o?.f && this.others.length ? o : t).P; this.anchor = null; this.restart(); return { ok: true, P: this.P, layer: null, done }; }
    const P = this.others.length ? o.P : layer ? t.P : s.P; this.P = layer && !t?.twist ? P : s.P;
    return { ok: best < 0.24, P, layer, done: null, sure: best < 0.2 && !this.lost, still: !layer && gain < 0 };
  }
}
root.Striscia = { Tracker, wrap, Picture, refine, analyse, target, digits, LAY, RAD };
})(typeof self !== 'undefined' ? self : globalThis);
