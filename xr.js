{
const C = self.Cubo, S = self.Scena, { M, Mesh } = S, { add, mul, dot, cross, norm, rotAbout } = C;
const $ = id => document.getElementById(id);
const NAME = { U: 'bianca', R: 'rossa', F: 'verde', D: 'gialla', L: 'arancione', B: 'blu' };
const CUBIE = 0.019;                 // cubo standard da 57 mm
const PW = 0.30, PH = 0.114;         // pannello, in metri
const FAR = 0.62, BIG = 0.026, RISE = 0.3; // guida oltre il cubo vero, così le mani hanno spazio; lato di un cubetto virtuale; quanto sta sopra le mani, in radianti
// Telecamera sinistra del Quest 3 rispetto alla testa: valori tipici. Per il cubo sovrapposto, "Allinea" corregge yaw, pitch e f (distanza).
const CAL0 = { yaw: 0, pitch: 0.194, x: 0.032, y: -0.016, z: -0.064, lag: 90, f: 863 / 1280 }, cal = { ...CAL0 }, TUNED = ['yaw', 'pitch', 'f'];
try { const c = JSON.parse(localStorage.getItem('clobik-cal')); if (TUNED.every(k => Math.abs(c[k] - CAL0[k]) < 0.35)) for (const k of TUNED) cal[k] = c[k]; } catch { }
let over = false, align = false; try { over = localStorage.getItem('clobik-sopra') === '1'; } catch { }
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { } };

// ---- risolutore ----
const solver = new Worker('solver-worker.js?v=21'), jobs = new Map(); let nj = 0, solverErr = null;
solver.onmessage = ({ data: d }) => { const j = jobs.get(d.id); if (!j) return; jobs.delete(d.id); d.error ? j[1](new Error(d.error)) : j[0](d.moves.trim().split(/\s+/).filter(Boolean)); };
solver.onerror = e => { solverErr = new Error(e.message || 'worker'); for (const j of jobs.values()) j[1](solverErr); jobs.clear(); };
const solve = state => state === C.SOLVED ? Promise.resolve([]) : new Promise((ok, no) => { if (solverErr) return no(solverErr); jobs.set(++nj, [ok, no]); solver.postMessage({ id: nj, state }); });

// ---- suoni ----
let ac = null;
function beep(...fs) { if (!ac) return; fs.forEach((f, i) => { const t = ac.currentTime + i * 0.09, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.13); }); }
let dirty = true;
const guide = new self.Guide(solve, ev => { dirty = true; ({ face: () => beep(880), auto: () => beep(988), next: () => beep(660), ready: () => { wholeAt = performance.now(); beep(660, 880); }, done: () => beep(660, 880, 1175), fix: () => beep(330, 262), retry: () => beep(262) })[ev]?.(); });

// ---- telecamera ----
const video = $('cam'); let stream = null, side = -1;
const fail = name => Object.assign(new Error(name), { name });
// rilascia tutto: finché resta aperto un fotogramma, un lettore o il video, il visore considera la telecamera occupata
const release = () => { reader?.cancel().catch(() => { }); reader = null; fresh?.close(); fresh = null; video.srcObject = null; stream?.getTracks().forEach(t => t.stop()); stream = null; };
const closeCam = () => { release(); camOk = false; };
const wait = ms => new Promise(ok => setTimeout(ok, ms));
// Apre una telecamera. Il visore la libera con un po' di ritardo: se risulta occupata aspetta e riprova, alla fine senza chiedere una misura.
async function open(which, size, last = 4) {
  for (const [i, ms] of [0, 400, 1000, 2000, 3000].entries()) {
    await wait(ms);
    try { return await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...which, ...(i < 2 ? size : {}) } }); }
    catch (e) { if (!['NotReadableError', 'AbortError'].includes(e.name) || i >= last) throw e; log(`Occupata, riprovo (${i + 1}): ${e.message || e.name}`); }
  }
}
let camId = null, reviving = false;
let camOk = false;                   // vero solo dopo aver visto immagini reali
// Chiede il permesso quando la pagina è ancora visibile: durante l'AR la finestra del permesso non si può usare.
async function openCam() {
  if (camOk && stream?.getVideoTracks()[0]?.readyState === 'live') return;
  closeCam();
  const size = { width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } }, get = v => open(v, size);
  const label = () => stream?.getVideoTracks()[0]?.label || 'senza nome', num = d => +(d.label.match(/\d+/)?.[0] ?? 0);
  // Prima richiesta senza "exact": con un vincolo che nessuna telecamera visibile soddisfa, il browser fallisce subito e non mostra la finestra del permesso.
  const ask = get({ facingMode: 'environment' }); let late = false;
  log('Richiesta inviata al browser');
  ask.then(s => { if (late) s.getTracks().forEach(t => t.stop()); }, () => { });
  try { stream = await Promise.race([ask, wait(45000).then(() => { late = true; throw fail('Sospesa'); })]); }
  catch (e) { if (e?.name !== 'OverconstrainedError') throw e; log('Vincolo rifiutato, chiedo una telecamera qualsiasi'); stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true }); }
  log(`Concessa: ${label()}`);
  // dopo il consenso le telecamere del visore possono comparire con un attimo di ritardo
  const front = d => /front/i.test(d.label), back = d => /back/i.test(d.label); let list = [], seen = '';
  for (const ms of [0, 400, 800, 1800]) {
    await wait(ms); const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'), names = all.map(d => d.label || 'senza nome').join('; ') || 'nessuna';
    if (names !== seen) log(`Telecamere viste: ${seen = names}`);
    list = all.filter(d => !front(d)).sort((a, b) => back(b) - back(a) || num(a) - num(b)); if (list.length) break;
  }
  if (!list.length && /front/i.test(label())) { // solo l'avatar: la libera e chiede in modo esplicito quella che vede la stanza
    closeCam(); log('Chiedo solo le telecamere del visore');
    try { stream = await get({ facingMode: { exact: 'environment' } }); log(`Concessa: ${label()}`); } catch (e) { log(`Rifiutate dal browser: ${e.name}`); throw fail('Virtuale'); }
    if (/front/i.test(label())) throw fail('Virtuale');
  }
  if (!list.length) list = [null];
  const same = list.findIndex(d => d && d.label === label()), backs = list.filter(d => d && back(d)); if (same > 0) list.unshift(...list.splice(same, 1)); // già aperta e adatta: la tiene, senza chiuderla e riaprirla
  // prova una telecamera alla volta e tiene la prima che dà immagini vere, qualunque nome abbia
  let error = null;
  for (const d of list) {
    try {
      if (d && d.label !== label()) { release(); stream = await open({ deviceId: { exact: d.deviceId } }, size, d === list.at(-1) ? 4 : 2); }
      log(`Provo: ${label()}`); video.srcObject = stream; video.hidden = false; video.play().catch(() => { });
      await realFrames(list.length > 1 ? 7000 : 15000);
      side = backs.length > 1 && backs.indexOf(d) === 1 ? 1 : -1; camOk = true; camId = stream.getVideoTracks()[0].getSettings?.().deviceId || d?.deviceId; pump();
      const t = stream.getVideoTracks()[0].getSettings?.() || {}; log(`Immagini in arrivo: ${t.width || video.videoWidth}x${t.height || video.videoHeight}`); return;
    } catch (e) { log(`${d?.label || label()}: ${e.name}`); error = e; }
  }
  throw error;
}
// aspetta immagini che cambiano e non sono nere
async function realFrames(ms) {
  const c = document.createElement('canvas'); c.width = 48; c.height = 36; const g = c.getContext('2d', { willReadFrequently: true });
  let last = -1, moved = 0, dark = false; const end = performance.now() + ms;
  while (performance.now() < end) {
    await new Promise(r => setTimeout(r, 100));
    if (!stream || stream.getVideoTracks()[0].readyState !== 'live') throw fail('Ferma');
    if (video.readyState < 2) continue;
    g.drawImage(video, 0, 0, 48, 36); const d = g.getImageData(0, 0, 48, 36).data; let sum = 0, light = 0; for (let i = 0; i < d.length; i += 4) { sum = (sum * 31 + d[i] + d[i + 1] * 7 + d[i + 2]) >>> 0; light += d[i + 1]; }
    dark = light / (48 * 36) < 4; if (!dark && sum !== last && last !== -1) moved++; last = sum;
    if (moved >= 3) return;
  }
  throw fail(dark ? 'Nera' : 'Ferma');
}

// ---- fotogrammi ----
// Legge i fotogrammi direttamente dalla traccia: durante l'AR la pagina non è visibile e il browser può rallentare l'elemento video.
let fresh = null, freshAt = 0, seenTime = -1, reader = null; // ultimo fotogramma non ancora usato
const shown = () => video.getVideoPlaybackQuality?.().totalVideoFrames ?? video.currentTime; // currentTime avanza anche con l'immagine ferma
async function pump() {
  reader?.cancel().catch(() => { }); reader = null; fresh?.close(); fresh = null; if (!self.MediaStreamTrackProcessor) return;
  try {
    const r = reader = new MediaStreamTrackProcessor({ track: stream.getVideoTracks()[0], maxBufferSize: 1 }).readable.getReader();
    for (;;) { const { value, done } = await r.read(); if (done || reader !== r) { value?.close(); return; } fresh?.close(); fresh = value; freshAt = performance.now(); if (!session) { fresh.close(); fresh = null; } }
  } catch (e) { log(`Lettura diretta: ${e.name}`); }
}
// la telecamera si è fermata entrando in AR: la riapre, il permesso c'è già
async function revive() {
  if (reviving) return; reviving = true; stats.again++;
  try { release(); stream = await open({ deviceId: { exact: camId } }, { width: { ideal: 1280 }, height: { ideal: 960 } }); if (!session) return closeCam(); video.srcObject = stream; video.play().catch(() => { }); pump(); }
  catch (e) { log(`Riapertura: ${e.name}`); }
  setTimeout(() => { reviving = false; }, 2500);
}

// ---- riconoscimento: due worker, sempre sul fotogramma più recente ----
const stats = { ms: 0, loop: 0, hz: 0, cam: 0, again: 0, age: CAL0.lag, via: '' }, tally = { t: 0, cam: 0, det: 0 };
let eye = null, W = 1280, H = 960, frameNo = 0, grabbed = 0, frameAt = 0, shotAt = 0, lastId = 0, jobId = 0, search = 0, roi = null, roiT = 0, tcap = 0;
let light = 99, liveAt = 0, faceAt = 0, wholeAt = 0, seenFaces = [];
const dets = [0, 1].map(() => { const w = new Worker('detector-worker.js?v=21'), d = { w, job: null }; w.onmessage = e => result(d, e.data); w.onerror = e => { log(`Riconoscimento: ${e.message}`); d.job = null; }; return d; });
function push(now) {
  // 1. fotogramma nuovo -> texture (l'anteprima si aggiorna subito)
  const tr = stream?.getVideoTracks()[0], alive = tr?.readyState === 'live' && !tr.muted; let src = null, shot = now - cal.lag;
  if (fresh) { src = fresh; const c = fresh.metadata?.()?.captureTime; if (c && now - c > 5 && now - c < 250) shot = c; stats.age += (now - shot - stats.age) * 0.1; W = src.displayWidth; H = src.displayHeight; stats.via = 'diretta'; }
  else if (alive && now - freshAt > 400 && video.readyState >= 2 && shown() !== seenTime) { src = video; seenTime = shown(); W = video.videoWidth; H = video.videoHeight; stats.via = 'video'; }
  if (src) { try { eye.load(src, W, H); frameNo++; frameAt = liveAt = now; shotAt = shot; tally.cam++; } finally { fresh?.close(); fresh = null; } }
  else if (camId && now - Math.max(liveAt, startAt) > 2500) revive();
  // 2. pixel pronti -> worker
  for (const d of dets) { const j = d.job; if (j && !j.sent) { const px = eye.take(j.read); if (px) { j.sent = true; d.w.postMessage({ px, w: j.w, h: j.h, roi: j.roi, id: j.id, W, H, f: cal.f, q: j.q, lamp: guide.lamped }, [px.buffer]); } } if (d.job && now - d.job.t > 3000) d.job = null; }
  // 3. worker libero -> chiede la zona del cubo nell'ultimo fotogramma
  const d = dets.find(d => !d.job); if (!d || grabbed === frameNo || !['scan', 'guide', 'check', 'done'].includes(guide.mode)) return;
  const wide = now - wholeAt > 600 && jobId % 2 === 0; // nessuna faccia intera da un po': una lettura su due cerca in tutta l'immagine, perché la striscia può essersi agganciata allo sfondo
  let r = !wide && roi && now - roiT < 350 ? roi : [{ x: W * 0.16, y: H * 0.14, w: W * 0.68, h: H * 0.82, max: 400, min: 6 }, { x: W * 0.28, y: H * 0.25, w: W * 0.44, h: H * 0.6, max: 340, min: 6 }, { x: 0, y: 0, w: W, h: H, max: 480, min: 5 }][++search % 3];
  const x = Math.max(0, r.x), y = Math.max(0, r.y); r = { ...r, x, y, w: Math.min(W, r.x + r.w) - x, h: Math.min(H, r.y + r.h) - y }; if (r.w < 40 || r.h < 40) { roi = null; return; }
  const s = Math.min(1, r.max / Math.max(r.w, r.h)), w = Math.round(r.w * s), h = Math.round(r.h * s);
  grabbed = frameNo; d.job = { id: ++jobId, t: now, at: frameAt, shot: shotAt, roi: r, w, h, read: eye.grab(r, w, h), ...(wide ? {} : question(shotAt)) };
}
function result(d, m) {
  const j = d.job; if (!j || m.id !== j.id) return; d.job = null; const now = performance.now(); tally.det++;
  stats.ms += (m.ms - stats.ms) * 0.1; stats.loop += (now - j.at - stats.loop) * 0.1; light = m.light;
  if (m.id < lastId || !session) return; lastId = m.id; tcap = j.shot; seenFaces = m.faces; if (m.faces.length) faceAt = now; if (m.faces.some(f => f.n >= 7)) wholeAt = now; strip(m.fit, j, now); found(m.faces, now);
}
function measure(now) { const s = (now - tally.t) / 1000; if (s < 0.7) return; stats.cam = Math.round(tally.cam / s); stats.hz = Math.round(tally.det / s); tally.t = now; tally.cam = tally.det = 0; dirty = true; }



// ---- pose ----
const hist = []; let head = null;     // posa della testa nel mondo
const quatM = (q, p) => { const { x, y, z, w } = q; return M.from([1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)], [p.x, p.y, p.z]); };
function headAt(t) {
  let i = hist.length - 1; while (i > 0 && hist[i].t > t) i--;
  const a = hist[i], b = hist[i + 1]; if (!a) return null; if (!b || t <= a.t) return a.m;
  const k = (t - a.t) / (b.t - a.t), m = a.m.map((v, j) => v + (b.m[j] - v) * k), ax = j => [m[j], m[j + 1], m[j + 2]];
  const x = norm(ax(0)), y = norm(add(ax(4), x, -dot(ax(4), x))); return M.from(x, y, cross(x, y), ax(12));
}
function headSpeed() { const a = hist[Math.max(0, hist.length - 8)], b = hist.at(-1); if (!a || b.t <= a.t) return 0; return Math.acos(Math.max(-1, Math.min(1, a.m[8] * b.m[8] + a.m[9] * b.m[9] + a.m[10] * b.m[10]))) / (b.t - a.t) * 1000; }
// telecamera (x destra, y basso, z avanti) -> testa
function camToHead() {
  const r = v => rotAbout(rotAbout(v, [1, 0, 0], -cal.pitch), [0, 1, 0], cal.yaw);
  return M.from(r([1, 0, 0]), r([0, -1, 0]), r([0, 0, -1]), [cal.x * side, cal.y, cal.z]);
}
const SCAN = 300, FOLLOW = 260; // lato massimo, in pixel, della zona letta quando il cubo è già stato trovato
const col = (m, i) => [m[i * 4], m[i * 4 + 1], m[i * 4 + 2]];
let leap = 0, cube = null;                      // {x,y,z,t,seen} nel mondo, assi unitari
function found(faces, now) {
  const F = cal.f * W, cx = W / 2, cy = H / 2, hm = headAt(tcap);
  if (!hm) return;
  const Q = camWorld = M.mul(hm, camToHead());
  if (faces.length) {
    const p = faces.flatMap(f => f.quad), x0 = Math.min(...p.map(q => q[0])), x1 = Math.max(...p.map(q => q[0])), y0 = Math.min(...p.map(q => q[1])), y1 = Math.max(...p.map(q => q[1])), s = Math.max(x1 - x0, y1 - y0) * 1.7;
    roi = { x: (x0 + x1 - s) / 2, y: (y0 + y1 - s) / 2, w: s, h: s, max: guide.mode === 'scan' ? SCAN : FOLLOW, min: 5 }; roiT = now;
  }
  framing(faces, now);
  const before = guide.canSee; let got = guide.see(faces, now); if (before !== guide.canSee) dirty = true;
  if (guide.mode === 'scan') {
    if (faces.length) { const P = C.pose(faces[0].quad, F, cx, cy).sort((a, b) => a.e - b.e)[0]; const a = M.pt(Q, mul(P.t, CUBIE)), far = Math.hypot(...add(a, col(hm, 3), -1)); if (far > 0.15 && far < 0.85) { anchor = a; anchorT = now; } }
    cube = null; return;
  }
  const lead = live && live.t === now && live; if (!got?.length && !lead) return;
  got = got || []; got.sort((a, b) => Math.hypot(b.quad[0][0] - b.quad[2][0], b.quad[0][1] - b.quad[2][1]) - Math.hypot(a.quad[0][0] - a.quad[2][0], a.quad[0][1] - a.quad[2][1]));
  const world = P => { const R = [0, 1, 2].map(j => norm(add(M.pt(Q, [P.m[0][j], P.m[1][j], P.m[2][j]]), M.pt(Q, [0, 0, 0]), -1))); return { x: R[0], y: R[1], z: R[2], p: M.pt(Q, mul(P.t, CUBIE)), rms: P.rms }; };
  let cs = []; if (got.length && !lead?.layer) { const q = got[0].quad, cell = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 3; cs = C.solveCube(got, F, cx, cy).filter(P => P.rms < Math.max(1.2, cell * 0.1)).map(world); }
  // le facce danno la posa più precisa, ma l'orientamento lo decide l'inseguimento: una striscia che gira non deve far girare tutto il cubo
  if (lead) { const l = world(lead.P); cs = cs.filter(c => dot(c.x, l.x) + dot(c.y, l.y) + dot(c.z, l.z) > 2.75); if (!cs.length) cs = [l]; }
  if (!cs.length) return;
  const near = c => cube ? dot(c.x, cube.x) + dot(c.y, cube.y) + dot(c.z, cube.z) : 0;
  let b = cs[0]; if (cs[1] && cs[1].rms < cs[0].rms * 1.7 + 0.15 && near(cs[1]) > near(cs[0])) b = cs[1];
  const far = Math.hypot(...add(b.p, col(hm, 3), -1)); if (far < 0.15 || far > 0.85) return; // più lontano delle braccia: lettura sbagliata
  // uno scatto improvviso si accetta solo se dura: la mano non può spostare il cubo di tanto in un fotogramma
  if (cube && now - cube.seen < 500 && Math.hypot(...add(b.p, cube.p, -1)) > 0.07) { if (!leap || now - leap > 1000) leap = now; if (now - leap < 250) { cube.seen = now; return; } } leap = 0;
  anchor = b.p; anchorT = now;
  if (!cube || now - cube.seen > 500) { cube = { ...b, seen: now, at: tcap, v: [0, 0, 0] }; return; }
  if (headSpeed() > 1.2) { cube.seen = now; return; }   // testa in movimento rapido: tiene l'ultima posa buona
  const dt = Math.max(0.015, (tcap - cube.at) / 1000), v = add(mul(cube.v, 0.65), add(b.p, cube.raw || cube.p, -1), 0.35 / dt);
  const jump = Math.hypot(...add(b.p, cube.p, -1)), turn = 3 - near(b), k = Math.max(0.3, Math.min(1, jump / 0.012, 1), Math.min(1, turn / 0.05));
  const x = norm(add(mul(cube.x, 1 - k), b.x, k)), y0 = add(mul(cube.y, 1 - k), b.y, k), y = norm(add(y0, x, -dot(x, y0)));
  cube = { x, y, z: cross(x, y), p: add(mul(cube.p, 1 - k), b.p, k), raw: b.p, seen: now, at: tcap, v };
}

// ---- striscia che ruota (track.js): domanda per il worker e risposta ----
const tracker = new self.Striscia.Tracker(); let live = null, camAt = null; // live: ultimo esito buono {P, layer, t}
const steer = (T, P) => { const o = M.pt(T, [0, 0, 0]), c = [0, 1, 2].map(j => add(M.pt(T, [P.m[0][j], P.m[1][j], P.m[2][j]]), o, -1)); return { m: [0, 1, 2].map(i => c.map(v => v[i])), t: mul(M.pt(T, mul(P.t, CUBIE)), 1 / CUBIE) }; };
function question(t) {
  if (!['guide', 'check', 'done'].includes(guide.mode) || !guide.means) { tracker.reset(); live = null; return {}; }
  const h = headAt(t); if (!h) return {}; const Q = M.mul(h, camToHead()), T = camAt && M.mul(M.inv(Q), camAt); // posa di prima, vista da dove sta la testa ora
  const q = tracker.ask(guide.state, guide.move, T ? P => steer(T, P) : undefined); q.means = guide.means; if (stats.ms > 45 && jobId % 2) delete q.probe; return { q, Q }; // visore lento: cerca le mosse sbagliate un fotogramma sì e uno no
}
function strip(r, j, now) {
  if (!r?.still || !j.q || j.q.state !== guide.state || j.q.move !== guide.move) return;
  if (now - wholeAt > 2500) { if (live || tracker.P) { tracker.reset(); live = null; roi = null; } return; } // senza una faccia intera a conferma non può decidere nulla
  const o = tracker.feed(r, guide.move, now, j.q); camAt = j.Q; live = o.ok && o.P ? { P: o.P, layer: o.layer, t: now } : live && now - live.t < 300 ? live : null; guide.track(o, now);
  if (live?.t === now) { const { t } = o.P, F = cal.f * W, s = Math.min(W, F * 7.4 / t[2]); roi = { x: F * t[0] / t[2] + W / 2 - s / 2, y: F * t[1] / t[2] + H / 2 - s / 2, w: s, h: s, max: FOLLOW, min: 5 }; roiT = now; } // continua a guardare lì anche se le mani coprono le facce intere
}

// ---- segnale di inquadratura ----
let frameNow = { ok: false, text: 'Cubo non inquadrato' }, frameNext = '', frameN = 0, frameT = 0;
function framing(faces, now) {
  const say = (ok, text) => { if (frameNow.text !== text) { frameNow = { ok, text }; dirty = true; } };
  if (!faces.length) { if (now - frameT > (guide.mode === 'guide' ? 1200 : 600)) say(false, 'Cubo non inquadrato'); return; } // durante un giro le mani lo coprono per un attimo
  const p = faces.flatMap(f => f.quad), xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const edge = Math.max(...faces.map(f => Math.max(Math.hypot(f.quad[1][0] - f.quad[0][0], f.quad[1][1] - f.quad[0][1]), Math.hypot(f.quad[2][0] - f.quad[1][0], f.quad[2][1] - f.quad[1][1])))) / W, m = 0.06;
  const text = edge < 0.05 ? 'Avvicina il cubo' : edge > 0.3 ? 'Allontana il cubo' : x0 < W * m ? 'Sposta il cubo a destra' : x1 > W * (1 - m) ? 'Sposta il cubo a sinistra' : y0 < H * m ? 'Abbassa il cubo' : y1 > H * (1 - m) ? 'Alza il cubo' : 'Cubo inquadrato';
  frameT = now; frameN = text === frameNext ? frameN + 1 : 1; frameNext = text;
  if (frameN >= 3) say(text === 'Cubo inquadrato', text);
}

// ---- cubo virtuale: colori fermi. Lo strato gira una volta sola, quando la mossa è stata fatta davvero sul cubo reale. ----
const TURN = 300; let shown3 = '', spins = [], spin = null; // stato disegnato, mosse da mostrare, mossa in corso
function shownCube(now) {
  if (!['guide', 'check', 'done'].includes(guide.mode) || !guide.state) { shown3 = ''; spins = []; spin = null; return null; }
  if (!shown3) shown3 = guide.state;
  let end = shown3; if (spin) end = C.apply(end, spin.m); for (const m of spins) end = C.apply(end, m);
  if (end !== guide.state) { // una mossa, o due se ne sono state fatte due di fila; altrimenti (riallineamento lungo) si aggiorna e basta
    const one = s => C.MOVES.find(m => C.apply(s, m) === guide.state); let m = one(end), p = m ? [m] : null;
    if (!p) for (const a of C.MOVES) if ((m = one(C.apply(end, a)))) { p = [a, m]; break; }
    if (p) spins.push(...p); else { shown3 = guide.state; spins = []; spin = null; }
  }
  if (spin && now - spin.t >= TURN) { shown3 = C.apply(shown3, spin.m); spin = null; }
  if (!spin && spins.length) spin = { m: spins.shift(), t: now };
  if (!spin) return { state: shown3, layer: null };
  const x = Math.min(1, (now - spin.t) / TURN), q = C.turns(spin.m); return { state: shown3, layer: { f: spin.m[0], ang: (q === 3 ? 1 : -q) * Math.PI / 2 * x * x * (3 - 2 * x) } };
}

// ---- cubo virtuale: vista isometrica stabile, girata come il cubo vero ----
// Fra tutte le viste a tre quarti sceglie quella che mostra le stesse facce che si vedono sul cubo vero.
const VIEWS = [];
for (const f of C.FACES) for (const u of C.FACES) { const y = C.FR[f].n, z = C.FR[u].n; if (!dot(y, z)) for (const side of [-0.7, 0.7]) { const t = [cross(y, z), y, z]; VIEWS.push([0, 1, 2].map(i => rotAbout(rotAbout([t[0][i], t[1][i], t[2][i]], [0, 1, 0], side), [1, 0, 0], 0.55))); } }
let pose = VIEWS.find(t => t[0][0] > 0.7 && t[1][1] > 0.7), iso = null, poseNext = null, poseT = 0, posed = false;
function isometric(now, busy) {
  if (!busy && cube && now - cube.seen < 100 && headSpeed() < 0.6) {
    const z = norm(add(col(head, 3), cube.p, -1)), x = norm(cross([0, 1, 0], z)), V = [x, cross(z, x), z], A = [cube.x, cube.y, cube.z].map(a => V.map(v => dot(a, v)));
    const fit = t => dot(t[0], A[0]) + dot(t[1], A[1]) + dot(t[2], A[2]), best = VIEWS.reduce((a, b) => fit(b) > fit(a) ? b : a);
    // gira solo se il cubo vero è stato voltato in modo netto e resta così per un secondo: una posa letta male non deve muoverlo
    if (fit(best) < fit(pose) + 0.9) poseNext = null; else if (best !== poseNext) { poseNext = best; poseT = now; } else if (now - poseT > (posed ? 1000 : 200)) { posed = true; pose = best; poseNext = null; }
  } else if (cube && now - cube.seen > 600) poseNext = null;
  const want = pose; iso = iso ? iso.map((a, i) => add(mul(a, 0.88), want[i], 0.12)) : want;
  const x = norm(iso[0]), y = norm(add(iso[1], x, -dot(iso[1], x))); if (!(Math.abs(x[0]) <= 1 && Math.abs(y[0]) <= 1) || dot(x, want[0]) < -0.9) iso = want; else iso = [x, y, cross(x, y)];
  return iso;
}
// fra letture equivalenti di una faccia (cubo quasi in ordine) sceglie quella che continua l'orientamento di prima
let camWorld = null;
guide.closest = (d, alts) => {
  if (!cube || performance.now() - cube.seen > 1500 || !camWorld) return alts[0];
  let best = alts[0], b = -9; for (const a of alts) { const P = C.solveCube([{ ...d, f: a.f, k: a.k }], cal.f * W, W / 2, H / 2)[0]; if (!P) continue; const o = M.pt(camWorld, [0, 0, 0]), v = ['x', 'y', 'z'].reduce((n, e, j) => n + dot(norm(add(M.pt(camWorld, [P.m[0][j], P.m[1][j], P.m[2][j]]), o, -1)), cube[e]), 0); if (v > b) { b = v; best = a; } }
  return best;
};

// posa del cubo vero adesso: aggiunge il movimento fatto dopo lo scatto, solo se si sposta davvero
function onCube(now) {
  const s = Math.hypot(...cube.v), k = Math.max(0, Math.min(1, (s - 0.03) / 0.07)), t = Math.min(0.13, (now - cube.at) / 1000) * k;
  return M.from(cube.x, cube.y, cube.z, add(cube.p, cube.v, Math.min(t, 0.05 / Math.max(s, 1e-6))), CUBIE * 1.03);
}

// ---- foto: quello che vede la telecamera, i colori letti e il cubo virtuale nello stesso istante. Resta nella pagina, non viene inviata. ----
const VERSION = document.getElementById('ver')?.textContent || ''; let snapAt = -1e9;
function snap() {
  const c = document.createElement('canvas'), g = c.getContext('2d'), HEX = self.Disegno.HEX, G = self.Disegno, w = 800, h = Math.round(800 * H / W), dot9 = (x, y, s, f) => { for (let i = 0; i < 9; i++) f(i, x + (i % 3) * s, y + (i / 3 | 0) * s); };
  c.width = 1280; c.height = Math.max(h, 600) + 330; g.fillStyle = '#101418'; g.fillRect(0, 0, c.width, c.height); g.putImageData(eye.photo(w, h), 0, 0);
  const k = w / W, means = guide.means || C.REFLAB, letter = p => p ? C.nearest(C.lab(p), means) : '?', text = (s, x, y, px = 20) => { g.font = `600 ${px}px sans-serif`; g.fillStyle = '#fff'; g.fillText(s, x, y); };
  const cell = (rgb, l, x, y, s) => { g.fillStyle = rgb ? `rgb(${rgb.map(Math.round)})` : '#000'; g.fillRect(x, y, s - 2, s - 2); g.fillStyle = HEX[l] || '#888'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(x + s / 2 - 1, y + s / 2 - 1, s * 0.26, 0, 7); g.fill(); g.stroke(); g.fillStyle = 'UDLF'.includes(l) ? '#000' : '#fff'; g.font = `700 ${s * 0.34}px sans-serif`; g.textAlign = 'center'; g.fillText(l, x + s / 2 - 1, y + s * 0.61); g.textAlign = 'left'; };
  const live = performance.now() - faceAt < 400 ? seenFaces : [];
  g.lineWidth = 3; g.strokeStyle = '#ff4fd8'; for (const f of live) { g.beginPath(); f.quad.forEach(q => g.lineTo(q[0] * k, q[1] * k)); g.closePath(); g.stroke(); }
  const y0 = Math.max(h, 600);
  text('Lette ora (colore visto, colore capito)', 20, y0 + 30); live.forEach((f, i) => dot9(20 + i * 130, y0 + 45, 38, (j, x, y) => { cell(f.rgb[j], letter(f.rgb[j]), x, y, 38); if (!f.ok[j]) { g.strokeStyle = '#f00'; g.strokeRect(x + 2, y + 2, 32, 32); } }));
  text('Lettura iniziale delle sei facce', 20, y0 + 195); guide.shots.forEach((s, i) => dot9(20 + i * 125, y0 + 210, 36, (j, x, y) => cell(s.rgb[j], letter(s.rgb[j]), x, y, 36)));
  if (guide.state) {
    text('Cubo virtuale', 820, 30); const P = { m: [0, 1, 2].map(i => (iso || pose).map(a => a[i] * (i ? -1 : 1))), t: [0, 0, 9] };
    G.cube(g, { m: P.m, t: P.t }, { f: 560, cx: 1040, cy: 190 }, guide.state, null); [['U', 1, 0], ['L', 0, 1], ['F', 1, 1], ['R', 2, 1], ['B', 3, 1], ['D', 1, 2]].forEach(([f, a, b]) => dot9(830 + a * 108, 360 + b * 108, 34, (j, x, y) => cell(null, guide.state['URFDLB'.indexOf(f) * 9 + j], x, y, 34)));
  }
  [`${VERSION} · ${guide.mode} · mossa ${guide.idx + 1}/${guide.plan.length}: ${guide.move || '-'}`, `Prossime: ${guide.plan.slice(guide.idx, guide.idx + 8).join(' ')}`, `${frameNow.text} · luce ${Math.round(light)}`, `${stats.cam} img/s · ${stats.hz} letture/s · ${Math.round(stats.loop)} ms`, guide.note || ''].forEach((s, i) => text(s, 820, y0 + 120 + i * 32, 19));
  snapAt = performance.now(); beep(1175, 1568);
  const n = `clobik-${new Date().toISOString().slice(5, 19).replace(/[:T]/g, '-')}.png`;
  c.toBlob(b => { if (!b) return; showPhoto(n, b); album('readwrite', o => { o.put(b, n); const q = o.getAllKeys(); q.onsuccess = () => q.result.slice(0, -6).forEach(k => o.delete(k)); }); }, 'image/png');
}
// le ultime sei foto restano nella memoria del browser anche se la pagina si ricarica
const album = (mode, f) => new Promise(ok => { const q = indexedDB.open('clobik-foto', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onerror = () => ok(null); q.onsuccess = () => { try { const t = q.result.transaction('f', mode), r = f(t.objectStore('f')); t.oncomplete = () => { q.result.close(); ok(r?.result); }; t.onerror = () => ok(null); } catch { ok(null); } }; });
function showPhoto(n, b) {
  const box = document.createElement('figure'), img = new Image(), url = URL.createObjectURL(b), a = document.createElement('a'); img.src = url; img.alt = `Foto di controllo ${n}`; a.href = url; a.download = n; a.textContent = 'Scarica'; a.className = 'act'; box.append(img, a);
  const file = new File([b], n, { type: 'image/png' }), more = (t, f) => { const q = document.createElement('button'); q.className = 'act'; q.textContent = t; q.onclick = async () => { try { await f(); if (t !== 'Elimina') q.textContent = 'Fatto'; } catch (e) { if (e.name !== 'AbortError') q.textContent = 'Non riuscito'; } }; box.append(q); };
  if (self.ClipboardItem) more('Copia', () => navigator.clipboard.write([new ClipboardItem({ 'image/png': b })])); if (navigator.canShare?.({ files: [file] })) more('Condividi', () => navigator.share({ files: [file] }));
  more('Elimina', async () => { await album('readwrite', o => o.delete(n)); box.remove(); $('photos').hidden = !$('shots').children.length; });
  $('shots').prepend(box); while ($('shots').children.length > 6) $('shots').lastChild.remove(); $('photos').hidden = false;
}
(async () => { const l = []; await album('readonly', o => { o.openCursor().onsuccess = e => { const c = e.target.result; if (c) { l.push([c.key, c.value]); c.continue(); } }; }); l.forEach(([k, b]) => showPhoto(k, b)); })();

// ---- pannello ----
const pc = document.createElement('canvas'); pc.width = 1024; pc.height = Math.round(1024 * PH / PW); const pg = pc.getContext('2d');
let anchor = null, anchorT = 0, panel = null, moving = true, hover = null, buttons = [];
function words() {
  if (performance.now() - snapAt < 2500) return ['Foto presa', 'Esci dall’AR: è in cima alla pagina.'];
  if (align) return ['Allinea il cubo virtuale', cube && performance.now() - cube.seen < 1000 ? 'Pizzica e trascina finché combacia: anche avanti e indietro. Poi Salva.' : 'Tieni il cubo fermo e ben visibile.'];
  const n = guide.shots.length;
  if (guide.mode === 'scan') {
    const t = performance.now();
    if (t - Math.max(liveAt, startAt) > 3000) return ['Telecamera ferma', 'La sto riaprendo…'];
    if (light < 12) return ['Immagine troppo buia', 'Accendi una luce: nel riquadro devi vedere bene il cubo.'];
    if (!guide.note && !guide.covered && t - Math.max(faceAt, startAt) > 3500) return [n ? `${n} facce lette su 6` : 'Non vedo ancora il cubo', 'Gira una faccia verso di te e tieni le dita sui bordi.'];
  }
  if (guide.mode === 'scan') return [n ? `${n} facce lette su 6` : 'Guarda il cubo', guide.covered ? 'Sposta le dita: una casella è coperta.' : guide.note || (n ? 'Giralo e mostrami le altre, in qualsiasi ordine.' : 'Tienilo davanti a te, a circa 35 cm.')];
  if (guide.mode === 'solving') return ['Calcolo la soluzione…', ''];
  if (guide.mode === 'check') return ['Mosse finite', guide.note || 'Fammi vedere due facce vicine, intere: controllo che sia in ordine.'];
  if (guide.mode === 'done') return ['Cubo risolto!', guide.plan.length ? `Fatto in ${guide.plan.length} mosse.` : 'Era già in ordine: mescolalo e tocca Nuovo cubo.'];
  if (guide.doubt && guide.help) return ['Non ritrovo il filo', 'Mostrami altre due o tre facce con calma. Se non basta, tocca Rileggi.'];
  if (guide.doubt) return ['Un attimo, mi riallineo', 'Non girare gli strati: fammi vedere bene il cubo da un altro lato.'];
  const m = guide.move, t = C.turns(m);
  const what = `Faccia ${NAME[m[0]]}: ${t === 2 ? 'mezzo giro' : t === 3 ? 'antiorario' : 'orario'}`;
  // da questa parte la mossa non si vedrebbe: prima di farla serve la faccia giusta verso le telecamere
  if (frameNow.ok && guide.canSee === false) return [`Mostrami la faccia ${NAME[m[0]]}`, `Da qui non vedrei la mossa. Poi: ${what.toLowerCase()}.`];
  return [what, guide.note || `Mossa ${guide.idx + 1} di ${guide.plan.length}`];
}
let lastKey = '';
function paint(gl) {
  const [a, b] = words(), inGuide = guide.mode === 'guide', scan = guide.mode === 'scan', done = guide.mode === 'done', check = guide.mode === 'check';
  const items = align ? [['zero', 'Azzera'], ['salva', 'Salva']] : done ? [['nuovo', 'Nuovo cubo']] : inGuide ? [['sopra', over ? 'Accanto' : 'Sovrapponi'], over ? ['allinea', 'Allinea'] : ['nuovo', 'Rileggi'], ['back', 'Indietro'], ['next', 'Fatto']] : check ? [['nuovo', 'Rileggi'], ['back', 'Indietro']] : scan ? [['nuovo', 'Ricomincia']] : [];
  const key = [a, b, hover, guide.mode, guide.shots.length, guide.idx, frameNow.text, over, align].join('|'); if (key === lastKey && !dirty) return; lastKey = key; dirty = false;
  const g = pg, W = pc.width, H = pc.height, signal = scan || inGuide || check, tint = frameNow.ok ? '#2fe07f' : '#ffd500'; g.clearRect(0, 0, W, H);
  g.fillStyle = '#0046ad'; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, 40); g.fill(); if (signal) { g.strokeStyle = tint; g.lineWidth = 14; g.stroke(); }
  const x = 44, room = W - x - 40; g.textBaseline = 'alphabetic';
  const fit = (s, px, wt) => { do g.font = `${wt} ${px}px Rubik, sans-serif`; while (g.measureText(s).width > room && (px -= 2) > 20); };
  if (signal) { // il segnale: colore, simbolo e parole
    g.font = '700 34px Rubik, sans-serif'; const w = g.measureText(frameNow.text).width + 84; g.fillStyle = tint; g.beginPath(); g.roundRect(x, 34, w, 56, 28); g.fill();
    g.fillStyle = g.strokeStyle = '#06210f'; g.fillText(frameNow.text, x + 62, 74); g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.beginPath();
    if (frameNow.ok) { g.moveTo(x + 24, 63); g.lineTo(x + 33, 73); g.lineTo(x + 48, 51); } else { g.moveTo(x + 36, 48); g.lineTo(x + 36, 63); g.moveTo(x + 36, 76); g.lineTo(x + 36, 76.1); } g.stroke();
    g.fillStyle = '#cfe0ff'; g.font = '500 23px Rubik, sans-serif'; g.textAlign = 'right'; g.fillText(`${stats.cam} immagini/s · ${stats.hz} letture/s · ${Math.round(stats.loop)} ms`, W - 192, 70); g.textAlign = 'left';
  }
  g.fillStyle = '#fff'; fit(a, 66, 800); g.fillText(a, x, signal ? 168 : 110); g.fillStyle = '#cfe0ff'; fit(b, 38, 500); g.fillText(b, x, signal ? 224 : 166);
  if (scan) for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) { const s = guide.shots[i]; g.fillStyle = s ? s.rgb[j] ? `rgb(${s.rgb[j].map(Math.round)})` : '#000' : '#00296b'; g.fillRect(x + i * 108 + (j % 3) * 31, 256 + (j / 3 | 0) * 31, 29, 29); }
  const bw = done || scan || align ? 260 : 222, gap = 14, bx = W - 40 - items.length * bw - (items.length - 1) * gap;
  buttons = items.map(([id, label], i) => { const r = { id, x: bx + i * (bw + gap), y: 256, w: bw, h: 96 }, main = id === 'next' || id === 'salva' || done; g.fillStyle = hover === id ? '#fff' : main ? '#ff4fd8' : '#00296b'; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 24); g.fill(); g.fillStyle = hover === id || main ? '#14021a' : '#fff'; g.font = `600 36px Rubik, sans-serif`; g.textAlign = 'center'; g.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 12); g.textAlign = 'left'; return r; });
  { const r = { id: 'foto', x: W - 172, y: 30, w: 132, h: 66 }; buttons.push(r); g.fillStyle = hover === 'foto' ? '#fff' : '#00296b'; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 22); g.fill(); g.fillStyle = hover === 'foto' ? '#14021a' : '#fff'; g.font = '600 32px Rubik, sans-serif'; g.textAlign = 'center'; g.fillText('Foto', r.x + r.w / 2, 75); g.textAlign = 'left'; }
  gl.setPanel(pc);
}
let wantSnap = false;
function press(id) {
  if (id === 'next') guide.next(false); else if (id === 'back') guide.back(); else if (id === 'foto') wantSnap = true; else if (id === 'sopra') { over = !over; keep('clobik-sopra', +over); beep(550); } else if (id === 'allinea') { align = true; beep(550); }
  else if (id === 'salva') { align = false; keep('clobik-cal', JSON.stringify(cal)); beep(880); } else if (id === 'zero') for (const k of TUNED) cal[k] = CAL0[k];
  else if (id === 'nuovo') { guide.reset(); beep(440); }
  dirty = true;
}
function placePanel(now) {
  const hp = col(head, 3), fwd = norm([-head[8], 0, -head[10]]);
  // distanza fissa: se seguisse quella misurata del cubo vero, una lettura sbagliata lo farebbe allontanare
  // di fronte, sulla linea dello sguardo verso le mani: il cubo virtuale appena sopra di esse e più lontano, il pannello sopra il cubo
  const near = anchor && now - anchorT < 2500, down = near ? add(anchor, hp, -1) : add(fwd, [0, 1, 0], -0.45), side = norm(cross(fwd, [0, 1, 0])), low = Math.max(-0.75, Math.min(-0.1, Math.atan2(down[1], Math.hypot(down[0], down[2])) + RISE)), flat = norm([down[0], 0, down[2]]);
  let goal = add(hp, add(mul(flat, Math.cos(low)), [0, 1, 0], Math.sin(low)), FAR);
  if (guide.mode === 'guide') goal = add(goal, [0, 1, 0], PH / 2 + BIG * 2.6 + 0.012); else goal = add(goal, side, 0.08);
  if (!panel) panel = { p: goal }; const d = Math.hypot(...add(goal, panel.p, -1));
  if (d > 0.08) moving = true; else if (d < 0.008) moving = false; if (moving) panel.p = add(mul(panel.p, 0.88), goal, 0.12);
  const z = norm(add(hp, panel.p, -1)), x = norm(cross([0, 1, 0], z)); panel.m = M.from(x, cross(z, x), z, panel.p);
}
const hit = (x, y) => { const px = (x / PW + 0.5) * pc.width, py = (0.5 - y / PH) * pc.height; return buttons.find(b => px > b.x - 8 && px < b.x + b.w + 8 && py > b.y - 8 && py < b.y + b.h + 8)?.id ?? (px > 0 && px < pc.width && py > 0 && py < pc.height ? '' : null); }; // '' = sul pannello ma non su un pulsante

// ---- mani e controller ----
let touch = null, drag = null; const inputs = new Map();
function hands(frame, now) {
  const inv = M.inv(panel.m); let ray1 = null, tip = null;
  for (const s of session.inputSources) {
    const joint = s.hand?.get('index-finger-tip'), jp = joint && frame.getJointPose?.(joint, space);
    if (jp) { const q = M.pt(inv, col(jp.transform.matrix, 3)); if (Math.abs(q[2]) < 0.018) { const id = hit(q[0], q[1]); if (id) tip = id; } }
    const ray = frame.getPose(s.targetRaySpace, space); let id = null;
    if (ray) { const o = M.pt(inv, col(ray.transform.matrix, 3)), e = M.pt(inv, add(col(ray.transform.matrix, 3), col(ray.transform.matrix, 2), -1)), dz = e[2] - o[2]; if (dz < -1e-3 && o[2] > 0) { const t = -o[2] / dz; id = hit(o[0] + (e[0] - o[0]) * t, o[1] + (e[1] - o[1]) * t); } }
    inputs.set(s, id); if (id) { ray1 = id; s0 = { s, id, t: performance.now() }; }
    if (align && drag?.s === s) { // la mano sposta il cubo virtuale: destra/sinistra, su/giù, vicino/lontano
      const g = frame.getPose(s.gripSpace || s.targetRaySpace, space);
      if (g) { const p = M.pt(M.inv(head), col(g.transform.matrix, 3)); if (drag.p && cube) { const z = Math.max(0.2, Math.hypot(...add(cube.p, col(head, 3), -1))); cal.yaw -= (p[0] - drag.p[0]) / z; cal.pitch -= (p[1] - drag.p[1]) / z; cal.f *= 1 - (p[2] - drag.p[2]) / z; for (const k of TUNED) cal[k] = Math.max(CAL0[k] - 0.3, Math.min(CAL0[k] + 0.3, cal[k])); } drag.p = p; }
    }
  }
  hover = tip || ray1;
  if (tip) { if (touch?.id !== tip) touch = { id: tip, t: now, done: false }; else if (!touch.done && now - touch.t > 90) { touch.done = true; press(tip); } } else if (touch && now - touch.t > 250) touch = null;
}
let s0 = null; // ultimo pulsante puntato: il pannello può spostarsi proprio mentre si preme
const onSelect = e => { const s = e.inputSource, id = inputs.get(s) || (!align && s0?.s === s && performance.now() - s0.t < 300 ? s0.id : ''); if (id && !touch) press(id); };

// ---- ciclo AR ----
let lost = false, startAt = 0, session = null, space = null, gl = null, layer = null;
const PV = 0.12; const broken = new Set(); // altezza del riquadro della telecamera, sempre visibile accanto al pannello
const safe = (what, f) => { try { f(); } catch (e) { if (!broken.has(what)) { broken.add(what); log(`Errore in AR (${what}): ${e.message}`); } } }; // un errore in un pezzo non deve far sparire il resto
function draw(t, frame) {
  session.requestAnimationFrame(draw);
  const now = performance.now(), vp = frame.getViewerPose(space); if (!vp) return; safe('telecamera', () => push(now)); measure(now);
  const o = vp.transform; head = quatM(o.orientation, o.position); hist.push({ t: now, m: head }); if (hist.length > 60) hist.shift();
  // senza immagini l'AR è inutile: torna alla pagina, dove il permesso si può dare
  if (guide.mode === 'scan' && (now - Math.max(liveAt, startAt) > 14000 || stats.again > 4)) { lost = true; session.end().catch(() => { }); return; }
  placePanel(now); safe('mani', () => hands(frame, now)); safe('pannello', () => paint(gl)); if (wantSnap) { wantSnap = false; safe('foto', snap); }
  const g = gl.g; let big = null, on = null;
  const sh = shownCube(now);
  if (sh) {
    const m = guide.move, c = new Mesh(), R = isometric(now, !!sh.layer);
    const face = M.mul(M.from(col(panel.m, 0), col(panel.m, 1), col(panel.m, 2), [0, 0, 0]), M.from(...R, [0, 0, 0]));
    big = M.from(col(face, 0), col(face, 1), col(face, 2), M.pt(panel.m, [0, -PH / 2 - BIG * 2.6 - 0.012, 0]), BIG);
    S.cube(c, sh.state, sh.layer); if (m && !guide.doubt && !sh.layer) S.arrows(c, m, now, M.pt(M.inv(big), col(head, 3))); gl.upload('big', c);
    if (m && over && cube && now - cube.seen < 400) { on = onCube(now); const o = new Mesh(); const y = live && live.layer && now - live.t < 250 ? live.layer : null; S.cube(o, guide.state, y ? { f: y.f, ang: y.th } : null); gl.upload('on', o); }
  }
  // riquadro con quello che vede la telecamera, e il contorno delle facce trovate
  const pw = PV * W / H, pv = M.from(col(panel.m, 0), col(panel.m, 1), col(panel.m, 2), M.pt(panel.m, [-(PW + pw) / 2 - 0.012, 0, 0])), marks = new Mesh(), Z = [0, 0, 1], at = ([x, y]) => [(x / W - 0.5) * pw, (0.5 - y / H) * PV, 0.002];
  const bx = pw / 2 + 0.002, by = PV / 2 + 0.002, corner = [[-bx, -by, 0], [bx, -by, 0], [bx, by, 0], [-bx, by, 0]]; for (let i = 0; i < 4; i++) marks.line(corner[i], corner[(i + 1) % 4], Z, 0.002, frameNow.ok ? [0.18, 0.88, 0.5] : [1, 0.84, 0]);
  if (now - faceAt < 250) for (const f of seenFaces) for (let i = 0; i < 4; i++) marks.line(at(f.quad[i]), at(f.quad[(i + 1) % 4]), Z, 0.0008, S.PINK);
  gl.upload('marks', marks);
  g.bindFramebuffer(g.FRAMEBUFFER, layer.framebuffer); g.clearColor(0, 0, 0, 0); g.enable(g.DEPTH_TEST); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
  for (const v of vp.views) {
    const w = layer.getViewport(v); g.viewport(w.x, w.y, w.width, w.height); const VP = M.mul(v.projectionMatrix, v.transform.inverse.matrix);
    gl.drawPanel(M.mul(VP, panel.m), PW, PH); if (big) gl.draw('big', M.mul(VP, big)); if (on) gl.draw('on', M.mul(VP, on));
    const pm = M.mul(VP, pv); eye.draw(pm, pw, PV); gl.draw('marks', pm);
  }
}
async function enter() {
  const init = { requiredFeatures: ['local'], optionalFeatures: ['hand-tracking'] };
  session = await navigator.xr.requestSession('immersive-ar', init);
  try {
    gl ||= new S.GL(document.createElement('canvas')); await gl.g.makeXRCompatible?.(); eye ||= new S.Eye(gl);
    layer = new XRWebGLLayer(session, gl.g, { antialias: true, alpha: true }); await session.updateRenderState({ baseLayer: layer, depthNear: 0.05, depthFar: 20 });
    space = await session.requestReferenceSpace('local');
    const r = session.supportedFrameRates; if (r?.length) session.updateTargetFrameRate?.([...r].filter(x => x <= 90).sort((a, b) => b - a)[0] || r[0]).catch(() => { });
    session.addEventListener('select', onSelect);
    session.addEventListener('selectstart', e => { if (align && !inputs.get(e.inputSource)) drag = { s: e.inputSource, p: null }; });
    session.addEventListener('selectend', () => { drag = null; });
    session.addEventListener('end', () => { align = false; drag = null; session = null; cube = null; panel = null; hist.length = 0; touch = null; iso = null; posed = false; shown3 = ''; log(`In AR: telecamera ${stats.cam}/s (${stats.via || 'nessuna immagine'}), letture ${stats.hz}/s, calcolo ${Math.round(stats.ms)} ms, ritardo ${Math.round(stats.loop)} ms, scatto ${Math.round(stats.age)} ms prima, riaperture ${stats.again}`); if (lost) { lost = false; closeCam(); note(HELP.Ferma); } ui(); if (snapAt > startAt) $('photos').scrollIntoView(); });
    ac ||= new AudioContext(); ac.resume?.(); dirty = true; broken.clear(); for (const d of dets) d.job = null; grabbed = frameNo; stats.again = 0; startAt = performance.now(); session.requestAnimationFrame(draw);
  } catch (e) { session?.end().catch(() => { }); throw e; }
}

// ---- pagina di avvio ----
let supported = false;
const log = t => { const d = document.createElement('div'); d.textContent = t; $('log').append(d); $('more').hidden = false; };
const note = t => { $('note').textContent = t; };
const PERM = 'Tocca il lucchetto accanto all’indirizzo, attiva «Headset cameras» e ricarica la pagina. In alternativa: Impostazioni del visore, Privacy e sicurezza, Browser.';
const HELP = {
  Sospesa: 'Il browser non ha risposto alla richiesta. Cerca una finestra del permesso aperta, anche dietro a questa, e riprova. Se non c’è: ' + PERM,
  NotAllowedError: 'Il permesso è stato negato. ' + PERM,
  Virtuale: 'Il visore mostra al browser solo la telecamera dell’avatar. Segui i passi qui sotto.',
  Nera: 'La telecamera dà solo immagini nere. Attiva la vista della stanza nel visore e riprova, oppure prova a entrare comunque. Se non basta: ' + PERM,
  Ferma: 'La telecamera non invia immagini. Chiudi le altre app che la usano e riprova. Se non basta: ' + PERM,
  NotReadableError: 'La telecamera risulta occupata. Chiudi le altre schede con Clobik e le app che usano la telecamera, poi riprova. Se continua, riavvia il visore.',
};
function ui() {
  if (camOk) $('steps').hidden = true;
  const ready = camOk && stream?.getVideoTracks()[0]?.readyState === 'live';
  $('go').textContent = !supported || ready ? guide.mode === 'guide' ? `Riprendi dalla mossa ${guide.idx + 1} di ${guide.plan.length}` : 'Entra in AR' : 'Attiva la telecamera';
  if (ready) $('force').hidden = true; $('go').disabled = !supported; video.hidden = !ready; $('hero').hidden = ready;
}
let asking = false, tries = 0;
async function camera() {
  if (asking) { note('Sto ancora aspettando la risposta del browser. Cerca la finestra del permesso.'); return; }
  asking = true; $('log').replaceChildren(); log(`Tentativo ${++tries}`); $('go').textContent = 'Aspetto la telecamera…'; note('Se compare una richiesta, spunta «Headset cameras» e tocca Consenti.');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw fail('Assente');
    try { log(`Permesso del sito: ${(await navigator.permissions.query({ name: 'camera' })).state}`); } catch { }
    await openCam(); note('La telecamera funziona: qui vedi la sua immagine. Ora puoi entrare in AR.');
  } catch (e) {
    log(`Errore: ${e?.name || e}${e?.message && e.message !== e.name ? ` (${e.message})` : ''}`);
    const maybe = stream && ['Nera', 'Ferma'].includes(e?.name); if (!maybe) closeCam(); $('force').hidden = !maybe;
    note(`Tentativo ${tries} non riuscito. ${HELP[e?.name] || `Telecamera non disponibile (${e?.name || e}).`}`); $('more').open = true; $('steps').hidden = e?.name !== 'Virtuale';
  }
  asking = false; ui();
}
$('go').onclick = async () => {
  // due tocchi distinti: prima il permesso nella pagina, poi l'AR
  if (!camOk || stream?.getVideoTracks()[0]?.readyState !== 'live') return camera();
  start();
};
$('force').onclick = () => start();
async function start() {
  $('go').disabled = true; note('');
  try { await enter(); } catch (e) { note(`Sessione AR non avviata (${e?.message || e}). Riprova.`); }
  ui();
}
addEventListener('pagehide', () => { if (!session) closeCam(); }); // non lascia la telecamera occupata per la prossima apertura
addEventListener('pageshow', e => { if (e.persisted) ui(); });
addEventListener('error', e => { log(`Errore nella pagina: ${e.message}`); $('more').open = true; });
addEventListener('unhandledrejection', e => { log(`Errore nella pagina: ${e.reason?.message || e.reason}`); });
navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (!$('steps').hidden && !asking && !session) camera(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('steps').hidden && !asking && !session) camera(); });
(async () => {
  try { supported = !!await navigator.xr?.isSessionSupported('immersive-ar'); } catch { }
  ui(); if (!supported) note('Apri questa pagina nel browser del Meta Quest 3 per usarla.');
  document.fonts?.load('800 40px Rubik').then(() => { dirty = true; }, () => { });
  try { if (supported && (await navigator.permissions.query({ name: 'camera' })).state === 'granted') await camera(); } catch { }
})();
self.__cubo = { pc, get live() { return live; }, get shown() { return { state: shown3, spin: !!spin, pose }; }, get frame() { return frameNow; }, get hover() { return hover; }, PW, PH, guide, stats, get cube() { return cube; }, get on() { return cube && onCube(performance.now()); }, get align() { return align; }, get over() { return over; }, cal, press, get session() { return session; }, get panel() { return panel; }, get roi() { return roi; } };

// cubo animato nella pagina
const D = self.Disegno, HM = ['R', "U'", 'F', 'L2', 'D', "B'"], VF = { R: ['F', 0], U: ['F', 0], F: ['F', 0], L: ['L', 0], D: ['F', 2], B: ['B', 0] };
let hs = ['R', 'U', 'F'].reduce(C.apply, C.SOLVED), hi = 0, ht = performance.now(); const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function hero(now) {
  if (!session && !$('hero').hidden) {
    const c = $('hero'), r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), W = Math.round(r.width * d), H = Math.round(r.height * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    if (!calm && now - ht > 2200) { hs = C.apply(hs, HM[hi]); hi = (hi + 1) % HM.length; ht = now; }
    const g = c.getContext('2d'), mv = HM[hi], q = C.turns(mv), cam = { f: Math.min(W, H) * 1.7, cx: W / 2, cy: H / 2 }, P = D.look(...VF[mv[0]], 32, -26, 9.6), x = calm ? 0 : Math.max(0, Math.min(1, (now - ht - 500) / 1100)), e = x * x * (3 - 2 * x);
    g.clearRect(0, 0, W, H); D.cube(g, P, cam, hs, e ? { f: mv[0], ang: (q === 3 ? 1 : -q) * Math.PI / 2 * e } : null); D.arrows(g, P, cam, mv, calm ? 400 : now);
  }
  requestAnimationFrame(hero);
}
requestAnimationFrame(hero);
}
