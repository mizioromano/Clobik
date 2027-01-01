// Riconoscimento fuori dal ciclo grafico. Riceve la zona da guardare già ridotta (rgb sfocato, bordi nell'alfa) e restituisce le facce in pixel del fotogramma.
importScripts('core.js?v=16', 'track.js?v=16');
onmessage = e => {
  const { px, w, h, roi, id } = e.data, t0 = performance.now(), X = v => (v + 0.5) * roi.w / w + roi.x - 0.5, Y = v => (v + 0.5) * roi.h / h + roi.y - 0.5;
  const faces = self.Cubo.detect(px, w, h, roi.min, null, true); let light = 0, n = 0;
  for (const f of faces) { f.quad = f.quad.map(q => [X(q[0]), Y(q[1])]); for (const p of f.pts) { p.x = X(p.x); p.y = Y(p.y); } }
  const f0 = faces[0]; if (f0 && f0.n >= 6) f0.sides = self.Cubo.sides(f0.quad, e.data.f * e.data.W, e.data.W / 2, e.data.H / 2, (x, y) => { const a = Math.round((x - roi.x + 0.5) * w / roi.w - 0.5), b = Math.round((y - roi.y + 0.5) * h / roi.h - 0.5); if (a < 1 || b < 1 || a > w - 2 || b > h - 2) return null; const i = (b * w + a) * 4; return [px[i], px[i + 1], px[i + 2]]; });
  // in guida: la singola striscia, con il resto del cubo fermo
  const q = e.data.q; let fit = null; if (q) { const S = self.Striscia; fit = S.analyse(new S.Picture(px, w, h, roi, e.data.f * e.data.W, e.data.W / 2, e.data.H / 2, q.means), faces, q); }
  for (let i = 0; i < px.length; i += 212) { light += px[i + 1]; n++; }
  postMessage({ id, faces, fit, light: light / n, ms: performance.now() - t0 });
};
