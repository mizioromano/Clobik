// Telecamera finta per le prove senza browser: cubo senza bordi neri con uno strato a qualsiasi angolo, dita, luce e rumore.
const C = globalThis.Cubo; const { dot, add, mul, norm } = C;
const PAL = { U: [225, 195, 168], R: [226, 4, 10], F: [75, 170, 52], D: [240, 218, 2], L: [250, 82, 1], B: [47, 108, 155] };
// LUCE=1.15,1,0.6: luce artificiale calda (guadagni di rosso, verde, blu); DERIVA=0.1: il bilanciamento del bianco della telecamera oscilla
const LUCE = (process.env.LUCE || '1,1,1').split(',').map(Number), DERIVA = +(process.env.DERIVA || 0); let scatti = 0;
const BORDI = process.env.CUBO; const VERO = !process.env.FESSURE; // FESSURE=1: fessure scure fra tutte le caselle, come nelle prove fino alla v16
// sfondo: muro chiaro, mobile, cornice rossa e porta bianca, a tinta unita come in una stanza vera. FESSURE=1: il vecchio sfondo a onde
const muro = (X, Y) => !VERO ? [118 + 30 * Math.sin(X / 37), 104 + 24 * Math.sin(Y / 29), 90] : Y > 1000 ? [120, 72, 50] : X > 900 ? [14, 66, 80] : X > 120 && X < 330 ? (X < 140 || X > 310 || Y < 200 ? [200, 185, 165] : [175, 160, 142]) : X > 560 && X < 660 && Y > 260 && Y < 360 ? [150, 12, 14] : [150 - Y / 40, 138 - Y / 40, 120 - Y / 40];
const T3 = m => [0, 1, 2].map(i => m.map(r => r[i])), mv = (m, v) => m.map(r => dot(r, v));
// P: posa {m,t} in telecamera; layer {f, ang}; hands: [{p (coord. cubo), r}] ; roi e dimensioni in pixel
function shoot({ P, state, layer, hands = [], light = [0.3, -0.8, -0.5], esp = 0.7, noise = 5, F, cx, cy, roi, w, h, R }) {
  const px = new Uint8Array(w * h * 4), im = new Float32Array(w * h * 3), inv = T3(P.m), eye = mv(inv, mul(P.t, -1)), L = norm(mv(inv, light)), n0 = layer && C.FR[layer.f].n;
  const fase = Math.sin(++scatti / 90) * DERIVA, tinta = [LUCE[0] * (1 + fase), LUCE[1], LUCE[2] * (1 - fase)];
  const back = v => layer ? C.rotAbout(v, n0, -layer.ang) : v, sg = v => v < 0 ? -1 : 1;
  // scatola fra lo e hi: prima intersezione
  const box = (o, d, lo, hi) => { let a = 0.01, b = 1e9, ax = -1; for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return null; continue; } let x = (lo[i] - o[i]) / d[i], y = (hi[i] - o[i]) / d[i]; if (x > y) [x, y] = [y, x]; if (x > a) { a = x; ax = i; } b = Math.min(b, y); } return a < b && ax >= 0 ? { t: a, ax } : null; };
  const AT = new Map(C.CELLS.map((c, i) => [c.p.map(x => Math.round(x * 2)).join(), i]));
  const parts = !layer ? [[false, [-1.5, -1.5, -1.5], [1.5, 1.5, 1.5]]] : [0, 1].map(t => { const lo = [-1.5, -1.5, -1.5], hi = [1.5, 1.5, 1.5], a = n0.findIndex(x => x), s = n0[a]; if (t) (s > 0 ? lo : hi)[a] = 0.5 * s; else (s > 0 ? hi : lo)[a] = 0.5 * s; return [!!t, lo, hi]; });
  const eyeT = back(eye);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = (x + 0.5) * roi.w / w + roi.x, Y = (y + 0.5) * roi.h / h + roi.y, d = mv(inv, norm([(X - cx) / F, (Y - cy) / F, 1])); let best = 1e9, c = muro(X, Y);
    for (const [t, lo, hi] of parts) {
      const o = t ? eyeT : eye, e = t ? back(d) : d, k = box(o, e, lo, hi); if (!k || k.t >= best) continue; best = k.t; const q = add(o, e, k.t), n = [0, 0, 0]; n[k.ax] = -sg(e[k.ax]);
      if (Math.abs(Math.abs(q[k.ax]) - 1.5) > 1e-3) { c = [12, 12, 13]; continue; } // taglio interno
      const p = q.map((v, i) => i === k.ax ? 3 * n[i] : 2 * Math.max(-1, Math.min(1, Math.round(v)))), i = AT.get(p.map(Math.round).join()), nn = t ? C.rotAbout(n, n0, layer.ang) : n, g = 0.55 + 0.5 * Math.max(0, -dot(nn, L));
      const ds = q.map((v, j) => j === k.ax ? 0 : Math.abs(v - Math.round(v))), ed = Math.max(...ds); let dark = 1, body = null;
      if (BORDI) { if (ed > 0.42) body = BORDI === 'bianco' ? [225, 222, 215] : [16, 16, 17]; } // cubo classico con gli adesivi: CUBO=nero o CUBO=bianco
      else if (VERO) { // come nella foto del cubo vero: fra caselle uguali non si vede la fessura, solo un puntino scuro dove si incontrano quattro angoli
        const a = (k.ax + 1) % 3, b = (k.ax + 2) % 3, x = 0.5 - ds[a], y = 0.5 - ds[b], in4 = Math.abs(q[a]) < 1 && Math.abs(q[b]) < 1; dark = in4 && Math.hypot(x, y) < 0.1 ? 0.6 : ed > 0.48 && Math.abs(q[ds[a] > ds[b] ? a : b]) < 1 ? 0.97 : 1;
      } else if (ed > 0.46) dark = 0.5; // fessura fra le caselle
      c = (body || PAL[state[i]]).map(v => v * g * dark);
    }
    for (const a of hands) { const o = add(eye, a.p, -1), b = dot(o, d), q = b * b - dot(o, o) + a.r * a.r; if (q > 0) { const t = -b - Math.sqrt(q); if (t > 0 && t < best) { best = t; const s = 0.6 + 0.4 * Math.sqrt(q) / a.r; c = [200 * s, 95 * s, 70 * s]; } } }
    for (let j = 0; j < 3; j++) im[(y * w + x) * 3 + j] = c[j] * tinta[j] * esp + (R() + R() - 1) * noise * 2;
  }
  // sfocatura 1-2-1 e bordi, come nella scheda grafica
  const at = (a, x, y, j) => a[(Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) * 3 + j], bl = new Float32Array(im.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let j = 0; j < 3; j++) { let s = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) s += at(im, x + a, y + b, j) * (2 - Math.abs(a)) * (2 - Math.abs(b)); bl[(y * w + x) * 3 + j] = Math.max(0, Math.min(255, s / 16)); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let j = 0; j < 3; j++) { const c = at(bl, x, y, j), a = at(bl, x + 1, y, j), b = at(bl, x - 1, y, j), e = at(bl, x, y + 1, j), f = at(bl, x, y - 1, j); m = Math.max(m, Math.abs(a - b), Math.abs(e - f), Math.abs(2 * c - a - b), Math.abs(2 * c - e - f)); px[(y * w + x) * 4 + j] = c; } px[(y * w + x) * 4 + 3] = Math.min(254, m); }
  return px;
}
module.exports = { shoot, PAL };
