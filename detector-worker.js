// Riconoscimento fuori dal ciclo grafico. Riceve la zona da guardare già ridotta (rgb sfocato, bordi nell'alfa) e restituisce le facce in pixel del fotogramma.
importScripts('core.js?v=20', 'track.js?v=20');
onmessage = e => {
  const { px, w, h, roi, id } = e.data, t0 = performance.now(), X = v => (v + 0.5) * roi.w / w + roi.x - 0.5, Y = v => (v + 0.5) * roi.h / h + roi.y - 0.5;
  const k = w / roi.w, cam = { F: e.data.f * e.data.W * k, cx: (e.data.W / 2 - roi.x) * k, cy: (e.data.H / 2 - roi.y) * k, lamp: e.data.lamp }, faces = self.Cubo.detect(px, w, h, roi.min, null, true).filter(f => self.Cubo.skew(f.quad, cam) < 0.025), full = faces.filter(f => f.n >= 7);
  if (e.data.q ? !full.length && (!e.data.q.still || id % 2) : full.length < 3) { const o = self.Cubo.outline(px, w, h, cam, roi.min, full); if (o.length) faces.splice(0, 9, ...full, ...o); } // facce senza fessure visibili: durante la lettura sempre, in guida solo se non c'è altro, e una volta su due se la striscia è già agganciata
  const look = e.data.q || !faces[0] || faces[0].n < 8 ? null : self.Cubo.seams(faces[0], px, w, h); // aspetto del cubo, solo durante la lettura
  let light = 0, n = 0;
  for (const f of faces) { f.quad = f.quad.map(q => [X(q[0]), Y(q[1])]); for (const p of f.pts) { p.x = X(p.x); p.y = Y(p.y); } }
  const f0 = faces[0]; if (f0 && f0.n >= 6) f0.sides = self.Cubo.sides(f0.quad, e.data.f * e.data.W, e.data.W / 2, e.data.H / 2, (x, y) => { const a = Math.round((x - roi.x + 0.5) * w / roi.w - 0.5), b = Math.round((y - roi.y + 0.5) * h / roi.h - 0.5); if (a < 1 || b < 1 || a > w - 2 || b > h - 2) return null; const i = (b * w + a) * 4; return [px[i], px[i + 1], px[i + 2]]; });
  // in guida: la singola striscia, con il resto del cubo fermo
  const q = e.data.q; let fit = null; if (q) { const S = self.Striscia; fit = S.analyse(new S.Picture(px, w, h, roi, e.data.f * e.data.W, e.data.W / 2, e.data.H / 2, q.means), faces, q); }
  for (let i = 0; i < px.length; i += 212) { light += px[i + 1]; n++; }
  postMessage({ id, faces, fit, look, light: light / n, ms: performance.now() - t0 });
};
