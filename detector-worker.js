// Riconoscimento fuori dal ciclo grafico. Riceve un fotogramma e la zona da guardare, restituisce le facce in pixel del fotogramma.
importScripts('core.js?v=7');
let cv = null, g = null, small = null, sg = null, sum = 0;
onmessage = e => {
  const { bmp, roi, id } = e.data, t0 = performance.now(), W = bmp.width, H = bmp.height;
  const x = Math.max(0, Math.floor(roi.x)), y = Math.max(0, Math.floor(roi.y)), w = Math.min(W - x, Math.ceil(roi.w)), h = Math.min(H - y, Math.ceil(roi.h));
  let faces = [], preview = null, info = {};
  if (w > 40 && h > 40) {
    const s = Math.min(1, roi.max / Math.max(w, h)), dw = Math.round(w * s), dh = Math.round(h * s);
    if (!cv) { cv = new OffscreenCanvas(dw, dh); g = cv.getContext('2d', { willReadFrequently: true }); }
    if (cv.width !== dw || cv.height !== dh) { cv.width = dw; cv.height = dh; }
    g.imageSmoothingQuality = 'medium'; g.drawImage(bmp, x, y, w, h, 0, 0, dw, dh);
    const X = v => (v + 0.5) * w / dw + x - 0.5, Y = v => (v + 0.5) * h / dh + y - 0.5;
    faces = self.Cubo.detect(g.getImageData(0, 0, dw, dh).data, dw, dh, roi.min, info);
    for (const f of faces) { f.quad = f.quad.map(q => [X(q[0]), Y(q[1])]); for (const p of f.pts) { p.x = X(p.x); p.y = Y(p.y); } }
  }
  if (e.data.look) { // anteprima dell'intero fotogramma per il pannello
    if (!small) { small = new OffscreenCanvas(320, Math.round(320 * H / W)); sg = small.getContext('2d', { willReadFrequently: true }); }
    sg.drawImage(bmp, 0, 0, small.width, small.height);
    const px = sg.getImageData(0, 0, small.width, small.height).data; let t = 0, light = 0; for (let i = 0; i < px.length; i += 52) { t = (t * 31 + px[i] + px[i + 1] * 7) >>> 0; light += px[i + 1]; }
    preview = { img: small.transferToImageBitmap(), changed: t !== sum, light: light / (px.length / 52), W, H }; sum = t;
  }
  bmp.close(); postMessage({ id, faces, preview, ms: performance.now() - t0 }, preview ? [preview.img] : []);
};
