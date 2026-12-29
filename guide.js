// Logica di scansione e guida: riceve le facce viste, decide lo stato. Senza grafica e senza WebXR.
(function (root) {
'use strict';
const C = root.Cubo;
const rot9 = a => [6, 3, 0, 7, 4, 1, 8, 5, 2].map(i => a[i]);
const labs = rgb => rgb.map(C.lab);
// distanza media fra due facce, solo sulle caselle leggibili in entrambe (un dito può coprirne qualcuna)
const gap = (a, b, ok) => { let s = 0, n = 0; for (let i = 0; i < 9; i++) if (a[i] && ok[i]) { s += C.dist(a[i], b[i]); n++; } return n < 5 ? 99 : s / n; };

class Guide {
  constructor(solve, onChange) { this.solve = solve; this.onChange = onChange; this.reset(); }
  reset() { this.mode = 'scan'; this.shots = []; this.cand = []; this.pairs = []; this.state = ''; this.plan = []; this.idx = 0; this.means = null; this.note = ''; this.agree = 0; this.wrong = ['', 0]; this.mute = 0; this.run = (this.run || 0) + 1; }
  get move() { return this.mode === 'guide' ? this.plan[this.idx] : null; }

  // faces: [{rgb, ok, n, quad, pts}] -> stesse facce con f, k quando identificate
  see(faces, now) {
    if (this.mode === 'scan') { this.scan(faces, now); return []; }
    if (this.mode === 'guide' || this.mode === 'done') return this.follow(faces, now);
    return [];
  }
  fill(c, h) {
    h.x.forEach((p, i) => { if (h.ok[i]) { c.num[i]++; p.forEach((v, j) => { c.sum[i][j] += v; }); } });
    c.rgb = c.sum.map((p, i) => c.num[i] >= 4 ? p.map(v => v / c.num[i]) : null); c.L = c.sum.map((p, i) => c.num[i] ? C.lab(p.map(v => v / c.num[i])) : null);
    if (c.seen !== undefined) { c.L = c.rgb.map(p => p && C.lab(p)); if (!c.rgb.includes(null)) this.dirtyShots = true; }
  }
  scan(faces, now) {
    this.cand = this.cand.filter(c => now - c.t < 7000);
    for (const d of faces) {
      if (d.n < 7) continue;
      let L = labs(d.rgb), x = d.rgb, ok = d.ok.map((v, i) => v || i === 4); const turned = [];
      for (let k = 0; k < 4; k++) { turned.push({ L, x, ok, k }); L = rot9(L); x = rot9(x); ok = rot9(ok); }
      const best = (list, max) => { let r = null; list.forEach((s, i) => turned.forEach(t => { const g = gap(s.L, t.L, t.ok); if (g < max) { max = g; r = { s, i, ...t }; } })); return r; };
      const old = best(this.shots, 12);
      if (old) { d.known = true; d.shot = old.i; d.turn = old.k; old.s.seen++; if (old.s.L.includes(null)) this.fill(old.s, old); continue; }
      const c4 = turned[0].L[4];
      if (this.shots.some(s => C.dist(s.L[4], c4) < 13 && C.nearest(s.L[4], C.REFLAB) === C.nearest(c4, C.REFLAB))) continue;
      const hit = best(this.cand, 8), c = hit?.s || { sum: d.rgb.map(() => [0, 0, 0]), num: Array(9).fill(0), t: now }, h = hit || turned[0];
      if (!hit) this.cand.push(c);
      c.t = now; this.fill(c, h);
      // completa, oppure con una sola casella sempre coperta da un dito: quella si deduce
      if (c.num.filter(n => n >= 4).length === 9 || (Math.max(...c.num) >= 9 && c.num.filter(n => n >= 5).length >= 7 && c.num[4] >= 5)) {
        this.cand = this.cand.filter(q => q !== c); c.seen = 0; c.L = c.rgb.map(p => p && C.lab(p)); this.dirtyShots = true; this.shots.push(c); d.known = true; d.shot = this.shots.length - 1; d.turn = h.k; this.onChange('face'); if (this.shots.length === 6) break;
      }
    }
    // una faccia quasi completa con una casella sempre coperta: chiede di spostare le dita
    const stuck = this.cand.some(c => c.num.filter(n => n >= 4).length >= 6 && Math.max(...c.num) > 25);
    if (stuck !== !!this.covered) { this.covered = stuck; this.onChange('cover'); }
    // facce viste insieme: ricorda chi confina con chi, così l'orientamento non è mai ambiguo
    const id = faces.filter(d => d.shot !== undefined), mid = d => d.quad.reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0]);
    for (const a of id) for (const b of id) if (a.shot !== b.shot) {
      const [ca, cb] = [mid(a), mid(b)], q = a.quad, ux = q[1][0] - q[0][0], uy = q[1][1] - q[0][1], vx = q[3][0] - q[0][0], vy = q[3][1] - q[0][1], x = cb[0] - ca[0], y = cb[1] - ca[1], det = ux * vy - uy * vx;
      const U = (x * vy - y * vx) / det, V = (ux * y - uy * x) / det;
      if (Math.max(Math.abs(U), Math.abs(V)) < 1.6 * Math.min(Math.abs(U), Math.abs(V))) continue;
      const side = Math.abs(U) > Math.abs(V) ? (U > 0 ? 0 : 2) : (V > 0 ? 1 : 3); this.pairs.push([a.shot, (side + a.turn) % 4, b.shot]);
    }
    if (this.shots.length === 6 && this.dirtyShots && this.shots.reduce((n, s) => n + s.rgb.filter(p => !p).length, 0) <= 4) { this.dirtyShots = false; this.finish(); }
  }
  async finish() {
    const r = C.classify(this.shots.map(s => s.rgb), this.pairs), run = this.run;
    if (r.unsure) { this.note = 'Quasi fatto: mostrami le caselle coperte.'; return this.onChange('cover'); }
    if (!r.solved) { // scarta solo la faccia vista meno volte: di solito è quella letta male
      const w = this.shots.reduce((m, q, i, a) => q.seen < a[m].seen ? i : m, 0); this.shots.splice(w, 1);
      this.pairs = this.pairs.filter(p => p[0] !== w && p[2] !== w).map(([a, d, b]) => [a - (a > w), d, b - (b > w)]);
      this.shots.forEach(q => { q.seen = q.seen >> 1; }); this.cand = []; this.dirtyShots = true; this.fails = (this.fails || 0) + 1;
      if (this.fails > 6) { this.reset(); this.fails = 0; }
      this.note = 'Una faccia non torna: mostramele ancora.'; return this.onChange('retry');
    }
    this.mode = 'solving'; this.means = r.means; this.state = r.solved.state; this.onChange('solving');
    try { const plan = await this.solve(this.state); if (run !== this.run) return; this.plan = plan; }
    catch { if (run !== this.run) return; this.reset(); this.note = 'Calcolo non riuscito. Riprovo con una nuova lettura.'; return this.onChange('retry'); }
    this.note = ''; this.idx = 0; this.mode = this.plan.length ? 'guide' : 'done'; this.settle(); this.onChange('ready');
  }
  settle() { this.agree = 0; this.wrong = ['', 0]; this.mute = performance.now() + 150; }
  next(auto) {
    if (this.mode !== 'guide') return;
    this.state = C.apply(this.state, this.plan[this.idx++]); this.note = '';
    if (this.idx >= this.plan.length) this.mode = 'done';
    this.settle(); this.onChange(this.mode === 'done' ? 'done' : auto ? 'auto' : 'next');
  }
  back() {
    if (this.mode === 'scan') { this.shots.pop(); this.cand = []; this.pairs = this.pairs.filter(p => p[0] < this.shots.length && p[2] < this.shots.length); return this.onChange('back'); }
    if (!this.idx) return;
    const m = this.plan[--this.idx]; this.state = C.apply(this.state, C.makeMove(m[0], -C.turns(m))); this.mode = 'guide'; this.note = ''; this.settle(); this.onChange('back');
  }
  // somma delle caselle diverse, faccia per faccia
  score(state, seen) { let miss = 0; const at = [], used = new Set(); for (const s of seen) { const m = C.match(state, s.labels, s.ok, [...C.FACES].filter(f => !used.has(f))); used.add(m.f); miss += m.miss; at.push(m); } return { miss, at }; }
  follow(faces, now) {
    const seen = faces.map(d => ({ ...d, labels: d.rgb.map(c => C.nearest(C.lab(c), this.means)) }));
    if (!seen.length) return [];
    const a = this.score(this.state, seen), after = this.move && C.apply(this.state, this.move), b = after ? this.score(after, seen) : { miss: 99, at: [] };
    const pick = a.miss <= b.miss ? a : b;
    // tiene solo le facce che combaciano: danno la posa del cubo
    const out = []; seen.forEach((d, i) => { const m = pick.at[i]; if (m.miss <= 1) out.push({ ...d, f: m.f, k: m.k }); });
    if (!this.move || now < this.mute) return out;
    const full = seen.filter(d => d.n >= 7).length;
    this.agree = b.miss === 0 && full && a.miss >= 2 ? this.agree + 1 : Math.max(0, this.agree - 1);
    if (this.agree >= 3) { this.next(true); return out; }
    this.canSee = out.some(d => C.visibleFrom(this.state, after, d.f));
    let key = '';
    if (a.miss >= 2 && b.miss >= 2 && seen.some(d => d.n === 9)) {
      const c = C.MOVES.filter(m => m !== this.move && this.score(C.apply(this.state, m), seen).miss === 0);
      if (c.length === 1) key = c[0];
    }
    this.wrong = [key, key && key === this.wrong[0] ? this.wrong[1] + 1 : 0];
    if (this.wrong[1] > 10) {
      const p = this.move, same = p[0] === key[0];
      this.state = C.apply(this.state, key);
      this.plan.splice(this.idx, same ? 1 : 0, C.makeMove(key[0], (same ? C.turns(p) : 0) - C.turns(key)));
      this.note = same ? 'Continua: manca ancora un pezzo del giro.' : 'Era un’altra mossa: annullala così.';
      this.settle(); this.onChange('fix');
    }
    return out;
  }
}
root.Guide = Guide;
})(typeof self !== 'undefined' ? self : globalThis);
