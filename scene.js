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
// kind: aspetto del cubo usato. 'liscio' senza bordi (fra le caselle solo un solco appena più scuro), 'nero' o 'bianco' con i bordi di quel colore
function cube(m, state, layer, kind = 'nero') {
  const body = kind === 'bianco' ? [0.86, 0.86, 0.86] : BLACK, flat = kind === 'liscio';
  CELLS.forEach((c, i) => {
    const T = layer && C.inLayer(c, layer.f) ? p => rotAbout(p, FR[layer.f].n, layer.ang) : p => p;
    const ink = INK[state[i]] || [0.3, 0.3, 0.3]; m.quad(sq(c.p, c.u, c.v, 0.5).map(T), flat ? mul(ink, 0.72) : body).quad(sq(add(c.p, c.n, flat ? 0.004 : 0.02), c.u, c.v, flat ? 0.478 : 0.42).map(T), ink);
  });
  if (layer) { const { n, u, v } = FR[layer.f], c = mul(n, 0.5); m.quad(sq(c, u, v, 1.5), BLACK).quad(sq(c, u, v, 1.5).map(p => rotAbout(p, n, layer.ang)), BLACK); }
}
// ---- disegno ----
class GL {
  constructor(canvas) {
    const g = this.g = canvas.getContext('webgl2', { xrCompatible: true, alpha: true, antialias: false });
    const prog = this.prog = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(t); g.shaderSource(h, '#version 300 es\nprecision highp float;' + s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); g.attachShader(p, h); } g.linkProgram(p); return p; };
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
// ---- telecamera sulla scheda grafica ----
// Il fotogramma resta una texture: l'anteprima la disegna subito, e solo la zona del cubo, rimpicciolita, torna alla CPU senza fermare il disegno.
const FULL = 'uniform vec4 r;out vec2 u;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);u=r.xy+p*r.zw;gl_Position=vec4(p*2.-1.,0.,1.);}';
class Eye {
  constructor(gl) {
    this.gl = gl; const g = gl.g, tex = () => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); return t; };
    this.cam = tex(); this.W = this.H = 0; this.free = [];
    const head = 'in vec2 u;uniform sampler2D t;uniform vec2 d;out vec4 o;';
    // d: un quarto del passo di uscita (rimpicciolire), mezzo pixel (sfocatura 1-2-1), un pixel (bordi)
    const four = head + 'void main(){o=.25*(texture(t,u+d)+texture(t,u-d)+texture(t,u+vec2(d.x,-d.y))+texture(t,u+vec2(-d.x,d.y)));}';
    const edge = head + `void main(){vec3 c=texture(t,u).rgb,a=texture(t,u+vec2(d.x,0.)).rgb,b=texture(t,u-vec2(d.x,0.)).rgb,e=texture(t,u+vec2(0.,d.y)).rgb,f=texture(t,u-vec2(0.,d.y)).rgb;
      vec3 m=max(max(abs(a-b),abs(e-f)),max(abs(2.*c-a-b),abs(2.*c-e-f)));o=vec4(c,min(max(m.r,max(m.g,m.b)),254./255.));}`;
    this.steps = [four, four, edge].map(f => { const p = gl.prog(FULL, f); return { p, r: g.getUniformLocation(p, 'r'), d: g.getUniformLocation(p, 'd') }; });
    this.out = [0, 1, 2].map(() => ({ t: tex(), f: g.createFramebuffer(), w: 0, h: 0 }));
    this.show = gl.prog('uniform mat4 m;uniform vec2 s;out vec2 u;void main(){u=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=m*vec4((u-.5)*s*vec2(1.,-1.),0.,1.);}', 'in vec2 u;uniform sampler2D t;out vec4 o;void main(){o=vec4(texture(t,u).rgb,1.);}');
    this.sm = g.getUniformLocation(this.show, 'm'); this.ss = g.getUniformLocation(this.show, 's');
  }
  load(src, W, H) { const g = this.gl.g; g.bindTexture(g.TEXTURE_2D, this.cam); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); this.W = W; this.H = H; }
  // avvia la lettura della zona {x,y,w,h} in w0 x h0 pixel: rgb sfocato, bordi nell'alfa
  grab({ x, y, w, h }, w0, h0) {
    const g = this.gl.g; g.disable(g.DEPTH_TEST); g.disable(g.BLEND); g.bindVertexArray(this.gl.empty); g.viewport(0, 0, w0, h0); g.activeTexture(g.TEXTURE0);
    this.steps.forEach((s, i) => {
      const o = this.out[i]; g.bindFramebuffer(g.FRAMEBUFFER, o.f);
      if (o.w !== w0 || o.h !== h0) { o.w = w0; o.h = h0; g.bindTexture(g.TEXTURE_2D, o.t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w0, h0, 0, g.RGBA, g.UNSIGNED_BYTE, null); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, o.t, 0); }
      g.bindTexture(g.TEXTURE_2D, i ? this.out[i - 1].t : this.cam); g.useProgram(s.p);
      if (i) { const k = i === 1 ? 0.5 : 1; g.uniform4f(s.r, 0, 0, 1, 1); g.uniform2f(s.d, k / w0, k / h0); } else { g.uniform4f(s.r, x / this.W, y / this.H, w / this.W, h / this.H); g.uniform2f(s.d, w / w0 / 4 / this.W, h / h0 / 4 / this.H); }
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    });
    const b = this.free.pop() || g.createBuffer(); g.bindBuffer(g.PIXEL_PACK_BUFFER, b); g.bufferData(g.PIXEL_PACK_BUFFER, w0 * h0 * 4, g.STREAM_READ); g.readPixels(0, 0, w0, h0, g.RGBA, g.UNSIGNED_BYTE, 0); g.bindBuffer(g.PIXEL_PACK_BUFFER, null);
    const sync = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); return { b, sync, n: w0 * h0 * 4 };
  }
  // pixel pronti, oppure null se la scheda grafica sta ancora lavorando
  take(j) {
    const g = this.gl.g, s = g.clientWaitSync(j.sync, 0, 0); if (s === g.TIMEOUT_EXPIRED) return null;
    const px = new Uint8Array(j.n); g.bindBuffer(g.PIXEL_PACK_BUFFER, j.b); g.getBufferSubData(g.PIXEL_PACK_BUFFER, 0, px); g.bindBuffer(g.PIXEL_PACK_BUFFER, null); g.deleteSync(j.sync); this.free.push(j.b); return px;
  }
  // copia del fotogramma attuale in un ImageData (ferma il disegno un istante: solo per le foto)
  photo(w, h) {
    const g = this.gl.g, t = g.createTexture(), f = g.createFramebuffer(), s = this.steps[0], px = new Uint8ClampedArray(w * h * 4); g.disable(g.DEPTH_TEST); g.disable(g.BLEND); g.bindVertexArray(this.gl.empty);
    g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
    g.viewport(0, 0, w, h); g.bindTexture(g.TEXTURE_2D, this.cam); g.useProgram(s.p); g.uniform4f(s.r, 0, 0, 1, 1); g.uniform2f(s.d, 0.25 / w, 0.25 / h); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, px);
    g.deleteFramebuffer(f); g.deleteTexture(t); for (let i = 3; i < px.length; i += 4) px[i] = 255; return new ImageData(px, w, h);
  }
  draw(mvp, w, h) { const g = this.gl.g; g.useProgram(this.show); g.uniformMatrix4fv(this.sm, false, mvp); g.uniform2f(this.ss, w, h); g.bindVertexArray(this.gl.empty); g.bindTexture(g.TEXTURE_2D, this.cam); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
}
root.Scena = { M, Mesh, GL, Eye, box, arrows, outline, cube, PINK, WHITE };
})(typeof self !== 'undefined' ? self : globalThis);
