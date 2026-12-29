// Riconoscimento fuori dal ciclo grafico. Riceve la zona da guardare già ridotta (rgb sfocato, bordi nell'alfa) e restituisce le facce in pixel del fotogramma.
importScripts('core.js?v=10');
onmessage = e => {
  const { px, w, h, roi, id } = e.data, t0 = performance.now(), X = v => (v + 0.5) * roi.w / w + roi.x - 0.5, Y = v => (v + 0.5) * roi.h / h + roi.y - 0.5;
  const faces = self.Cubo.detect(px, w, h, roi.min, null, true); let light = 0, n = 0;
  for (const f of faces) { f.quad = f.quad.map(q => [X(q[0]), Y(q[1])]); for (const p of f.pts) { p.x = X(p.x); p.y = Y(p.y); } }
  for (let i = 0; i < px.length; i += 212) { light += px[i + 1]; n++; }
  postMessage({ id, faces, light: light / n, ms: performance.now() - t0 });
};
