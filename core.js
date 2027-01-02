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
const REF = { U: [205, 190, 175], R: [180, 6, 12], F: [60, 150, 52], D: [235, 212, 10], L: [230, 78, 5], B: [38, 100, 165] }; // misurati anche sulle telecamere del Quest 3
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
// Più stati diversi possono essere validi (cubo quasi in ordine, facce simmetriche): sure è vero solo se le vicinanze viste ne lasciano uno.
const EDGE_AT = EDGES.map(g => g.map(i => { const f = CELLS[i].f; return { q: FACES.indexOf(f), f, at: [0, 1, 2, 3].map(k => VIEW[f][k].indexOf(i)) }; }));
function resolveRolls(faces, near = []) {
  // prima gli spigoli, che dipendono da due facce sole: scartano quasi tutte le 4096 combinazioni
  const okE = EDGE_AT.map(([a, b]) => { const t = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) t.push(!!EN[faces[a.f][a.at[i]] + faces[b.f][b.at[j]]]); return t; });
  const found = new Map(), rolls = [0, 0, 0, 0, 0, 0];
  for (let c = 0; c < 4096; c++) {
    for (let i = 0; i < 6; i++) rolls[i] = c >> (2 * i) & 3;
    if (!EDGE_AT.every(([a, b], e) => okE[e][rolls[a.q] * 4 + rolls[b.q]])) continue;
    const s = assemble(faces, rolls); if (check(s)) continue;
    const bad = near.reduce((n, { f, side, g, w = 1 }) => { const a = AXES[f][rolls[FACES.indexOf(f)]][side % 2]; return n + (dot(a, FR[g].n) * (side < 2 ? 1 : -1) < 0.5 ? w : 0); }, 0);
    if (!found.has(s) || found.get(s).bad > bad) found.set(s, { state: s, rolls: [...rolls], bad });
  }
  const v = [...found.values()].sort((a, b) => a.bad - b.bad); return v.length ? { ...v[0], count: v.length, sure: v.length === 1 ? v[0].bad < 3 : v[1].bad - v[0].bad >= 3 && v[0].bad < v[1].bad * 0.35 } : null;
}

// ---- colori ----
// Colore senza esposizione: le telecamere del visore cambiano luminosità di continuo (lo stesso giallo passa da 120 a 235), i rapporti fra rosso, verde e blu no.
function lab([r, g, b]) {
  const top = 200 / Math.max(r, g, b, 24); r *= top; g *= top; b *= top;
  const l = x => { x /= 255; return x > 0.04045 ? ((x + 0.055) / 1.055) ** 2.4 : x / 12.92; };
  const R = l(r), G = l(g), B = l(b), f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const dist = (a, b) => Math.hypot((a[0] - b[0]) * 0.45, a[1] - b[1], a[2] - b[2]);
const REFLAB = Object.fromEntries([...FACES].map(f => [f, lab(REF[f])]));
const nearest = (l, means) => { let m = 'U', d = 1e9; for (const f of FACES) { const e = dist(l, means[f]); if (e < d) { d = e; m = f; } } return m; };
// Pelle e riflessi cadono fra bianco, arancione e rosso ma lontani da tutti e tre; blu e verde invece cambiano molto da cubo a cubo.
const FAR = { U: 18, L: 21, R: 26, D: 30, F: 36, B: 36 }, unclear = (l, means) => { const f = nearest(l, means); return dist(l, means[f]) > FAR[f]; };
// Luce della stanza: di quanto il rosso e il blu sono più forti o più deboli che di giorno (una lampada calda fa sembrare giallo il bianco e arancione il rosso).
// Fra tutte le luci possibili sceglie quella con cui i colori visti somigliano di più ai sei del cubo; near: stima di prima, basta cercare lì intorno.
function guessLight(list, near) {
  const cost = (a, b) => { const e = list.map(p => { const l = lab([p[0] / Math.exp(a), p[1], p[2] / Math.exp(b)]); let m = 20; for (const f of FACES) m = Math.min(m, dist(l, REFLAB[f])); return m; }); return e.reduce((t, x) => t + x, 0) / e.length + 3 * (a * a + b * b) + 60 * (Math.max(0, b - 0.12) ** 2 + Math.max(0, -0.12 - a) ** 2); }; // le lampade tolgono blu e aggiungono rosso, quasi mai il contrario
  const scan = (a0, b0, ra, rb, st, best) => { for (let a = a0 - ra; a <= a0 + ra + 1e-9; a += st) for (let b = b0 - rb; b <= b0 + rb + 1e-9; b += st) { const c = cost(a, b); if (c < best.c) best = { c, a, b }; } return best; };
  let k = near ? scan(Math.log(near[0]), Math.log(near[2]), 0.08, 0.08, 0.08, { c: 1e9 }) : { c: 1e9 };
  if (!near || k.c > 5) k = scan(0, -0.3, 0.36, 0.6, 0.12, k);
  k = scan(k.a, k.b, 0.06, 0.06, 0.03, k); return { light: [Math.exp(k.a), 1, Math.exp(k.b)], c: k.c };
}
const permute = a => a.length < 2 ? [a] : a.flatMap((x, i) => permute([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
const PERMS6 = permute([0, 1, 2, 3, 4, 5]);

// samples: 6 facce, ognuna con 9 RGB. Restituisce faccia -> {letters, rgb} e i colori medi misurati.
function classify(samples, pairs = []) {
  const L = samples.map(s => s.map(c => c && lab(c))), blank = []; // null: casella mai vista, si deduce
  let bp = null, bd = 1e9;
  for (const p of PERMS6) { let d = 0; for (let i = 0; i < 6; i++) d += dist(L[i][4], REFLAB[FACES[p[i]]]); if (d < bd) { bd = d; bp = p; } }
  let means = {}; bp.forEach((q, i) => { means[FACES[q]] = L[i][4]; });
  const items = []; L.forEach((s, i) => s.forEach((l, j) => { if (!l) blank.push([i, j]); else if (j !== 4) items.push({ i, j, l }); }));
  const light = samples.map(() => [0, 0, 0]); // luce propria di ogni faccia rispetto ai colori medi
  for (let it = 0; it < 5; it++) {
    const pairs = [], cap = {}; for (const f of FACES) cap[f] = 8;
    items.forEach(x => { x.c = null; x.d = {}; for (const f of FACES) pairs.push([x.d[f] = dist(add(x.l, light[x.i], -1), means[f]), x, f]); });
    pairs.sort((a, b) => a[0] - b[0]);
    for (const [, x, f] of pairs) if (!x.c && cap[f]) { x.c = f; cap[f]--; }
    for (let ch = true, g = 0; ch && g < 50; g++) { ch = false;
      for (const a of items) for (const b of items) if (a.c !== b.c && a.d[b.c] + b.d[a.c] < a.d[a.c] + b.d[b.c] - 1e-6) { [a.c, b.c] = [b.c, a.c]; ch = true; } }
    const sum = {}; bp.forEach((q, i) => { sum[FACES[q]] = [...L[i][4], 1]; });
    items.forEach(x => { const s = sum[x.c]; const l = add(x.l, light[x.i], -1); s[0] += l[0]; s[1] += l[1]; s[2] += l[2]; s[3]++; });
    samples.forEach((_, i) => { const mine = items.filter(x => x.i === i && x.d[x.c] < 30); if (mine.length > 3) light[i] = [0, 1, 2].map(j => { const v = mine.map(x => x.l[j] - means[x.c][j]).sort((a, b) => a - b)[mine.length >> 1] * 0.8, m = 8; return Math.max(-m, Math.min(m, v)); }); });
    means = {}; for (const f of FACES) means[f] = sum[f].slice(0, 3).map(v => v / sum[f][3]);
  }
  // caselle che non somigliano al colore assegnato (un dito, un riflesso): vanno rilette, non indovinate
  const odd = items.filter(x => x.d[x.c] > 24 || x.d[x.c] - Math.min(...Object.values(x.d)) > 9).map(x => [x.i, x.j]);
  const faces = {}, rgb = {};
  bp.forEach((q, i) => { faces[FACES[q]] = samples[i].map((_, j) => j === 4 ? FACES[q] : null); rgb[FACES[q]] = samples[i]; });
  items.forEach(x => { x.face = FACES[bp[x.i]]; faces[x.face][x.j] = x.c; });
  // vicinanze viste più volte: il peso è quante volte, al massimo 6
  const votes = new Map(), near = []; for (const [i, side, j] of pairs) { const k = i * 10 + j; if (!votes.has(k)) votes.set(k, [0, 0, 0, 0]); votes.get(k)[side]++; }
  for (const [k, v] of votes) { const w = Math.max(...v), side = v.indexOf(w), all = v[0] + v[1] + v[2] + v[3]; if (w >= 3 && w > all * 0.7) near.push({ f: FACES[bp[k / 10 | 0]], side, g: FACES[bp[k % 10]], w: Math.min(6, w) }); }
  if (blank.length) { // le caselle coperte prendono i colori che avanzano, nell'unico ordine che dà un cubo valido
    const left = []; for (const f of FACES) for (let n = items.filter(x => x.c === f).length; n < 8; n++) left.push(f);
    const found = new Map(), tried = new Set();
    for (const p of permute(left)) {
      if (tried.has(p.join())) continue; tried.add(p.join());
      blank.forEach(([i, j], q) => { faces[FACES[bp[i]]][j] = p[q]; });
      const v = resolveRolls(faces, near); if (v) found.set(v.state, v);
    }
    const v = [...found.values()].sort((a, b) => a.bad - b.bad), sure = v.length && v[0].sure && (v.length === 1 || v[1].bad - v[0].bad >= 3);
    return { faces, rgb, means, solved: sure ? v[0] : null, unsure: v.length > 0 && !sure, guess: v[0], fixed: false, odd };
  }
  let solved = resolveRolls(faces, near), fixed = false;
  if (!solved) { // prova a scambiare le coppie più incerte (tipico: rosso e arancione)
    const sw = [];
    items.forEach((a, i) => items.forEach((b, j) => { if (i < j && a.c !== b.c) sw.push([a.d[b.c] + b.d[a.c] - a.d[a.c] - b.d[b.c], a, b]); }));
    sw.sort((a, b) => a[0] - b[0]);
    for (const [cost, a, b] of sw.slice(0, 24)) {
      if (cost > 12) break;
      faces[a.face][a.j] = b.c; faces[b.face][b.j] = a.c;
      if ((solved = resolveRolls(faces, near))) { fixed = true; break; }
      faces[a.face][a.j] = a.c; faces[b.face][b.j] = b.c;
    }
  }
  if (solved && !solved.sure) return { faces, rgb, means, solved: null, unsure: true, fixed, odd, guess: solved };
  return { faces, rgb, means, solved, fixed, odd };
}

// ---- riconoscimento della griglia 3x3 ----
let buf = null;
// Restituisce fino a 3 facce visibili, dalla più sicura. minSide: lato minimo in pixel di una casella.
// edges: img è già sfocata e porta i bordi nel canale alfa (li calcola la scheda grafica, vedi scene.js)
function detect(img, w, h, minSide = 6, info, edges = false) {
  const N = w * h;
  if (!buf || buf.N < N) buf = { N, s: new Uint8Array(N * 3), t: new Uint8Array(N * 3), g: new Uint8Array(N), lab: [0, 1, 2, 3].map(() => new Int32Array(N)), root: [] };
  const { g, s, t: tmp } = buf, hist = new Int32Array(256);
  if (edges) { for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (!x || !y || x === w - 1 || y === h - 1) g[i] = 255; else hist[g[i] = Math.min(254, img[i * 4 + 3])]++; } else {
  // leggera sfocatura 1-2-1: toglie il rumore della telecamera e conserva le fessure sottili
  const W3 = 3 * w, E = N * 3;
  for (let y = 0, i = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { const l = x ? k - 4 : k, r = x < w - 1 ? k + 4 : k; tmp[i++] = (img[l] + 2 * img[k] + img[r] + 2) >> 2; tmp[i++] = (img[l + 1] + 2 * img[k + 1] + img[r + 1] + 2) >> 2; tmp[i++] = (img[l + 2] + 2 * img[k + 2] + img[r + 2] + 2) >> 2; }
  for (let i = 0; i < E; i++) s[i] = (tmp[i < W3 ? i : i - W3] + 2 * tmp[i] + tmp[i >= E - W3 ? i : i + W3] + 2) >> 2;
  g.fill(255);
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1, a = i * 3; x < w - 1; x++, i++) {
    let m = 0;
    for (const e3 = a + 3; a < e3; a++) { // bordi e linee scure sottili
      const p = 2 * s[a], r = s[a + 3], l = s[a - 3], d = s[a + W3], u = s[a - W3]; let e = r - l;
      if (e < 0) e = -e; if (e > m) m = e; e = d - u; if (e < 0) e = -e; if (e > m) m = e;
      e = p - r - l; if (e < 0) e = -e; if (e > m) m = e; e = p - d - u; if (e < 0) e = -e; if (e > m) m = e;
    }
    if (m > 254) m = 254; g[i] = m; hist[m]++;
  }
  }
  // soglie proporzionate al rumore dell'immagine
  let med = 0, acc = 0; while (acc < N * 0.5 && med < 255) acc += hist[med++];
  const base = Math.max(2.5, Math.min(12, med)), S = Math.min(w, h), amin = minSide ** 2, amax = (S * 0.33) ** 2, comps = [], blobs = [];
  [1.2, 2, 3.4, 6].forEach((k, layer) => {
    // zone lisce per righe: ogni tratto orizzontale si unisce a quelli che tocca nella riga sopra; momenti in forma chiusa
    const t = Math.max(2.5 + layer * 3, base * k), L = buf.lab[layer], mine = blobs[layer] = [0], up = buf.root[layer] = [0], X0 = [0], X1 = [0], X = [0], Y = [0], XX = [0], YY = [0], XY = [0];
    const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    L.fill(0, 0, N); let p0 = 1, p1 = 1;
    for (let y = 1; y < h - 1; y++) {
      const o = y * w, s0 = up.length; let p = p0;
      for (let x = 1; x < w - 1; x++) {
        if (g[o + x] >= t) continue;
        const a = x; while (g[o + ++x] < t); // il bordo dell'immagine vale 255: si ferma sempre
        const id = up.length, n = x - a, z = x - 1, sx = (a + z) * n / 2; up.push(id); X0.push(a); X1.push(z); mine.push(n); X.push(sx); Y.push(y * n); YY.push(y * y * n); XY.push(y * sx); XX.push((z * (z + 1) * (2 * z + 1) - (a - 1) * a * (2 * a - 1)) / 6);
        for (let q = o + a; q < o + x; q++) L[q] = id;
        while (p < p1 && X1[p] < a) p++;
        for (let q = p; q < p1 && X0[q] <= z; q++) { const A = find(q), B = find(id); if (A < B) up[B] = A; else up[A] = B; }
      }
      p0 = s0; p1 = up.length;
    }
    for (let i = up.length - 1; i > 0; i--) { const r = up[i]; if (r !== i) { mine[r] += mine[i]; X[r] += X[i]; Y[r] += Y[i]; XX[r] += XX[i]; YY[r] += YY[i]; XY[r] += XY[i]; } }
    for (let i = 1; i < up.length; i++) up[i] = up[up[i]];
    for (let id = 1; id < up.length; id++) {
      if (up[id] !== id) continue; const n = mine[id], sx = X[id], sy = Y[id], xx = XX[id], yy = YY[id], xy = XY[id];
      if (n < amin || n > amax) continue;
      const cx = sx / n, cy = sy / n, a = xx / n - cx * cx, b = xy / n - cx * cy, c = yy / n - cy * cy, det = a * c - b * b, tr = a + c;
      if (det <= 0) continue;
      const fill = n / (12 * Math.sqrt(det)), e = Math.sqrt(Math.max(0, tr * tr / 4 - det)), ratio = (tr / 2 + e) / (tr / 2 - e);
      if (fill < 0.8 || fill > 1.14 || ratio > 14) continue;
      const dup = comps.find(z => Math.hypot(z.x - cx, z.y - cy) < Math.sqrt(Math.min(n, z.n)) * 0.25 && n < z.n * 2 && n > z.n / 2);
      if (dup) { if (Math.abs(fill - 1) < Math.abs(dup.fill - 1)) Object.assign(dup, { x: cx, y: cy, n, a, b, c, fill }); continue; }
      comps.push({ x: cx, y: cy, n, a, b, c, fill });
    }
  });
  buf.mine = blobs; const cs = comps.length > 130 ? comps.sort((p, q) => q.n - p.n).slice(0, 130) : comps;
  if (info) info.blobs = cs.map(c => [c.x, c.y]);
  const win = lattices(cs, S).map(b => sample(b, img, w, h, blobs)).filter(Boolean).sort((a, b) => b.val - a.val).slice(0, 30); let best = { v: 0, set: [] };
  // fra tutte le griglie possibili sceglie il gruppo di griglie che non si sovrappongono e spiega meglio l'immagine:
  // così una griglia a cavallo di due facce perde contro le due facce vere
  const clash = win.map(a => win.map(b => a.mid.some(p => b.inside(p)) || b.mid.some(p => a.inside(p))));
  const go = (from, set, v) => { if (v > best.v) best = { v, set }; if (set.length < 3) for (let i = from; i < win.length; i++) if (!set.some(j => clash[i][j])) go(i + 1, [...set, i], v + win[i].val); };
  go(0, [], 0);
  return best.set.map(i => { const { quad, rgb, ok, n, pts, H, rms, pen, sf, sh } = win[i]; return { quad, rgb, ok, n, pts, H, rms, pen, sf, sh }; }).sort((a, b) => b.n - a.n);
}
// Facce senza fessure visibili: caselle vicine dello stesso colore sono una macchia sola (cubo risolto o quasi). Qui la faccia si trova dal contorno.
// Va chiamata subito dopo detect, di cui riusa le macchie. cam {F, cx, cy}: ottica nei pixel di img, serve a scartare i riquadri che non possono essere quadrati veri
const area2 = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0) / 2;
function hull(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = l => { const o = []; for (const p of l) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
  return [...half(pts), ...half([...pts].reverse())];
}
// quadrilatero che avvolge il contorno: toglie un lato alla volta, quello che prolungando i vicini aggiunge meno area. Un angolo di altro colore o smussato non conta
function wrap4(poly) {
  const p = poly.slice(); while (p.length > 4) {
    let b = null; for (let i = 0; i < p.length; i++) {
      const n = p.length, a = p[(i + n - 1) % n], c = p[i], d = p[(i + 1) % n], e = p[(i + 2) % n], ux = c[0] - a[0], uy = c[1] - a[1], vx = d[0] - e[0], vy = d[1] - e[1], k = ux * vy - uy * vx; if (k >= -1e-9) continue;
      const t = ((e[0] - a[0]) * vy - (e[1] - a[1]) * vx) / k, x = [a[0] + ux * t, a[1] + uy * t], add = Math.abs((d[0] - c[0]) * (x[1] - c[1]) - (d[1] - c[1]) * (x[0] - c[0])) / 2; if (t < 1 || (b && add >= b.add)) continue; b = { i, x, add };
    }
    if (!b) return null; const j = (b.i + 1) % p.length; p[b.i] = b.x; p.splice(j, 1);
  }
  return p.length === 4 ? p : null;
}
function outline(img, w, h, cam, minSide = 5, have = []) { // have: facce già trovate, da non ripetere
  const N = w * h, out = [], seen = [];
  for (const l of [1, 2, 3, 0]) { if (out.some(f => f.val > 9.7)) break; // già trovata bene
    const L = buf.lab[l], up = buf.root[l], box = new Map(); // estremi di ogni macchia, riga per riga
    const big = []; buf.mine[l].forEach((n, id) => { if (id && up[id] === id && n > minSide * minSide * 0.8 && n < N * 0.6) big.push([id, n]); });
    big.sort((a, b) => b[1] - a[1]).slice(0, 40).forEach(([id, n]) => box.set(id, { id, n, pts: [], edge: 0 }));
    for (let y = 1; y < h - 1; y++) { let last = 0; for (let x = 1; x < w - 1; x++) { const q = L[y * w + x]; if (q === last) continue; const end = last && box.get(up[last]); if (end) end.b = x - 1; last = q; const o = q && box.get(up[q]); if (o) { if (o.y !== y) { if (o.y) o.pts.push([o.a, o.y], [o.b, o.y]); o.y = y; o.a = x; if (x < 3 || y < 3 || y > h - 4) o.edge++; } o.b = x; } } const end = last && box.get(up[last]); if (end) { end.b = w - 2; end.edge++; } }
    for (const o of box.values()) if (o.y) o.pts.push([o.a, o.y], [o.b, o.y]);
    const bl = []; for (const o of box.values()) { if (o.edge > 2) continue; o.hull = hull(o.pts); if (o.hull.length < 3) continue; o.area = area2(o.hull); o.c = o.hull.reduce((s, p) => [s[0] + p[0] / o.hull.length, s[1] + p[1] / o.hull.length], [0, 0]); bl.push(o); } bl.length = Math.min(bl.length, 24);
    const tried = new Set(), test = set => {
      const key = set.map(o => o.id).sort((a, b) => a - b).join(); if (tried.has(key)) return; tried.add(key);
      const n = set.reduce((s, o) => s + o.n, 0), H = set.length > 1 ? hull(set.flatMap(o => o.hull)) : set[0].hull, A = area2(H); if (n < A * 0.66 || A < minSide * minSide * 8) return;
      const q = wrap4(H); if (!q || area2(q) > A * 1.3) return; const f = face(img, w, h, q, cam); if (f && !seen.some(s => Math.hypot(s[0] - f.mid[0], s[1] - f.mid[1]) < 3 && s[2] >= f.val)) { seen.push([...f.mid, f.val]); out.push(f); }
    };
    // una macchia, poi i gruppi di macchie vicine che insieme riempiono un riquadro
    for (const o of bl) { let set = [o]; test(set); const r = Math.sqrt(o.area), near = bl.filter(q => q !== o && Math.hypot(q.c[0] - o.c[0], q.c[1] - o.c[1]) < r * 2.2 + Math.sqrt(q.area) * 0.8).sort((p, q) => Math.hypot(p.c[0] - o.c[0], p.c[1] - o.c[1]) - Math.hypot(q.c[0] - o.c[0], q.c[1] - o.c[1])).slice(0, 8);
      for (const a of near) { test([o, a]); for (const b of near) if (b.id > a.id) test([o, a, b]); }
      for (let k = 0; k < 7; k++) { let best = null; for (const q of near) { if (set.includes(q)) continue; const s = [...set, q], H = hull(s.flatMap(z => z.hull)), fill = s.reduce((t, z) => t + z.n, 0) / area2(H); if (!best || fill > best.fill) best = { q, fill }; } if (!best || best.fill < 0.6) break; set = [...set, best.q]; test(set); } }
  }
  out.sort((a, b) => b.val - a.val); const centre = q => q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]), got = have.map(f => ({ quad: f.quad, mid: centre(f.quad) })), old = got.length; for (const f of out) if (got.length < 3 && !got.some(g => inQuad(g.quad, f.mid) || inQuad(f.quad, g.mid))) got.push(f);
  return got.slice(old);
}
// quanto il riquadro si scosta da un quadrato vero visto in prospettiva, rispetto al suo lato
const skew = (quad, cam) => { const P = pose(quad, cam.F, cam.cx, cam.cy), per = quad.reduce((s, p, i) => s + Math.hypot(p[0] - quad[(i + 1) % 4][0], p[1] - quad[(i + 1) % 4][1]), 0) / 4; return P ? Math.sqrt(Math.min(...P.map(p => p.e)) / 4) / per : 1; };
const inQuad = (q, p) => q.every((a, i) => { const b = q[(i + 1) % 4]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0; });
// il riquadro è una faccia del cubo? Deve essere un quadrato visto in prospettiva, con nove caselle a tinta unita e, dove quattro caselle uguali si toccano, il puntino scuro
function face(img, w, h, q, cam) {
  const c = q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]), per = q.reduce((s, p, i) => s + Math.hypot(p[0] - q[(i + 1) % 4][0], p[1] - q[(i + 1) % 4][1]), 0) / 4, k = 1 + 2.6 / per; q = q.map(p => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]); // le macchie finiscono poco prima del bordo vero
  const lens = q.map((p, i) => Math.hypot(p[0] - q[(i + 1) % 4][0], p[1] - q[(i + 1) % 4][1])); if (Math.min(...lens) < 12 || Math.min(...lens) < Math.max(...lens) * 0.3) return null;
  let s0 = 0; for (let i = 1; i < 4; i++) if (q[i][0] + q[i][1] < q[s0][0] + q[s0][1]) s0 = i; const quad = [0, 1, 2, 3].map(i => q[(s0 + i) % 4]);
  const H = fitH(PL.map(([u, v], i) => ({ u, v, x: quad[i][0], y: quad[i][1] })), 1e-9); if (!H) return null;
  const rgb = [], ok = [], labs9 = []; let n = 0;
  for (let r = -1; r < 2; r++) for (let u = -1; u < 2; u++) {
    const a = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const [x, y] = project(H, u + i * 0.15, r + j * 0.15), X = Math.round(x), Y = Math.round(y); if (X < 0 || Y < 0 || X >= w || Y >= h) return null; const o = (Y * w + X) * 4; a.push([img[o], img[o + 1], img[o + 2]]); }
    const m = [0, 1, 2].map(j => a.map(p => p[j]).sort((x, y) => x - y)[a.length >> 1]), top = Math.max(...m, 30), same = a.filter(p => Math.max(Math.abs(p[0] - m[0]), Math.abs(p[1] - m[1]), Math.abs(p[2] - m[2])) < top * 0.17).length, L = lab(cam.lamp ? m.map((v, j) => v / cam.lamp[j]) : m), good = same >= 21 && !(cam.lamp && unclear(L, REFLAB)); rgb.push(m); labs9.push(L); ok.push(good); if (good) n++; if (rgb.length - n > 1) return null; // prima i colori, che costano poco, poi la posa
  }
  if (n < 8 || !ok[4]) return null;
  const P = pose(quad, cam.F, cam.cx, cam.cy); if (!P) return null; const e = Math.sqrt(Math.min(...P.map(p => p.e)) / 4) / per; if (!(e < 0.022)) return null; const z = P[0].t[2]; if (z < 7 || z > 48) return null;
  let dots = 0, seen = 0, step = 0; for (const [r, u] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
    const ids = [r * 3 + u, r * 3 + u + 1, r * 3 + u + 3, r * 3 + u + 4]; if (ids.some(i => dist(labs9[i], labs9[ids[0]]) > 7)) { step++; continue; }
    const [x, y] = project(H, u - 0.5, r - 0.5), X = Math.round(x), Y = Math.round(y), lum = o => img[o] + img[o + 1] + img[o + 2]; let low = 1e9; const R = per > 60 ? 2 : 1; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) low = Math.min(low, lum(((Y + j) * w + X + i) * 4));
    const ref = ids.reduce((s, i) => s + rgb[i][0] + rgb[i][1] + rgb[i][2], 0) / 4; seen++; dots += Math.min(1, Math.max(0, 1 - low / ref) / 0.1); }
  if (seen && dots / seen < (step ? 0.5 : 0.75)) return null;
  return { quad, rgb, ok, n, pts: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const [x, y] = project(H, u, v); return { u, v, x, y }; }), H, rms: e, pen: 0, sf: 0, sh: 0, mid: c, val: n + dots / 4 + step / 4 - e * 30 };
}
// griglie 3x3 fra le macchie trovate, le migliori prima. Due o più caselle vicine dello stesso colore possono formare una macchia sola.
function lattices(cs, S) {
  const all = new Map(); cs.forEach((q, i) => { q.id = i; });
  for (const o of cs) {
    const nb = [];
    for (const q of cs) {
      if (q === o || q.n > o.n * 3 || q.n < o.n / 2.4) continue;
      const x = q.x - o.x, y = q.y - o.y, d = Math.hypot(x, y);
      if (q.n < o.n * 2.2 && d < Math.sqrt(o.n) * 3.6) nb.push({ x, y, d }, { x: -x, y: -y, d });
      if (q.n > o.n * 1.6 && d < Math.sqrt(o.n) * 5) nb.push({ x: x / 1.5, y: y / 1.5, d: d / 1.5 }, { x: -x / 1.5, y: -y / 1.5, d: d / 1.5 });
    }
    nb.sort((p, q) => p.d - q.d); nb.length = Math.min(nb.length, 20);
    for (const A of nb) for (const B of nb) {
      const cr = A.x * B.y - A.y * B.x;
      if (A === B || cr <= 0) continue;            // orientamento destro: mai specchiato
      if (A.x < 0 || Math.abs(A.y) > A.x * 1.02) continue; // A è la direzione "destra"
      const fr = o.n / cr; if (fr < 0.28 || fr > 1.08) continue;
      // la forma della casella deve seguire la griglia
      const k = fr / 12, shape = (p, q, z) => { const P = p * p * z.n / (p * q * cr) / 12, Q = q * q * z.n / (p * q * cr) / 12, ea = A.x * A.x * P + B.x * B.x * Q, eb = A.x * A.y * P + B.x * B.y * Q, ec = A.y * A.y * P + B.y * B.y * Q; return Math.hypot(ea - z.a, 1.4 * (eb - z.b), ec - z.c) / (ea + ec); };
      if (shape(1, 1, o) > 0.3) continue;
      const hit = new Map(); let half = 0;
      for (const q of cs) {
        const dx = q.x - o.x, dy = q.y - o.y, m = (dx * B.y - dy * B.x) / cr, n = (A.x * dy - A.y * dx) / cr;
        if (Math.abs(m) > 2.4 || Math.abs(n) > 2.4) continue;
        const rel = q.n / o.n;
        if (rel > 0.45 && rel < 1.7 && Math.abs(m) < 1.8 && Math.abs(n) < 1.8 && Math.abs(Math.abs(m - Math.round(m)) - 0.5) < 0.12 && Math.abs(Math.abs(n - Math.round(n)) - 0.5) < 0.12) half++;
        for (let p = 1; p < 4; p++) for (let r = 1; r < 4; r++) { // blocco di p x r caselle
          if (p * r > 6 || rel < p * r * 0.42 || rel > p * r * 2.1) continue;
          const m0 = m - (p - 1) / 2, n0 = n - (r - 1) / 2, mi = Math.round(m0), ni = Math.round(n0), e = Math.hypot(m0 - mi, n0 - ni);
          if (e > 0.13 + 0.07 * Math.max(Math.abs(m), Math.abs(n))) continue;
          const sh = shape(p, r, q); if (sh > 0.36) continue;
          for (let i = 0; i < p; i++) for (let j = 0; j < r; j++) { const kk = (mi + i) * 10 + ni + j, c = e + sh + (p * r - 1) * 0.05, z = hit.get(kk); if (!z || z.cost > c) hit.set(kk, { q, e, sh, cost: c, m: mi + i, n: ni + j, cm: m, cn: n, block: [mi, ni, p, r] }); }
        }
      }
      if (hit.size < 5 || half > 1) continue; // half: griglia diagonale, non quella vera
      const list = [...hit.values()];
      for (let m0 = -2; m0 <= 0; m0++) for (let n0 = -2; n0 <= 0; n0++) {
        const c = list.filter(z => z.block[0] >= m0 && z.block[0] + z.block[2] <= m0 + 3 && z.block[1] >= n0 && z.block[1] + z.block[3] <= n0 + 3);
        if (c.length < 5 || !c.some(z => z.m === m0) || !c.some(z => z.m === m0 + 2) || !c.some(z => z.n === n0) || !c.some(z => z.n === n0 + 2)) continue;
        const pen = c.reduce((s, z) => s + z.e * 3 + z.sh * 4, 0) / c.length, key2 = c.map(z => z.q.id * 100 + (z.m - m0) * 10 + z.n - n0).sort((a, b) => a - b).join();
        if (all.get(key2)?.pen <= pen) continue;
        const pts = new Map(); for (const z of c) pts.set(z.q.id, { u: z.cm - m0 - 1, v: z.cn - n0 - 1, U: z.block[0] + (z.block[2] - 1) / 2 - m0 - 1, V: z.block[1] + (z.block[3] - 1) / 2 - n0 - 1, q: z.q, p: z.block[2], r: z.block[3] });
        if (pts.size < 4) continue;
        all.set(key2, { pen, n: c.length, cells: c.map(z => (z.n - n0) * 3 + z.m - m0), pts: [...pts.values()].map(z => ({ u: z.U, v: z.V, x: z.q.x, y: z.q.y, z })) });
      }
    }
  }
  return [...all.values()].sort((a, b) => b.n - b.pen - a.n + a.pen).slice(0, 60);
}
const LIM = [0.7, 0.06];
function sample(best, img, w, h, blobs) {
  const H = fitH(best.pts); if (!H) return null;
  let err = 0; for (const p of best.pts) { const q = project(H, p.u, p.v); err += (q[0] - p.x) ** 2 + (q[1] - p.y) ** 2; }
  const cell = Math.min(Math.hypot(H[0], H[3]), Math.hypot(H[1], H[4])), rms = Math.sqrt(err / best.pts.length);
  if (rms > Math.max(LIM[0], cell * LIM[1])) return null; // una faccia vera è piana
  // forma e grandezza di ogni casella rispetto a quelle previste dalla prospettiva: a cavallo di uno spigolo non tornano
  const fit = best.pts.map(({ u, v, z: { q, p, r } }) => {
    const c = project(H, u, v), a = project(H, u + 0.5, v), a2 = project(H, u - 0.5, v), b = project(H, u, v + 0.5), b2 = project(H, u, v - 0.5), ax = (a[0] - a2[0]) * p, ay = (a[1] - a2[1]) * p, bx = (b[0] - b2[0]) * r, by = (b[1] - b2[1]) * r;
    const f = q.n / Math.abs(ax * by - ay * bx), k = f / 12, xx = (ax * ax + bx * bx) * k, xy = (ax * ay + bx * by) * k, yy = (ay * ay + by * by) * k; return { f, sh: Math.hypot(xx - q.a, 1.4 * (xy - q.b), yy - q.c) / (xx + yy) };
  });
  const mf = fit.reduce((s, x) => s + Math.log(x.f), 0) / fit.length, sf = Math.sqrt(fit.reduce((s, x) => s + (Math.log(x.f) - mf) ** 2, 0) / fit.length), sh = fit.reduce((s, x) => s + x.sh, 0) / fit.length;
  if (sh > 0.15 || Math.max(Math.abs(H[6]), Math.abs(H[7])) > 0.1) return null;
  const quad = [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]].map(([u, v]) => project(H, u, v)), side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  if (quad.some((q, i) => side(q, quad[(i + 1) % 4], quad[(i + 2) % 4]) <= 0)) return null;
  const inside = p => quad.every((q, i) => side(q, quad[(i + 1) % 4], p) > 0), area = Math.abs(H[0] * H[4] - H[1] * H[3]);
  const rgb = [], ok = [], mid = [], vote = blobs.map(() => []);
  for (let r = -1; r < 2; r++) for (let c = -1; c < 2; c++) {
    const ch = [[], [], []], count = blobs.map(() => new Map()); mid.push(project(H, c, r));
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
      const [x, y] = project(H, c + a * 0.085, r + b * 0.085), X = Math.round(x), Y = Math.round(y);
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const j = Y * w + X, i = j * 4; for (let q = 0; q < 3; q++) ch[q].push(img[i + q]);
      blobs.forEach((_, l) => { const id = buf.root[l][buf.lab[l][j]]; if (id) count[l].set(id, (count[l].get(id) || 0) + 1); });
    }
    if (ch[0].length < 20) return null;
    rgb.push(ch.map(l => l.sort((p, q) => p - q)[l.length >> 1])); ok.push(best.cells.includes(rgb.length - 1));
    count.forEach((m, l) => { let id = 0, n = 0; for (const [k, v] of m) if (v > n) { n = v; id = k; } vote[l].push(n > ch[0].length * 0.7 ? id : 0); });
  }
  // caselle fuse in macchie irregolari: valgono se la macchia sta tutta dentro la faccia
  let soft = 0;
  for (let i = 0; i < 9; i++) if (!ok[i]) for (let l = 0; l < blobs.length; l++) {
    const id = vote[l][i]; const k = vote[l].filter(v => v === id).length; if (!id || k < 2) continue; const rel = blobs[l][id] / (k * area);
    if (rel > 0.35 && rel < 1.06) { ok[i] = true; soft++; break; }
  }
  const n = ok.filter(Boolean).length; if (n < 6) return null;
  return { quad, rgb, ok, n, H, rms: rms / cell, pen: best.pen, sf, sh, pts: best.pts.map(({ u, v, x, y }) => ({ u, v, x, y })), mid, inside, val: [2.5, 5, 7.5, 10][n - 6] - best.pen - soft * 0.3 - rms / cell * 4 - Math.max(0, sh - 0.05) * 25 };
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
// ---- lati di sbieco ----
// Assi (u, v, n) del lato s (0 destra, 1 sotto, 2 sinistra, 3 sopra) di una faccia con assi u, v, n.
const sideAxes = (u, v, n, s) => s === 0 ? [mul(n, -1), v, u] : s === 1 ? [u, mul(n, -1), v] : s === 2 ? [n, v, mul(u, -1)] : [u, n, mul(v, -1)];
// SIDE[f][k][s] = [g, h]: se vedo f ruotata di k, sul lato s c'è g ruotata di h
const SIDE = Object.fromEntries([...FACES].map(f => [f, [0, 1, 2, 3].map(k => [0, 1, 2, 3].map(s => { const [u, v] = AXES[f][k], [a, b, n] = sideAxes(u, v, FR[f].n, s), g = [...FACES].find(x => dot(FR[x].n, n) > 0.5); return [g, AXES[g].findIndex(([x, y]) => dot(x, a) > 0.5 && dot(y, b) > 0.5)]; }))]));
// Dalla posa della faccia trovata calcola dove stanno i lati visibili e ne legge i colori, anche se troppo di sbieco per trovarli da soli.
// at(x, y) -> [r, g, b] o null fuori dalla zona. Restituisce per ognuna delle due pose possibili una lista di lati {s, rgb, ok}.
function sides(quad, F, cx, cy, at) {
  return (pose(quad, F, cx, cy) || []).map(P => {
    const n = norm(cross(P.r2, P.r1)), out = []; // verso chi guarda
    for (let s = 0; s < 4; s++) {
      const [u, v, m] = sideAxes(P.r1, P.r2, n, s), c = add(add(P.t, m, 1.5), n, -1.5), tilt = -dot(norm(c), m); if (tilt < 0.17) continue;
      const rgb = [], ok = [];
      for (let r = -1; r < 2; r++) for (let q = -1; q < 2; q++) {
        const a = []; for (const [i, j] of [[0, 0], [-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) { const p = add(add(c, u, q + i), v, r + j), x = at(F * p[0] / p[2] + cx, F * p[1] / p[2] + cy); if (x) a.push(x); }
        const med = [0, 1, 2].map(z => a.map(x => x[z]).sort((x, y) => x - y)[a.length >> 1] || 0), top = Math.max(...med, 30);
        rgb.push(med); ok.push(a.length === 5 && a.filter(x => Math.max(Math.abs(x[0] - med[0]), Math.abs(x[1] - med[1]), Math.abs(x[2] - med[2])) < top * 0.28).length >= 4);
      }
      if (ok.filter(Boolean).length > 2) out.push({ s, rgb, ok, tilt });
    }
    return out;
  });
}
// Che cubo è: guarda le fessure fra caselle vicine della faccia. Restituisce [quanto sono scure rispetto alle caselle (0 nere, 1 invisibili), quota di fessure bianche], o null
function seams(f, img, w, h) {
  const H = fitH(PL.map(([u, v], i) => ({ u, v, x: f.quad[i][0], y: f.quad[i][1] })), 1e-9); if (!H) return null; const dark = []; let white = 0, vivid = 0;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) for (const turn of [0, 1]) {
    const a = turn ? c * 3 + r : r * 3 + c, b = turn ? a + 3 : a + 1; if (!f.ok[a] || !f.ok[b]) continue; const A = f.rgb[a], B = f.rgb[b], top = Math.min(Math.max(...A), Math.max(...B)); let low = 1e9, pale = 0;
    for (const d of [-0.1, -0.05, 0, 0.05, 0.1]) { const [x, y] = turn ? project(H, r - 1, c - 0.5 + d) : project(H, c - 0.5 + d, r - 1), X = Math.round(x), Y = Math.round(y); if (X < 0 || Y < 0 || X >= w || Y >= h) return null; const i = (Y * w + X) * 4, p = [img[i], img[i + 1], img[i + 2]], m = Math.max(...p); low = Math.min(low, m); if (m > 0.9 * top && Math.min(...p) > 0.68 * m) pale = 1; }
    dark.push(Math.min(1, low / top)); if (Math.min(...A) < 0.45 * Math.max(...A) && Math.min(...B) < 0.45 * Math.max(...B)) { vivid++; white += pale; } }
  if (dark.length < 6) return null; dark.sort((x, y) => x - y); return [dark[dark.length >> 1], vivid > 3 ? white / vivid : 0];
}
const visibleFrom = (a, b, f) => { const l = VIEW[f][0].map(i => b[i]); return match(a, l, l.map(() => true), f).miss > 1; };

root.Cubo = { LIM, FACES, FR, CELLS, REF, SOLVED, MOVES, VIEW, AXES, apply, turns, makeMove, inLayer, check, resolveRolls, assemble, classify, detect, outline, skew, seams, dist, pose, cubePose, solveCube, lab, nearest, unclear, REFLAB, guessLight, match, visibleFrom, SIDE, sides, sideAxes, add, mul, dot, cross, norm, rotAbout };
})(typeof self !== 'undefined' ? self : globalThis);
