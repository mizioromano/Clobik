// Geometria del cubo, riconoscimento della faccia, colori e posa. Nessuna dipendenza dal DOM.
(function (root) {
'use strict';
const FACES = 'URFDLB';
// Assi: x destra, y alto, z verso chi guarda. u = destra della faccia, v = basso della faccia, n = normale uscente.
const FR = {
  U: { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  R: { n: [1, 0, 0], u: [0, 0, -1], v: [0, -1, 0] },
  F: { n: [0, 0, 1], u: [1, 0, 0], v: [0, -1, 0] },
  D: { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  L: { n: [-1, 0, 0], u: [0, 0, 1], v: [0, -1, 0] },
  B: { n: [0, 0, -1], u: [-1, 0, 0], v: [0, -1, 0] },
};
const REF = { U: [235, 235, 235], R: [190, 20, 35], F: [0, 155, 75], D: [250, 215, 0], L: [255, 95, 10], B: [0, 75, 180] };
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return mul(a, 1 / l); };
const rotAbout = (p, n, ang) => { // Rodrigues, n unitario
  const c = Math.cos(ang), s = Math.sin(ang), k = dot(p, n) * (1 - c), x = cross(n, p);
  return [p[0] * c + x[0] * s + n[0] * k, p[1] * c + x[1] * s + n[1] * k, p[2] * c + x[2] * s + n[2] * k];
};

// ---- caselle: posizione 3D e permutazioni ----
const CELLS = [];
for (const f of FACES) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
  const { n, u, v } = FR[f];
  CELLS.push({ f, r, c, n, u, v, p: add(add(mul(n, 1.5), u, c - 1), v, r - 1) });
}
const key = p => p.map(x => Math.round(x * 2)).join();
const AT = new Map(CELLS.map((c, i) => [key(c.p), i]));
const inLayer = (cell, f) => dot(cell.p, FR[f].n) > 0.6;
const SOLVED = [...FACES].map(f => f.repeat(9)).join('');
const PERM = {};
for (const f of FACES) for (let q = 1; q < 4; q++) {
  const perm = CELLS.map((_, i) => i);
  CELLS.forEach((c, i) => { if (inLayer(c, f)) perm[AT.get(key(rotAbout(c.p, FR[f].n, -q * Math.PI / 2)))] = i; });
  PERM[f + ['', '', '2', "'"][q]] = perm;
}
const MOVES = Object.keys(PERM);
const apply = (s, m) => { const p = PERM[m]; let o = ''; for (let i = 0; i < 54; i++) o += s[p[i]]; return o; };
const turns = m => m[1] === '2' ? 2 : m[1] === "'" ? 3 : 1;
const makeMove = (f, q) => { q = ((q % 4) + 4) % 4; return q ? f + ['', '', '2', "'"][q] : null; };

// VIEW[f][k]: indici delle 9 caselle quando la faccia f appare ruotata di k quarti nell'immagine.
const AXES = {}, VIEW = {};
for (const f of FACES) {
  AXES[f] = []; VIEW[f] = [];
  let { u, v, n } = FR[f];
  for (let k = 0; k < 4; k++) {
    AXES[f].push([u, v]);
    const idx = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) idx.push(AT.get(key(add(add(mul(n, 1.5), u, c - 1), v, r - 1))));
    VIEW[f].push(idx);
    [u, v] = [v, mul(u, -1)];
  }
}

// ---- validità ----
const near = (p, k) => CELLS.map((c, i) => i).filter(i => k(CELLS[i].p));
const cubieOf = p => p.map(x => Math.max(-1, Math.min(1, Math.round(x * 0.9)))).join();
const groups = new Map();
CELLS.forEach((c, i) => { const k = cubieOf(c.p); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
const CORNERS = [], EDGES = [];
for (const g of groups.values()) {
  if (g.length === 3) { // prima U/D, poi in senso orario visto da fuori
    g.sort((a, b) => 'UD'.includes(CELLS[b].f) - 'UD'.includes(CELLS[a].f));
    const [a, b, c] = g.map(i => CELLS[i].n);
    if (dot(cross(a, b), c) > 0) [g[1], g[2]] = [g[2], g[1]];
    CORNERS.push(g);
  } else if (g.length === 2) {
    const w = i => 'UD'.includes(CELLS[i].f) ? 2 : 'FB'.includes(CELLS[i].f) ? 1 : 0;
    g.sort((a, b) => w(b) - w(a)); EDGES.push(g);
  }
}
const CN = {}, EN = {};
CORNERS.forEach((g, i) => { const s = g.map(j => SOLVED[j]); for (let o = 0; o < 3; o++) CN[s[(3 - o) % 3] + s[(4 - o) % 3] + s[(5 - o) % 3]] = [i, o]; });
EDGES.forEach((g, i) => { const s = g.map(j => SOLVED[j]); EN[s[0] + s[1]] = [i, 0]; EN[s[1] + s[0]] = [i, 1]; });
const parity = p => { let r = 0; for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) if (p[j] > p[i]) r ^= 1; return r; };
// null se valido, altrimenti il motivo
function check(s) {
  const cp = [], ep = []; let co = 0, eo = 0, seen = 0;
  for (const g of CORNERS) { const h = CN[s[g[0]] + s[g[1]] + s[g[2]]]; if (!h || seen >> h[0] & 1) return 'piece'; seen |= 1 << h[0]; cp.push(h[0]); co += h[1]; }
  seen = 0;
  for (const g of EDGES) { const h = EN[s[g[0]] + s[g[1]]]; if (!h || seen >> h[0] & 1) return 'piece'; seen |= 1 << h[0]; ep.push(h[0]); eo += h[1]; }
  if (co % 3) return 'corner';
  if (eo % 2) return 'edge';
  if (parity(cp) !== parity(ep)) return 'parity';
  return null;
}
// faces: {U:[9 lettere come viste], ...}. Prova tutte le rotazioni delle facce e tiene quella valida con meno rotazioni.
function assemble(faces, rolls) {
  const s = new Array(54);
  [...FACES].forEach((f, i) => VIEW[f][rolls[i]].forEach((idx, j) => { s[idx] = faces[f][j]; }));
  return s.join('');
}
// near: vincoli {f, side, g}: guardando f come è stata letta, sul lato side (0 destra, 1 sotto, 2 sinistra, 3 sopra) c'è la faccia g.
function resolveRolls(faces, near = []) {
  let best = null, count = 0;
  for (let c = 0; c < 4096; c++) {
    const rolls = [0, 1, 2, 3, 4, 5].map(i => c >> (2 * i) & 3), s = assemble(faces, rolls);
    if (check(s)) continue;
    count++;
    const bad = near.filter(({ f, side, g }) => { const a = AXES[f][rolls[FACES.indexOf(f)]][side % 2]; return dot(a, FR[g].n) * (side < 2 ? 1 : -1) < 0.5; }).length;
    const cost = bad * 10 + rolls.filter(Boolean).length;
    if (!best || cost < best.cost) best = { state: s, rolls, cost };
  }
  return best && { ...best, count };
}

// ---- colori ----
function lab([r, g, b]) {
  const l = x => { x /= 255; return x > 0.04045 ? ((x + 0.055) / 1.055) ** 2.4 : x / 12.92; };
  const R = l(r), G = l(g), B = l(b), f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const dist = (a, b) => Math.hypot((a[0] - b[0]) * 0.45, a[1] - b[1], a[2] - b[2]);
const REFLAB = Object.fromEntries([...FACES].map(f => [f, lab(REF[f])]));
const nearest = (l, means) => { let m = 'U', d = 1e9; for (const f of FACES) { const e = dist(l, means[f]); if (e < d) { d = e; m = f; } } return m; };
const permute = a => a.length < 2 ? [a] : a.flatMap((x, i) => permute([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
const PERMS6 = permute([0, 1, 2, 3, 4, 5]);

// samples: 6 facce, ognuna con 9 RGB. Restituisce faccia -> {letters, rgb} e i colori medi misurati.
function classify(samples, pairs = []) {
  const L = samples.map(s => s.map(c => c && lab(c))), blank = []; // null: casella mai vista, si deduce
  let bp = null, bd = 1e9;
  for (const p of PERMS6) { let d = 0; for (let i = 0; i < 6; i++) d += dist(L[i][4], REFLAB[FACES[p[i]]]); if (d < bd) { bd = d; bp = p; } }
  let means = {}; bp.forEach((q, i) => { means[FACES[q]] = L[i][4]; });
  const items = []; L.forEach((s, i) => s.forEach((l, j) => { if (!l) blank.push([i, j]); else if (j !== 4) items.push({ i, j, l }); }));
  for (let it = 0; it < 4; it++) {
    const pairs = [], cap = {}; for (const f of FACES) cap[f] = 8;
    items.forEach(x => { x.c = null; x.d = {}; for (const f of FACES) pairs.push([x.d[f] = dist(x.l, means[f]), x, f]); });
    pairs.sort((a, b) => a[0] - b[0]);
    for (const [, x, f] of pairs) if (!x.c && cap[f]) { x.c = f; cap[f]--; }
    for (let ch = true, g = 0; ch && g < 50; g++) { ch = false;
      for (const a of items) for (const b of items) if (a.c !== b.c && a.d[b.c] + b.d[a.c] < a.d[a.c] + b.d[b.c] - 1e-6) { [a.c, b.c] = [b.c, a.c]; ch = true; } }
    const sum = {}; bp.forEach((q, i) => { sum[FACES[q]] = [...L[i][4], 1]; });
    items.forEach(x => { const s = sum[x.c]; s[0] += x.l[0]; s[1] += x.l[1]; s[2] += x.l[2]; s[3]++; });
    means = {}; for (const f of FACES) means[f] = sum[f].slice(0, 3).map(v => v / sum[f][3]);
  }
  const faces = {}, rgb = {};
  bp.forEach((q, i) => { faces[FACES[q]] = samples[i].map((_, j) => j === 4 ? FACES[q] : null); rgb[FACES[q]] = samples[i]; });
  items.forEach(x => { x.face = FACES[bp[x.i]]; faces[x.face][x.j] = x.c; });
  const near = pairs.map(([i, side, j]) => ({ f: FACES[bp[i]], side, g: FACES[bp[j]] }));
  if (blank.length) { // le caselle coperte prendono i colori che avanzano, nell'unico ordine che dà un cubo valido
    const left = []; for (const f of FACES) for (let n = items.filter(x => x.c === f).length; n < 8; n++) left.push(f);
    const found = new Map(), tried = new Set();
    for (const p of permute(left)) {
      if (tried.has(p.join())) continue; tried.add(p.join());
      blank.forEach(([i, j], q) => { faces[FACES[bp[i]]][j] = p[q]; });
      const v = resolveRolls(faces, near); if (v) found.set(v.state, v);
    }
    const v = [...found.values()].sort((a, b) => a.cost - b.cost), sure = v.length === 1 || (v.length > 1 && v[1].cost - v[0].cost >= 10);
    return { faces, rgb, means, solved: sure ? v[0] : null, unsure: v.length > 1 && !sure, fixed: false };
  }
  let solved = resolveRolls(faces, near), fixed = false;
  if (!solved) { // prova a scambiare le coppie più incerte (tipico: rosso e arancione)
    const sw = [];
    items.forEach((a, i) => items.forEach((b, j) => { if (i < j && a.c !== b.c) sw.push([a.d[b.c] + b.d[a.c] - a.d[a.c] - b.d[b.c], a, b]); }));
    sw.sort((a, b) => a[0] - b[0]);
    for (const [cost, a, b] of sw.slice(0, 24)) {
      if (cost > 30) break;
      faces[a.face][a.j] = b.c; faces[b.face][b.j] = a.c;
      if ((solved = resolveRolls(faces, near))) { fixed = true; break; }
      faces[a.face][a.j] = a.c; faces[b.face][b.j] = b.c;
    }
  }
  return { faces, rgb, means, solved, fixed };
}

// ---- riconoscimento della griglia 3x3 ----
let buf = null;
// Restituisce fino a 3 facce visibili, dalla più sicura. minSide: lato minimo in pixel di una casella.
function detect(img, w, h, minSide = 6) {
  const N = w * h;
  if (!buf || buf.N !== N) buf = { N, g: new Uint8Array(N), lab: new Int32Array(N), st: new Int32Array(N) };
  const { g, st } = buf;
  g.fill(255);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, a = i * 4; let m = 0;
    for (let c = 0; c < 3; c++) {
      const p = img[a + c], r = img[a + 4 + c], l = img[a - 4 + c], d = img[a + 4 * w + c], u = img[a - 4 * w + c];
      m = Math.max(m, Math.abs(r - l), Math.abs(d - u), Math.abs(p - r) * 1.4, Math.abs(p - d) * 1.4);
    }
    g[i] = m > 254 ? 254 : m;
  }
  const S = Math.min(w, h), amin = minSide ** 2, amax = (S * 0.33) ** 2, comps = [];
  for (const t of [12, 22, 38]) {
    const seen = buf.lab.fill(0);
    for (let s = 0; s < N; s++) {
      if (seen[s] || g[s] >= t) continue;
      let n = 0, top = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0; st[top++] = s; seen[s] = 1;
      while (top) {
        const i = st[--top], x = i % w, y = (i - x) / w;
        n++; sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y;
        if (!seen[i + 1] && g[i + 1] < t) { seen[i + 1] = 1; st[top++] = i + 1; }
        if (!seen[i - 1] && g[i - 1] < t) { seen[i - 1] = 1; st[top++] = i - 1; }
        if (!seen[i + w] && g[i + w] < t) { seen[i + w] = 1; st[top++] = i + w; }
        if (!seen[i - w] && g[i - w] < t) { seen[i - w] = 1; st[top++] = i - w; }
      }
      if (n < amin || n > amax) continue;
      const cx = sx / n, cy = sy / n, a = xx / n - cx * cx, b = xy / n - cx * cy, c = yy / n - cy * cy;
      const det = a * c - b * b, tr = a + c;
      if (det <= 0) continue;
      const fill = n / (12 * Math.sqrt(det)), e = Math.sqrt(Math.max(0, tr * tr / 4 - det)), ratio = (tr / 2 + e) / (tr / 2 - e);
      if (fill < 0.82 || fill > 1.13 || ratio > 9) continue;
      const dup = comps.find(q => Math.hypot(q.x - cx, q.y - cy) < Math.sqrt(n) * 0.3);
      if (dup) { if (Math.abs(fill - 1) < Math.abs(dup.fill - 1)) Object.assign(dup, { x: cx, y: cy, n, a, b, c, fill }); continue; }
      comps.push({ x: cx, y: cy, n, a, b, c, fill });
    }
  }
  let cs = comps.length > 110 ? comps.sort((p, q) => q.n - p.n).slice(0, 110) : comps;
  // fra tutte le griglie possibili sceglie il gruppo di griglie disgiunte che spiega meglio l'immagine:
  // così una griglia a cavallo di due facce perde contro le due facce vere
  const win = lattices(cs, S); let best = { v: 0, set: [] };
  const go = (from, set, used, v) => {
    if (v > best.v) best = { v, set };
    if (set.length < 3) for (let i = from; i < win.length; i++) if (!win[i].ids.some(q => used.has(q))) go(i + 1, [...set, win[i]], new Set([...used, ...win[i].ids]), v + win[i].val);
  };
  go(0, [], new Set(), 0);
  return best.set.map(b => sample(b, img, w, h)).filter(Boolean).sort((a, b) => b.n - a.n);
}
// griglie 3x3 fra le macchie trovate, le migliori prima
function lattices(cs, S) {
  const all = new Map(); cs.forEach((q, i) => { q.id = i; });
  for (const o of cs) {
    const nb = cs.filter(q => q !== o && q.n < o.n * 2.4 && q.n > o.n / 2.4)
      .map(q => ({ x: q.x - o.x, y: q.y - o.y, d: Math.hypot(q.x - o.x, q.y - o.y) }))
      .filter(q => q.d < Math.sqrt(o.n) * 3.2).sort((p, q) => p.d - q.d).slice(0, 8);
    for (let i = 0; i < nb.length; i++) for (let j = 0; j < nb.length; j++) {
      const A = nb[i], B = nb[j], cr = A.x * B.y - A.y * B.x;
      if (i === j || cr <= 0) continue;            // orientamento destro: mai specchiato
      if (A.x < 0 || Math.abs(A.y) > A.x * 1.02) continue; // A è la direzione "destra"
      const fr = o.n / cr;
      if (fr < 0.3 || fr > 1.05) continue;
      // la forma della casella deve seguire la griglia
      const k = o.n / cr / 12, ea = (A.x * A.x + B.x * B.x) * k, eb = (A.x * A.y + B.x * B.y) * k, ec = (A.y * A.y + B.y * B.y) * k;
      if (Math.hypot(ea - o.a, 1.4 * (eb - o.b), ec - o.c) > 0.33 * (ea + ec)) continue;
      const hit = new Map(); let half = 0;
      for (const q of cs) {
        if (q.n > o.n * 2.4 || q.n < o.n / 2.4) continue;
        const dx = q.x - o.x, dy = q.y - o.y, m = (dx * B.y - dy * B.x) / cr, n = (A.x * dy - A.y * dx) / cr, mi = Math.round(m), ni = Math.round(n);
        if (Math.abs(mi) > 2 || Math.abs(ni) > 2) continue;
        const e = Math.hypot(m - mi, n - ni); if (Math.abs(m) < 1.8 && Math.abs(n) < 1.8 && Math.abs(Math.abs(m - mi) - 0.5) < 0.12 && Math.abs(Math.abs(n - ni) - 0.5) < 0.12) half++;
        if (e > 0.13 + 0.07 * Math.max(Math.abs(mi), Math.abs(ni))) continue;
        // ogni casella deve avere la stessa forma: scarta dita e caselle della faccia accanto
        const sh = Math.hypot(q.a - o.a, 1.4 * (q.b - o.b), q.c - o.c) / (o.a + o.c); if (sh > 0.38) continue;
        const kk = mi * 10 + ni; if (!hit.has(kk) || hit.get(kk).e > e) hit.set(kk, { q, e, sh, m: mi, n: ni });
      }
      if (hit.size < 6 || half > 1) continue; // half: griglia diagonale, non quella vera
      for (let m0 = -2; m0 <= 0; m0++) for (let n0 = -2; n0 <= 0; n0++) {
        const c = [...hit.values()].filter(z => z.m >= m0 && z.m < m0 + 3 && z.n >= n0 && z.n < n0 + 3);
        if (c.length < 6) continue;
        const score = c.length + Math.min(1, cr / (S * S * 0.04)) - c.reduce((s, z) => s + z.e * 3 + z.sh * 4, 0) / c.length, ids = c.map(z => z.q.id).sort((a, b) => a - b), key2 = ids.join();
        if (!(all.get(key2)?.score >= score)) all.set(key2, { score, val: [2.5, 5, 7.5, 10][c.length - 6] - (c.length - score), ids, pts: c.map(z => ({ u: z.m - m0 - 1, v: z.n - n0 - 1, x: z.q.x, y: z.q.y, q: z.q })) });
      }
    }
  }
  return [...all.values()].sort((a, b) => b.score - a.score).slice(0, 36);
}
const LIM = [0.6, 0.06];
function sample(best, img, w, h) {
  const H = fitH(best.pts);
  if (!H) return null;
  let err = 0; for (const p of best.pts) { const q = project(H, p.u, p.v); err += (q[0] - p.x) ** 2 + (q[1] - p.y) ** 2; }
  const cell = Math.hypot(H[0], H[3]);
  if (Math.sqrt(err / best.pts.length) > Math.max(LIM[0], cell * LIM[1])) return null; // una faccia vera è piana
  const quad = [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]].map(([u, v]) => project(H, u, v));
  const rgb = [], ok = [];
  for (let r = -1; r < 2; r++) for (let c = -1; c < 2; c++) {
    const u = c, v = r, ch = [[], [], []];
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
      const [x, y] = project(H, u + a * 0.085, v + b * 0.085), X = Math.round(x), Y = Math.round(y);
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const i = (Y * w + X) * 4; for (let q = 0; q < 3; q++) ch[q].push(img[i + q]);
    }
    if (ch[0].length < 20) return null;
    rgb.push(ch.map(l => l.sort((p, q) => p - q)[l.length >> 1]));
    ok.push(best.pts.some(p => p.u === u && p.v === v));
  }
  return { quad, rgb, ok, n: best.pts.length, pts: best.pts.map(({ u, v, x, y }) => ({ u, v, x, y })) };
}
const project = (H, u, v) => { const z = H[6] * u + H[7] * v + 1; return [(H[0] * u + H[1] * v + H[2]) / z, (H[3] * u + H[4] * v + H[5]) / z]; };
function solveLin(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    if (Math.abs(A[p][i]) < 1e-12) return null;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; if (f) { for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } }
  }
  return b.map((x, i) => x / A[i][i]);
}
function fitH(pts, ridge = 0.05) {
  const n = pts.length, mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n;
  const sc = Math.sqrt(pts.reduce((s, p) => s + (p.x - mx) ** 2 + (p.y - my) ** 2, 0) / n) || 1;
  const A = Array.from({ length: 8 }, () => new Array(8).fill(0)), b = new Array(8).fill(0);
  for (const p of pts) {
    const x = (p.x - mx) / sc, y = (p.y - my) / sc;
    for (const [row, t] of [[[p.u, p.v, 1, 0, 0, 0, -p.u * x, -p.v * x], x], [[0, 0, 0, p.u, p.v, 1, -p.u * y, -p.v * y], y]])
      for (let i = 0; i < 8; i++) { b[i] += row[i] * t; for (let j = 0; j < 8; j++) A[i][j] += row[i] * row[j]; }
  }
  A[6][6] += ridge; A[7][7] += ridge;
  const q = solveLin(A, b); if (!q) return null;
  return [q[0] * sc + mx * q[6], q[1] * sc + mx * q[7], q[2] * sc + mx, q[3] * sc + my * q[6], q[4] * sc + my * q[7], q[5] * sc + my, q[6], q[7]];
}

// ---- posa: da 4 angoli a rotazione e traslazione (x destra, y basso, z avanti) ----
const PL = [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]];
function residual(P, q, f, cx, cy) {
  const o = [];
  PL.forEach(([a, b], i) => { const X = add(add(P.t, P.r1, a), P.r2, b); if (X[2] < 0.1) { o.push(1e4, 1e4); return; } o.push(f * X[0] / X[2] + cx - q[i][0], f * X[1] / X[2] + cy - q[i][1]); });
  return o;
}
function bump(P, d) {
  const w = d.slice(0, 3), a = Math.hypot(...w), n = a ? mul(w, 1 / a) : [1, 0, 0];
  const r1 = norm(rotAbout(P.r1, n, a)); let r2 = rotAbout(P.r2, n, a); r2 = norm(add(r2, r1, -dot(r1, r2)));
  return { r1, r2, r3: cross(r1, r2), t: add(P.t, d.slice(3)) };
}
function refine(P, q, f, cx, cy) {
  let r = residual(P, q, f, cx, cy), e = r.reduce((s, x) => s + x * x, 0), lam = 1e-3;
  for (let it = 0; it < 12; it++) {
    const J = []; for (let k = 0; k < 6; k++) { const d = [0, 0, 0, 0, 0, 0]; d[k] = 1e-4; const r2 = residual(bump(P, d), q, f, cx, cy); J.push(r2.map((x, i) => (x - r[i]) / 1e-4)); }
    const A = J.map((a, i) => J.map((b, j) => a.reduce((s, x, m) => s + x * b[m], 0) * (i === j ? 1 + lam : 1))), g = J.map(a => -a.reduce((s, x, m) => s + x * r[m], 0));
    const d = solveLin(A, g); if (!d) break;
    const P2 = bump(P, d), r2 = residual(P2, q, f, cx, cy), e2 = r2.reduce((s, x) => s + x * x, 0);
    if (e2 < e) { const stop = e - e2 < 1e-6; P = P2; r = r2; e = e2; lam /= 4; if (stop) break; } else lam *= 8;
  }
  return { ...P, e };
}
function pose(quad, f, cx, cy) {
  const H = fitH(PL.map(([u, v], i) => ({ u, v, x: quad[i][0], y: quad[i][1] })), 1e-9); if (!H) return null;
  const col = (a, b, c) => [(a - cx * c) / f, (b - cy * c) / f, c];
  let h1 = col(H[0], H[3], H[6]), h2 = col(H[1], H[4], H[7]), t = col(H[2], H[5], 1);
  const s = 2 / (Math.hypot(...h1) + Math.hypot(...h2)); h1 = mul(h1, s); h2 = mul(h2, s); t = mul(t, s);
  const p = norm(add(h1, h2)), m = norm(add(h1, h2, -1)), r1 = norm(add(p, m)), r2 = norm(add(p, m, -1));
  const cand = [refine({ r1, r2, r3: cross(r1, r2), t }, quad, f, cx, cy)];
  // seconda posa possibile: inclinazione specchiata rispetto alla linea di vista
  const los = norm(t), n = cross(r1, r2), n2 = add(mul(los, 2 * dot(n, los)), n, -1), axis = cross(n, n2), sn = Math.hypot(...axis);
  if (sn > 1e-3) { const ang = Math.atan2(sn, dot(n, n2)), ax = mul(axis, 1 / sn); const a = rotAbout(r1, ax, ang), b = rotAbout(r2, ax, ang); cand.push(refine({ r1: a, r2: b, r3: cross(a, b), t }, quad, f, cx, cy)); }
  return cand;
}
// posa dell'intero cubo, data la faccia vista e la sua rotazione
function cubePose(P, f, k) {
  const [u, v] = AXES[f][k], n = FR[f].n;
  return { m: [0, 1, 2].map(i => [0, 1, 2].map(j => P.r1[i] * u[j] + P.r2[i] * v[j] - P.r3[i] * n[j])), t: add(P.t, P.r3, 1.5) };
}

// posa del cubo da tutte le facce identificate: faces = [{f, k, pts, quad}]. Restituisce le candidate, migliore prima.
function solveCube(faces, F, cx, cy) {
  const cor = faces.flatMap(({ f, k, pts }) => { const [u, v] = AXES[f][k]; return pts.map(p => ({ X: add(add(mul(FR[f].n, 1.5), u, p.u), v, p.v), x: p.x, y: p.y })); });
  const res = P => { const o = []; for (const c of cor) { const z = P.m[2][0] * c.X[0] + P.m[2][1] * c.X[1] + P.m[2][2] * c.X[2] + P.t[2]; if (z < 0.5) { o.push(1e4, 1e4); continue; } for (let i = 0; i < 2; i++) o.push(F * (dot(P.m[i], c.X) + P.t[i]) / z + (i ? cy - c.y : cx - c.x)); } return o; };
  const step = (P, d) => { const a = Math.hypot(d[0], d[1], d[2]), n = a ? [d[0] / a, d[1] / a, d[2] / a] : [1, 0, 0]; const cols = [0, 1, 2].map(j => rotAbout([P.m[0][j], P.m[1][j], P.m[2][j]], n, a)); return { m: [0, 1, 2].map(i => cols.map(c => c[i])), t: [P.t[0] + d[3], P.t[1] + d[4], P.t[2] + d[5]] }; };
  const sq = r => r.reduce((s, x) => s + x * x, 0);
  return pose(faces[0].quad, F, cx, cy).map(q => {
    let P = cubePose(q, faces[0].f, faces[0].k), r = res(P), e = sq(r), lam = 1e-3;
    for (let it = 0; it < 10; it++) {
      const J = []; for (let i = 0; i < 6; i++) { const d = [0, 0, 0, 0, 0, 0]; d[i] = 1e-4; J.push(res(step(P, d)).map((x, j) => (x - r[j]) / 1e-4)); }
      const A = J.map((a, i) => J.map((b, j) => a.reduce((s, x, m) => s + x * b[m], 0) * (i === j ? 1 + lam : 1))), g = J.map(a => -a.reduce((s, x, m) => s + x * r[m], 0));
      const d = solveLin(A, g); if (!d) break;
      const P2 = step(P, d), r2 = res(P2), e2 = sq(r2);
      if (e2 < e) { const stop = e - e2 < 1e-4 * e; P = P2; r = r2; e = e2; lam /= 5; if (stop) break; } else lam *= 8;
    }
    return { ...P, rms: Math.sqrt(e / cor.length) };
  }).sort((a, b) => a.rms - b.rms);
}

// ---- confronto con lo stato atteso ----
// miglior corrispondenza fra ciò che si vede e uno stato; conta solo le caselle affidabili
function match(state, labels, ok, face, hintK) {
  let best = { miss: 99 };
  for (const f of face || FACES) for (let k = 0; k < 4; k++) {
    let miss = 0; for (let i = 0; i < 9; i++) if (ok[i] && state[VIEW[f][k][i]] !== labels[i]) miss++;
    if (miss < best.miss || (miss === best.miss && f === best.f && k === hintK)) best = { miss, f, k };
  }
  return best;
}
const visibleFrom = (a, b, f) => { const l = VIEW[f][0].map(i => b[i]); return match(a, l, l.map(() => true), f).miss > 1; };

root.Cubo = { LIM, FACES, FR, CELLS, REF, SOLVED, MOVES, VIEW, AXES, apply, turns, makeMove, inLayer, check, resolveRolls, assemble, classify, detect, dist, pose, cubePose, solveCube, lab, nearest, REFLAB, match, visibleFrom, add, mul, dot, cross, norm, rotAbout };
})(typeof self !== 'undefined' ? self : globalThis);
