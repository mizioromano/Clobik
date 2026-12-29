// Riconoscimento fuori dal ciclo grafico. Riceve un fotogramma e la zona da guardare, restituisce le facce in pixel del fotogramma.
importScripts('core.js');
let cv = null, g = null;
onmessage = e => {
  const { bmp, roi, id } = e.data, t0 = performance.now(), W = bmp.width, H = bmp.height;
  const x = Math.max(0, Math.floor(roi.x)), y = Math.max(0, Math.floor(roi.y)), w = Math.min(W - x, Math.ceil(roi.w)), h = Math.min(H - y, Math.ceil(roi.h));
  let faces = [];
  if (w > 40 && h > 40) {
    const s = Math.min(1, roi.max / Math.max(w, h)), dw = Math.round(w * s), dh = Math.round(h * s);
    if (!cv) { cv = new OffscreenCanvas(dw, dh); g = cv.getContext('2d', { willReadFrequently: true }); }
    if (cv.width !== dw || cv.height !== dh) { cv.width = dw; cv.height = dh; }
    g.imageSmoothingQuality = 'medium'; g.drawImage(bmp, x, y, w, h, 0, 0, dw, dh);
    const X = v => (v + 0.5) * w / dw + x - 0.5, Y = v => (v + 0.5) * h / dh + y - 0.5;
    faces = self.Cubo.detect(g.getImageData(0, 0, dw, dh).data, dw, dh, roi.min);
    for (const f of faces) { f.quad = f.quad.map(q => [X(q[0]), Y(q[1])]); for (const p of f.pts) { p.x = X(p.x); p.y = Y(p.y); } }
  }
  bmp.close(); postMessage({ id, faces, ms: performance.now() - t0 });
};
