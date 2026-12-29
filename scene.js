// WebGL essenziale per l'AR: triangoli colorati, un pannello con testo, frecce e cubo in miniatura.
(function (root) {
'use strict';
const C = root.Cubo, { FR, FACES, CELLS, add, mul, dot, cross, norm, rotAbout } = C;
const PINK = [1, 0.31, 0.85], WHITE = [1, 1, 1], BLACK = [0.03, 0.03, 0.04];
const INK = { U: [0.97, 0.97, 0.96], R: [0.78, 0.07, 0.18], F: [0, 0.65, 0.32], D: [1, 0.84, 0], L: [1, 0.42, 0.07], B: [0, 0.34, 0.72] };
// ---- matrici 4x4 per colonne ----
const M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  from(x, y, z, t, s = 1) { return new Float32Array([x[0] * s, x[1] * s, x[2] * s, 0, y[0] * s, y[1] * s, y[2] * s, 0, z[0] * s, z[1] * s, z[2] * s, 0, t[0], t[1], t[2], 1]); },
  pt(m, p) { return [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]); },
  inv(m) { // rotazione con scala uniforme e traslazione
    const s2 = m[0] ** 2 + m[1] ** 2 + m[2] ** 2, o = new Float32Array(16); o[15] = 1;
    for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) o[c * 4 + r] = m[r * 4 + c] / s2; o[12 + r] = -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14]) / s2; }
    return o;
  },
};
// ---- geometria ----
class Mesh {
  constructor() { this.a = []; }
  quad(p, c) { for (const i of [0, 1, 2, 0, 2, 3]) this.a.push(p[i][0], p[i][1], p[i][2], c[0], c[1], c[2]); return this; }
  line(a, b, n, w, c) { const s = mul(norm(cross(norm(add(b, a, -1)), n)), w), e = mul(norm(add(b, a, -1)), w); a = add(a, e, -1); b = add(b, e); return this.quad([add(a, s), add(b, s), add(b, s, -1), add(a, s, -1)], c); }
}
const sq = (p, u, v, s) => [add(add(p, u, -s), v, -s), add(add(p, u, s), v, -s), add(add(p, u, s), v, s), add(add(p, u, -s), v, s)];
function box(m, s, c) { for (const f of FACES) m.quad(sq(mul(FR[f].n, s), FR[f].u, FR[f].v, s), c); }
// frecce ad anello attorno allo strato da girare, in unità di cubetto
function arrows(m, move, time, eye) {
  const f = move[0], q = C.turns(move), dir = q === 3 ? 1 : -1, n = FR[f].n, e1 = FR[f].u, e2 = cross(n, e1), radial = Math.abs(dot(norm(eye), n)) > 0.72;
  const at = (th, w, lift) => { const c = Math.cos(th), s = Math.sin(th), r = 1.72 / Math.pow(c ** 8 + s ** 8, 1 / 8), R = radial ? r + 0.32 + w : r + lift; return add(add(mul(n, 1 + (radial ? lift * Math.sign(dot(eye, n)) : w)), e1, R * c), e2, R * s); };
  const phase = (time / (q === 2 ? 800 : 1400) % 1) * Math.PI / 2, span = Math.PI / 2 * 0.8, N = 20, H = 0.58;
  for (const [col, g, lift] of [[WHITE, 0.07, 0], [PINK, 0, 0.03]]) for (let k = 0; k < 4; k++) {
    const th = x => dir * (k * Math.PI / 2 + phase + x * span), band = (x0, x1, w0, w1) => { const a = th(x0), b = th(x1); m.quad([at(a, -w0, lift), at(a, w0, lift), at(b, w1, lift), at(b, -w1, lift)], col); };
    const G = g * 0.7;
    for (let i = 0; i < N; i++) { const x0 = -G + (H + G) * i / N, x1 = -G + (H + G) * (i + 1) / N; band(x0, x1, 0.18 + g, 0.18 + g); }
    for (let i = 0; i < N; i++) { const e = 1 + G * 1.6, x0 = H - G * 0.8 + (e - H + G * 0.8) * i / N, x1 = H - G * 0.8 + (e - H + G * 0.8) * (i + 1) / N, W = x => Math.max(0, (0.46 + g * 1.6) * (e - x) / (e - H + G * 0.8)); band(x0, x1, W(x0), W(x1)); }
  }
  for (const h of FACES) { // contorno dello strato
    const s = FR[h].n, c = dot(s, n); if (c < -0.5) continue;
    let p; if (c > 0.5) p = sq(mul(s, 1.52), FR[h].u, FR[h].v, 1.5); else { const u = cross(s, n), o = add(mul(s, 1.52), n, 1); p = [[-1.5, -0.5], [1.5, -0.5], [1.5, 0.5], [-1.5, 0.5]].map(([a, b]) => add(add(o, u, a), n, b)); }
    for (let i = 0; i < 4; i++) m.line(p[i], p[(i + 1) % 4], s, 0.035, PINK);
  }
}
const outline = (m, s, w, c) => { for (const f of FACES) { const p = sq(mul(FR[f].n, s), FR[f].u, FR[f].v, s); for (let i = 0; i < 4; i++) m.line(p[i], p[(i + 1) % 4], FR[f].n, w, c); } };
function cube(m, state, layer) {
  CELLS.forEach((c, i) => {
    const T = layer && C.inLayer(c, layer.f) ? p => rotAbout(p, FR[layer.f].n, layer.ang) : p => p;
    m.quad(sq(c.p, c.u, c.v, 0.5).map(T), BLACK).quad(sq(add(c.p, c.n, 0.02), c.u, c.v, 0.42).map(T), INK[state[i]] || [0.3, 0.3, 0.3]);
  });
  if (layer) { const { n, u, v } = FR[layer.f], c = mul(n, 0.5); m.quad(sq(c, u, v, 1.5), BLACK).quad(sq(c, u, v, 1.5).map(p => rotAbout(p, n, layer.ang)), BLACK); }
}
// ---- disegno ----
class GL {
  constructor(canvas) {
    const g = this.g = canvas.getContext('webgl2', { xrCompatible: true, alpha: true, antialias: false });
    const prog = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(t); g.shaderSource(h, '#version 300 es\nprecision highp float;' + s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); g.attachShader(p, h); } g.linkProgram(p); return p; };
    this.p = prog('layout(location=0) in vec3 a;layout(location=1) in vec3 c;uniform mat4 m;out vec3 k;void main(){k=c;gl_Position=m*vec4(a,1.);}', 'in vec3 k;out vec4 o;void main(){o=vec4(k,1.);}');
    this.pt = prog('uniform mat4 m;uniform vec2 s;out vec2 u;void main(){u=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=m*vec4((u-.5)*s*vec2(1.,-1.),0.,1.);}', 'in vec2 u;uniform sampler2D t;out vec4 o;void main(){o=texture(t,u);if(o.a<.01)discard;}');
    this.um = g.getUniformLocation(this.p, 'm'); this.tm = g.getUniformLocation(this.pt, 'm'); this.ts = g.getUniformLocation(this.pt, 's');
    this.bufs = new Map(); this.empty = g.createVertexArray();
    this.tex = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.tex); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  }
  upload(name, mesh) {
    const g = this.g; let b = this.bufs.get(name);
    if (!b) { b = { vao: g.createVertexArray(), vbo: g.createBuffer(), n: 0 }; g.bindVertexArray(b.vao); g.bindBuffer(g.ARRAY_BUFFER, b.vbo); for (const i of [0, 1]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 3, g.FLOAT, false, 24, i * 12); } this.bufs.set(name, b); }
    g.bindBuffer(g.ARRAY_BUFFER, b.vbo); g.bufferData(g.ARRAY_BUFFER, new Float32Array(mesh.a), g.DYNAMIC_DRAW); b.n = mesh.a.length / 6;
  }
  draw(name, mvp, depthOnly) { const g = this.g, b = this.bufs.get(name); if (!b?.n) return; g.useProgram(this.p); g.uniformMatrix4fv(this.um, false, mvp); g.bindVertexArray(b.vao); if (depthOnly) g.colorMask(false, false, false, false); g.drawArrays(g.TRIANGLES, 0, b.n); if (depthOnly) g.colorMask(true, true, true, true); }
  setPanel(canvas) { const g = this.g; g.bindTexture(g.TEXTURE_2D, this.tex); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, canvas); g.generateMipmap(g.TEXTURE_2D); }
  drawPanel(mvp, w, h) { const g = this.g; g.useProgram(this.pt); g.uniformMatrix4fv(this.tm, false, mvp); g.uniform2f(this.ts, w, h); g.bindVertexArray(this.empty); g.bindTexture(g.TEXTURE_2D, this.tex); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.disable(g.BLEND); }
}
root.Scena = { M, Mesh, GL, box, arrows, outline, cube, PINK, WHITE };
})(typeof self !== 'undefined' ? self : globalThis);
