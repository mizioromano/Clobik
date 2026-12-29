// Disegno 3D su canvas 2D: cubo virtuale e frecce AR. Posa = {m: 3x3, t}, camera = {f, cx, cy}.
(function (root) {
'use strict';
const C = root.Cubo, { FR, FACES, CELLS, add, mul, dot, cross, norm, rotAbout } = C;
const HEX = { U: '#f7f7f5', R: '#c8102e', F: '#00a651', D: '#ffd500', L: '#ff6a13', B: '#0057b8' };
const toCam = (P, p) => [0, 1, 2].map(i => P.m[i][0] * p[0] + P.m[i][1] * p[1] + P.m[i][2] * p[2] + P.t[i]);
const eyeOf = P => [0, 1, 2].map(j => -(P.m[0][j] * P.t[0] + P.m[1][j] * P.t[1] + P.m[2][j] * P.t[2]));
const proj = (c, X) => [c.f * X[0] / X[2] + c.cx, c.f * X[1] / X[2] + c.cy];
function poly(g, P, cam, pts) { g.beginPath(); pts.forEach((p, i) => { const q = proj(cam, toCam(P, p)); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); }
const sq = (p, u, v, s) => [add(add(p, u, -s), v, -s), add(add(p, u, s), v, -s), add(add(p, u, s), v, s), add(add(p, u, -s), v, s)];

// layer: {f, ang} strato in rotazione. colors: 54 lettere.
function cube(g, P, cam, colors, layer, pal = HEX, tinted = false) { // tinted: plastica colorata, senza bordi neri
  const eye = eyeOf(P);
  const drawSet = (set, turn) => {
    const T = p => turn ? rotAbout(p, FR[turn.f].n, turn.ang) : p;
    if (turn || layer) { // tappi neri del taglio
      const n = FR[layer.f].n, u = FR[layer.f].u, v = FR[layer.f].v, dir = turn ? -1 : 1, c = mul(n, 0.5);
      if ((dot(eye, n) - 0.5) * dir > 0) { g.fillStyle = '#0b0b0d'; poly(g, P, cam, sq(c, u, v, 1.5).map(T)); g.fill(); }
    }
    for (const i of set) {
      const c = CELLS[i], p = T(c.p), n = T(c.n), u = T(c.u), v = T(c.v), d = add(eye, p, -1);
      if (dot(d, n) <= 0) continue;
      const sh = 0.72 + 0.28 * Math.max(0, dot(norm(d), n));
      const h = pal[colors[i]] || '#555555', col = `rgb(${[1, 3, 5].map(q => Math.round(parseInt(h.slice(q, q + 2), 16) * sh))})`;
      g.fillStyle = tinted ? `rgb(${[1, 3, 5].map(q => Math.round(parseInt(h.slice(q, q + 2), 16) * sh * 0.4))})` : '#0b0b0d'; poly(g, P, cam, sq(p, u, v, 0.505)); g.fill();
      g.fillStyle = col; g.strokeStyle = col; g.lineJoin = 'round';
      const z = toCam(P, p)[2]; g.lineWidth = cam.f / z * 0.12; poly(g, P, cam, sq(p, u, v, tinted ? 0.41 : 0.37)); g.fill(); g.stroke();
    }
  };
  const all = CELLS.map((_, i) => i);
  if (!layer) return drawSet(all, null);
  const a = all.filter(i => C.inLayer(CELLS[i], layer.f)), b = all.filter(i => !C.inLayer(CELLS[i], layer.f));
  if (dot(eye, FR[layer.f].n) > 0.5) { drawSet(b, null); drawSet(a, layer); } else { drawSet(a, layer); drawSet(b, null); }
}

// il segmento occhio-punto attraversa il cubo?
function hidden(eye, p) {
  let a = 0, b = 0.999; const d = add(p, eye, -1);
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (Math.abs(eye[i]) > 1.5) return false; continue; }
    let x = (-1.5 - eye[i]) / d[i], y = (1.5 - eye[i]) / d[i]; if (x > y) [x, y] = [y, x];
    a = Math.max(a, x); b = Math.min(b, y);
  }
  return a < b;
}

// anello di frecce attorno allo strato da girare
function arrows(g, P, cam, move, time, color = '#ff4fd8') {
  const f = move[0], q = C.turns(move), dir = q === 3 ? 1 : -1, n = FR[f].n, e1 = FR[f].u, e2 = cross(n, e1), eye = eyeOf(P);
  const face = dot(norm(add(eye, mul(n, 1), -1)), n), radial = Math.abs(face) > 0.75;
  const at = (th, w) => {
    const c = Math.cos(th), s = Math.sin(th), r = 1.74 / Math.pow(Math.abs(c) ** 8 + Math.abs(s) ** 8, 1 / 8);
    const R = radial ? r + 0.28 + w : r, h = radial ? 1 : 1 + w;
    return add(add(mul(n, h), e1, R * c), e2, R * s);
  };
  const quads = [], count = 4, span = Math.PI / 2 * 0.8, steps = 18;
  const phase = (time / (q === 2 ? 900 : 1500) % 1) * Math.PI / 2;
  const width = x => x < 0.6 ? 0.17 : 0.42 * (1 - x) / 0.4;
  for (let k = 0; k < count; k++) for (let i = 0; i < steps; i++) {
    const x0 = i / steps, x1 = (i + 1) / steps, th = x => dir * (k * Math.PI / 2 + phase + x * span), a = th(x0), b = th(x1), w0 = width(x0 + 1e-6), w1 = width(x1);
    const pts = [at(a, -w0), at(a, w0), at(b, w1), at(b, -w1)], mid = at((a + b) / 2, 0);
    quads.push({ pts, h: hidden(eye, mid), z: toCam(P, mid)[2] });
  }
  quads.sort((a, b) => b.z - a.z);
  const cell = cam.f / P.t[2];
  for (const pass of [0, 1]) for (const s of quads) {
    if (s.h) continue;
    g.fillStyle = g.strokeStyle = pass ? color : '#fff'; g.lineWidth = pass ? 1 : Math.max(3, cell * 0.11); g.lineJoin = 'round';
    poly(g, P, cam, s.pts); g.fill(); g.stroke();
  }
  // contorno dello strato
  g.strokeStyle = color; g.lineWidth = Math.max(2, cell * 0.05);
  for (const h of ['U', 'R', 'F', 'D', 'L', 'B']) {
    const m = FR[h].n; if (dot(add(eye, mul(m, 1.5), -1), m) <= 0) continue;
    const c = dot(m, n); if (c < -0.5) continue;
    if (c > 0.5) poly(g, P, cam, sq(mul(m, 1.5), FR[h].u, FR[h].v, 1.5));
    else { const u = cross(m, n), o = add(mul(m, 1.5), n, 1); poly(g, P, cam, [add(add(o, u, -1.5), n, -0.5), add(add(o, u, 1.5), n, -0.5), add(add(o, u, 1.5), n, 0.5), add(add(o, u, -1.5), n, 0.5)]); }
    g.stroke();
  }
}
// posa da angoli: guarda la faccia f (rotazione k) con imbardata e beccheggio in gradi
function look(f, k, yaw, pitch, z, x = 0, y = 0, roll = 0) {
  const d = Math.PI / 180, rot = v => rotAbout(rotAbout(rotAbout(v, [0, 1, 0], yaw * d), [1, 0, 0], pitch * d), [0, 0, 1], roll * d);
  const r1 = rot([1, 0, 0]), r2 = rot([0, 1, 0]), r3 = rot([0, 0, 1]);
  const P = C.cubePose({ r1, r2, r3, t: [0, 0, 0] }, f, k); P.t = [x, y, z]; return P;
}
root.Disegno = { HEX, cube, arrows, look, proj, toCam, eyeOf };
})(typeof self !== 'undefined' ? self : globalThis);
