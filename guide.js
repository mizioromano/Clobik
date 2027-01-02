// Logica di scansione e guida: riceve le facce viste, decide lo stato. Senza grafica e senza WebXR.
(function (root) {
'use strict';
const C = root.Cubo;
const rot9 = a => [6, 3, 0, 7, 4, 1, 8, 5, 2].map(i => a[i]);
// distanza media fra due facce, solo sulle caselle leggibili in entrambe (un dito può coprirne qualcuna)
const gap = (a, b, ok) => { let s = 0, n = 0; for (let i = 0; i < 9; i++) if (a[i] && ok[i]) { s += C.dist(a[i], b[i]); n++; } return n < 5 ? 99 : s / n; };
// quasi tutte le caselle un po' diverse: è un'altra faccia, non la stessa con un'altra luce (rosso e arancione distano solo 16)
const other = (a, b, ok) => { let n = 0, m = 0; for (let i = 0; i < 9; i++) if (a[i] && ok[i]) { m++; if (C.dist(a[i], b[i]) > 12) n++; } return n > m * 0.6 || !!(a[4] && ok[4] && C.dist(a[4], b[4]) > 10 && C.nearest(a[4], C.REFLAB) !== C.nearest(b[4], C.REFLAB)); }; // il centro decide: sul cubo quasi risolto due facce opposte possono differire solo nella colonna di mezzo

class Guide {
  constructor(solve, onChange) { this.solve = solve; this.onChange = onChange; this.reset(); }
  reset() { this.mode = 'scan'; this.shots = []; this.cand = []; this.pairs = []; this.light = [1, 1, 1]; this.pool = []; this.lit = false; this.state = ''; this.plan = []; this.idx = 0; this.means = null; this.note = ''; this.hold = null; this.canSee = undefined; this.unsure = false; this.odds = this.unsureAt = 0; this.wipe(); this.tries = 0; this.help = false; this.settle(); this.mute = 0; this.run = (this.run || 0) + 1; }
  get move() { return this.mode === 'guide' ? this.plan[this.idx] : null; }

  // faces: [{rgb, ok, n, quad, pts}] -> stesse facce con f, k quando identificate
  see(faces, now) {
    if (this.mode === 'scan') { this.scan(faces, now); return []; }
    if (this.mode === 'guide' || this.mode === 'check' || this.mode === 'done') return this.follow(faces, now);
    return [];
  }
  get lamped() { return this.lit ? this.light : undefined; } // luce della stanza, appena si conosce: serve anche a chi cerca le facce
  // colore come sarebbe di giorno
  day(p) { return C.lab(p.map((v, i) => v / this.light[i])); }
  // stima la luce della stanza dai colori letti negli ultimi secondi; se cambia, rivede anche le facce già lette
  lamp(faces, now) {
    for (const d of faces) if (d.n >= 7 && !(now - this.poolAt < 100)) { this.poolAt = now; d.rgb.forEach((p, i) => { if (d.ok[i] && Math.max(...p) > 24) this.pool.push(p); }); } while (this.pool.length > 270) this.pool.shift();
    if (this.pool.length < 27 || now - this.lampAt < (this.lit ? 700 : 250)) return; this.lampAt = now;
    const few = this.pool.filter((_, i) => i % Math.ceil(this.pool.length / 54) === 0), r = C.guessLight(few, this.lit && this.light), old = this.light; if (r.c > 9 && !this.lit) return; // dopo la prima stima si corregge sempre: una stima sbagliata tenuta ferma bloccava la lettura
    this.lit = true; if (Math.max(Math.abs(Math.log(r.light[0] / old[0])), Math.abs(Math.log(r.light[2] / old[2]))) < 0.05) return;
    this.light = r.light; for (const c of [...this.shots, ...this.cand]) c.L = c.rgb.map(p => p && this.day(p)); this.dirtyShots = true;
  }
  // mediana delle letture di ogni casella: un dito o un riflesso passeggero non cambia il colore
  fill(c, h) {
    h.x.forEach((p, i) => { if (h.ok[i]) { c.num[i]++; c.all[i].push(p); if (c.all[i].length > 25) c.all[i].shift(); } });
    const mid = c.all.map(a => a.length ? [0, 1, 2].map(j => a.map(p => p[j]).sort((x, y) => x - y)[a.length >> 1]) : null);
    c.rgb = mid.map((p, i) => c.num[i] >= 4 ? p : null); c.L = mid.map(p => p && this.day(p));
    if (c.seen !== undefined) { c.L = c.rgb.map(p => p && this.day(p)); if (h.ok.some((v, i) => v && c.num[i] === 4)) this.dirtyShots = true; }
  }
  scan(faces, now) {
    this.lamp(faces, now);
    this.cand = this.cand.filter(c => now - c.t < 7000);
    for (const d of faces) {
      if (d.n < 7) continue;
      let L = d.rgb.map(p => this.day(p)), x = d.rgb, ok = d.ok.map((v, i) => (v || i === 4) && !C.unclear(L[i], C.REFLAB)); if (!ok[4] || ok.filter(Boolean).length < 6) continue; const turned = [];
      for (let k = 0; k < 4; k++) { turned.push({ L, x, ok, k }); L = rot9(L); x = rot9(x); ok = rot9(ok); }
      const best = (list, max) => { let r = null; list.forEach((s, i) => turned.forEach(t => { const g = gap(s.L, t.L, t.ok); if (g < max && !other(s.L, t.L, t.ok)) { max = g; r = { s, i, ...t }; } })); return r; };
      const old = best(this.shots, 12);
      if (old) { d.known = true; d.clear = turned.every(t => t.k === old.k || gap(old.s.L, t.L, t.ok) > gap(old.s.L, old.L, old.ok) + 5); d.shot = old.i; d.turn = old.k; old.s.seen++; if (old.s.L.includes(null) || old.s.num.some(n => n < 12)) this.fill(old.s, old); continue; }
      const c4 = turned[0].L[4];
      // stesso centro di una faccia già letta ma caselle diverse: una delle due è sbagliata, resta quella vista più volte
      const rival = this.shots.findIndex(s => s.L[4] && C.nearest(s.L[4], C.REFLAB) === C.nearest(c4, C.REFLAB) && C.dist(s.L[4], c4) < 11); // oltre, sono due centri diversi: rosso e arancione distano 16 e con una lampada possono sembrare entrambi arancioni
      const hit = best(this.cand, 8), c = hit?.s || { all: d.rgb.map(() => []), num: Array(9).fill(0), t: now }, h = hit || turned[0];
      if (!hit) this.cand.push(c);
      c.t = now; this.fill(c, h);
      // completa, oppure con una sola casella sempre coperta da un dito: quella si deduce
      if (c.num.filter(n => n >= 4).length === 9 || (Math.max(...c.num) >= 9 && c.num.filter(n => n >= 5).length >= 7 && c.num[4] >= 5)) {
        if (rival >= 0) { const m = Math.max(...c.num); if (m < 9 || m <= this.shots[rival].seen * 0.6) { if (m > 60) this.cand = this.cand.filter(q => q !== c); continue; } this.drop(rival); for (const q of faces) q.shot = undefined; }
        this.cand = this.cand.filter(q => q !== c); c.seen = rival >= 0 ? Math.max(...c.num) : 0; c.L = c.rgb.map(p => p && this.day(p)); this.dirtyShots = true; this.shots.push(c); d.known = true; d.shot = this.shots.length - 1; d.turn = h.k; if (this.shots.length > 6) { this.spare(); for (const q of faces) q.shot = undefined; } this.onChange('face'); if (this.shots.length === 6) break;
      }
    }
    // una faccia quasi completa con una casella sempre coperta: chiede di spostare le dita
    const stuck = this.cand.some(c => c.num.filter(n => n >= 4).length >= 6 && Math.max(...c.num) > 25);
    if (stuck !== !!this.covered) { this.covered = stuck; this.onChange('cover'); }
    // facce viste insieme: ricorda chi confina con chi, così l'orientamento non è mai ambiguo
    const id = faces.filter(d => d.shot !== undefined), mid = d => d.quad.reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0]);
    for (const a of id) for (const b of id) if (a.shot !== b.shot && a.clear) { // clear: la rotazione di a è certa (non è una faccia simmetrica)
      const [ca, cb] = [mid(a), mid(b)], q = a.quad, ux = q[1][0] - q[0][0], uy = q[1][1] - q[0][1], vx = q[3][0] - q[0][0], vy = q[3][1] - q[0][1], x = cb[0] - ca[0], y = cb[1] - ca[1], det = ux * vy - uy * vx;
      const U = (x * vy - y * vx) / det, V = (ux * y - uy * x) / det;
      if (Math.max(Math.abs(U), Math.abs(V)) < 1.6 * Math.min(Math.abs(U), Math.abs(V))) continue;
      const side = Math.abs(U) > Math.abs(V) ? (U > 0 ? 0 : 2) : (V > 0 ? 1 : 3); this.pairs.push([a.shot, (side + a.turn) % 4, b.shot]); if (this.unsure) this.dirtyShots = true;
    }
    if (this.shots.length < 6) this.fullAt = now; else if (now - (this.fullAt ||= now) > 40000) { this.reset(); this.note = 'Ricominciamo la lettura: mostrami le facce una alla volta.'; return this.onChange('retry'); }
    if (this.shots.length === 6 && (this.dirtyShots || (this.unsure && now - this.tried > 2000)) && this.shots.reduce((n, s) => n + s.rgb.filter(p => !p).length, 0) <= 3 && now - (this.tried || 0) > 300) { this.dirtyShots = false; this.tried = now; this.finish(); }
  }
  // sette facce: due sono la stessa, letta una volta con un riflesso. Fra le due con i centri più simili resta quella vista più volte
  spare() {
    let m = 1e9, w = 0; this.shots.forEach((a, i) => this.shots.forEach((b, j) => { if (i >= j) return; const d = a.L[4] && b.L[4] ? C.dist(a.L[4], b.L[4]) : 99; if (d < m) { m = d; w = a.seen < b.seen ? i : j; } })); this.drop(w);
  }
  drop(w) { // toglie una faccia letta e rinumera le vicinanze
    this.shots.splice(w, 1); this.pairs = this.pairs.filter(p => p[0] !== w && p[2] !== w).map(([a, d, b]) => [a - (a > w), d, b - (b > w)]); this.fullAt = 0;
  }
  // colori medi dei sei colori così come li vede la telecamera adesso, con questa luce
  real(r) {
    const sum = {}; for (const f of C.FACES) sum[f] = [0, 0, 0, 0];
    this.shots.forEach(s => s.rgb.forEach(p => { if (!p) return; const d = this.day(p), f = C.nearest(d, r.means); if (C.dist(d, r.means[f]) > 20) return; const l = C.lab(p); for (let j = 0; j < 3; j++) sum[f][j] += l[j]; sum[f][3]++; }));
    return Object.fromEntries([...C.FACES].map(f => [f, sum[f][3] ? sum[f].slice(0, 3).map(v => v / sum[f][3]) : r.means[f]]));
  }
  async finish() {
    const r = C.classify(this.shots.map(s => s.rgb.map(p => p && p.map((v, i) => v / this.light[i]))), this.pairs), run = this.run;
    if (r.odd.length && r.odd.length < 9 && (this.odds = (this.odds || 0) + 1) < 8) { // rilegge solo le caselle sospette
      for (const [i, j] of r.odd) { const q = this.shots[i]; q.all[j] = []; q.num[j] = 0; q.rgb[j] = null; q.L[j] = null; }
      this.note = 'Quasi fatto: ricontrollo qualche casella. Sposta le dita e gira il cubo.'; return this.onChange('cover');
    }
    if (r.unsure) this.unsureAt ||= this.tried; else this.unsureAt = 0;
    if (r.unsure && r.guess && this.tried - this.unsureAt > 15000) { r.solved = r.guess; r.unsure = false; } // l'inseguimento se ne accorge se è quello sbagliato
    if (r.unsure) { this.unsure = true; this.note = 'Quasi fatto: tienilo di spigolo e fammi vedere due facce insieme, poi altre due.'; return this.onChange('cover'); }
    if (!r.solved) { // scarta solo la faccia vista meno volte: di solito è quella letta male
      const w = this.shots.reduce((m, q, i, a) => q.seen < a[m].seen ? i : m, 0); this.drop(w);
      this.shots.forEach(q => { q.seen = q.seen >> 1; }); this.cand = []; this.dirtyShots = true; this.fails = (this.fails || 0) + 1;
      if (this.fails > 6) { this.reset(); this.fails = 0; }
      this.note = 'Una faccia non torna: mostramele ancora.'; return this.onChange('retry');
    }
    this.mode = 'solving'; this.means = this.real(r); this.state = r.solved.state; this.onChange('solving');
    try { const plan = await this.solve(this.state); if (run !== this.run) return; this.plan = plan; }
    catch { if (run !== this.run) return; this.reset(); this.note = 'Calcolo non riuscito. Riprovo con una nuova lettura.'; return this.onChange('retry'); }
    this.note = ''; this.idx = 0; this.mode = this.plan.length ? 'guide' : 'done'; this.settle(); this.onChange('ready');
  }
  // applica una mossa allo stato e agli errori accumulati per casella
  turn(m) { const id = C.apply(String.fromCharCode(...Array(54).keys()), m); this.err = [...id].map(c => this.err[c.charCodeAt(0)]); this.tally = [...id].map(c => this.tally[c.charCodeAt(0)]); }
  wipe() { this.err = Array(54).fill(0); this.tally = Array.from({ length: 54 }, () => ({ n: 0 })); } // tally: colore visto davvero in ogni casella, segue le mosse come err
  tell(o, a) { // solo letture con una spiegazione sola
    if (a.alts.length !== 1 || a.cost > 4) return; const w = a.alts[0];
    [w, ...w.rest].forEach((q, j) => { if (q.tie) return; const s = o.seen[j], v = C.VIEW[q.f][q.k]; for (let i = 0; i < 9; i++) if (s.ok[i]) { const c = this.tally[v[i]]; if (c.n > 40) for (const k in c) c[k] /= 2; c.n++; for (const f of C.FACES) c[f] = (c[f] || 0) + s.T[i][f]; } });
  }
  settle() { this.sure = 0; this.agreeAt = 0; this.guess = null; this.agree = this.rolled = this.good = this.badAt = this.count = 0; this.bad = []; this.doubt = false; this.lock = 0; this.lastTry = 0; this.memo = []; this.whole = {}; this.mute = performance.now() + 150; }
  next(auto) {
    if (this.mode !== 'guide') return;
    this.turn(this.plan[this.idx]); this.state = C.apply(this.state, this.plan[this.idx++]); this.note = '';
    if (this.idx >= this.plan.length) this.mode = 'check';
    this.settle(); this.onChange(auto ? 'auto' : 'next');
  }
  back() {
    if (this.mode === 'scan') { this.shots.pop(); this.cand = []; this.pairs = this.pairs.filter(p => p[0] < this.shots.length && p[2] < this.shots.length); return this.onChange('back'); }
    if (!this.idx) return;
    const m = this.plan[--this.idx]; this.turn(C.makeMove(m[0], -C.turns(m))); this.state = C.apply(this.state, C.makeMove(m[0], -C.turns(m))); this.mode = 'guide'; this.note = ''; this.settle(); this.onChange('back');
  }
  // ---- inseguimento ----
  // Per ogni faccia vista: quanto ogni casella è incompatibile con ognuno dei sei colori (0 = uguale, 1 = sicuramente diverso), tolta la luce della faccia.
  observe(faces) {
    const read = d => {
      const L = d.rgb.map(C.lab), sh = [0, 0, 0];
      for (let it = 0; it < 2; it++) { // luce diversa da faccia a faccia: scarto mediano dai colori medi
        const e = [[], [], []]; L.forEach((l, i) => { if (!d.ok[i]) return; const p = l.map((v, j) => v - sh[j]), m = this.means[C.nearest(p, this.means)]; l.forEach((v, j) => e[j].push(v - m[j])); });
        e.forEach((a, j) => { const v = a.sort((x, y) => x - y)[a.length >> 1] || 0, lim = 8; sh[j] = Math.max(-lim, Math.min(lim, v * 0.8)); });
      }
      const T = L.map(l => { const p = l.map((v, j) => v - sh[j]), D = {}; let m = 1e9; for (const f of C.FACES) m = Math.min(m, D[f] = C.dist(p, this.means[f])); for (const f of C.FACES) D[f] = Math.min(1, (D[f] - m) / 16); return D; });
      return { d, sh, T, ok: d.ok.map((v, i) => v && !C.unclear(L[i].map((x, j) => x - sh[j]), this.means)), L };
    }, seen = faces.filter(d => d.n >= 6).map(read);
    if (!seen.length) return null;
    const mid = d => d.quad.reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0]), q = seen[0].d.quad, c0 = mid(seen[0].d), ux = q[1][0] - q[0][0], uy = q[1][1] - q[0][1], vx = q[3][0] - q[0][0], vy = q[3][1] - q[0][1], det = ux * vy - uy * vx;
    seen.slice(1).forEach(s => { // da che lato della prima faccia si trova
      const c = mid(s.d), x = c[0] - c0[0], y = c[1] - c0[1], U = (x * vy - y * vx) / det, V = (ux * y - uy * x) / det, a = Math.abs(U), b = Math.abs(V);
      s.side = Math.max(a, b) < 1.5 * Math.min(a, b) ? null : a > b ? (U > 0 ? 0 : 2) : (V > 0 ? 1 : 3);
    });
    // lati di sbieco, letti dove la posa dice che stanno: un gruppo per ognuna delle due pose possibili
    const wings = (seen[0].d.sides || []).map(l => l.map(w => ({ ...read(w), s: w.s })).filter(w => w.ok.filter(Boolean).length > 2)).filter(l => l.length);
    return { seen, wings, cells: seen.reduce((n, s) => n + s.ok.filter(Boolean).length, 0) };
  }
  // costo minimo con cui lo stato spiega ciò che si vede; all: tutti i modi (faccia, rotazione) quasi equivalenti
  score(state, o, all) {
    const face = (s, f, k, max) => { const v = C.VIEW[f][k]; let c = 0; for (let i = 0; i < 9; i++) if (s.ok[i] && (c += s.T[i][state[v[i]]]) > max) break; return c; };
    let cost = 1e9; const alts = [];
    for (const f of C.FACES) for (let k = 0; k < 4; k++) {
      const max = cost + (all ? 0.3 : 0); let c = face(o.seen[0], f, k, max); if (c > max) continue; const rest = [];
      for (let j = 1; j < o.seen.length && c <= max; j++) {
        const s = o.seen[j]; let gs = C.FACES; if (s.side !== null) { const a = C.mul(C.AXES[f][k][s.side % 2], s.side < 2 ? 1 : -1); gs = [...C.FACES].filter(g => C.dot(C.FR[g].n, a) > 0.5); }
        let m = 1e9, bf, bk, tie = false; for (const g of gs) if (g !== f) for (let h = 0; h < 4; h++) { const e = face(s, g, h, m + 0.3); if (e < m) { tie = m - e < 0.3; m = e; bf = g; bk = h; } else if (e < m + 0.3) tie = true; }
        c += m; rest.push({ f: bf, k: bk, tie });
      }
      if (c < cost) cost = c; if (all) alts.push({ c, f, k, rest });
    }
    return { cost, alts: alts.filter(x => x.c <= cost + 0.3) };
  }
  // Lati di sbieco: quante caselle danno ragione al dopo invece che al prima. Le caselle che non somigliano a nessuno dei due (mani) non contano;
  // se sono troppe, la posa è quella sbagliata o il lato è coperto, e non si decide niente.
  wing(sa, sb, o, aa, ab) {
    let best = null;
    const row = (st, alts, l) => { let m = null, mc = 1e9; for (const w of alts) { const t = []; let c = 0; for (const x of l) { const [g, h] = C.SIDE[w.f][w.k][x.s], v = C.VIEW[g][h]; for (let i = 0; i < 9; i++) if (x.ok[i]) { const e = x.T[i][st[v[i]]]; t.push(e); c += e; } } if (c < mc) { mc = c; m = t; } } return m; };
    for (const l of o.wings) {
      const a = row(sa, aa, l), b = row(sb, ab, l); if (!a || !b) continue; let fit = 0, gain = 0, pro = 0, con = 0;
      a.forEach((x, i) => { const y = b[i]; if (Math.min(x, y) < 0.35) fit++; if (Math.min(x, y) < 0.5) { gain += x - y; if (x - y > 0.5) pro++; if (y - x > 0.5) con++; } });
      if (fit >= 3 && fit >= a.length * 0.6 && (!best || fit / a.length > best.q)) best = { q: fit / a.length, gain, pro, con };
    }
    return best;
  }
  // almeno due caselle leggibili cambierebbero colore con la mossa (contando anche quelle coperte per un attimo sui lati letti)
  shows(o, w, before, after) {
    let n = 0; const add = (s, f, k) => { const v = C.VIEW[f][k]; for (let i = 0; i < 9; i++) if (s.ok[i] && before[v[i]] !== after[v[i]]) n++; };
    if (w.f === this.move[0]) return true; add(o.seen[0], w.f, w.k); w.rest.forEach((r, j) => add(o.seen[j + 1], r.f, r.k));
    let m = 0; for (const l of o.wings) { let c = 0, t = 0; const n0 = n; for (const x of l) { const [g, h] = C.SIDE[w.f][w.k][x.s], v = C.VIEW[g][h]; for (let i = 0; i < 9; i++) if (x.ok[i]) { t++; c += Math.min(x.T[i][before[v[i]]], x.T[i][after[v[i]]]); } if (t && c / t < 0.35) add(x, g, h); } m = Math.max(m, n); n = n0; }
    return Math.max(n, m) >= 2;
  }
  // mosse che portano dallo stato creduto a quello visto davvero. Prima quelle previste, poi le più corte; null se non è chiaro.
  explain(obs, depth) {
    const mean = st => { let t = 0; for (const o of obs) { t += this.score(st, o).cost; if (t > 1.3 * obs.length) return 9; } return t / obs.length; };
    let s = this.state; const ahead = []; for (const m of this.plan.slice(this.idx, this.idx + 4)) { s = C.apply(s, m); ahead.push(m); const c = mean(s); if (c < 0.9) return { path: [...ahead], state: s }; }
    let layer = [{ path: [], state: this.state }]; const known = new Set([this.state]);
    for (let d = 1; d <= depth; d++) {
      const next = [], good = [];
      for (const p of layer) for (const m of C.MOVES) {
        const l = p.path.at(-1); if (l && (l[0] === m[0] || (C.dot(C.FR[l[0]].n, C.FR[m[0]].n) < -0.5 && l[0] > m[0]))) continue;
        const st = C.apply(p.state, m); if (known.has(st)) continue; known.add(st); const x = { path: [...p.path, m], state: st }; next.push(x); x.c = mean(st); if (x.c < 1.3) good.push(x);
      }
      if (good.length) { good.sort((a, b) => a.c - b.c); if (good.length === 1 || good[1].c - good[0].c > 0.8) return good[0]; return { unclear: true }; }
      layer = next;
    }
    return null;
  }
  // porta lo stato a quello visto e aggiunge in testa al piano le mosse per tornare in rotta
  resync(x) {
    x.path.forEach(m => this.turn(m));
    const p = this.plan.slice(this.idx, this.idx + x.path.length);
    if (x.path.join() === p.join()) { this.state = x.state; this.idx += x.path.length; this.note = ''; this.mode = this.idx >= this.plan.length ? 'check' : 'guide'; this.settle(); return this.onChange('auto'); }
    this.state = x.state; const back = x.path.map(m => C.makeMove(m[0], -C.turns(m))).reverse(), rest = this.plan.slice(this.idx), out = [], head = back.length;
    for (const m of [...back, ...rest]) { const l = out.at(-1); if (l && l[0] === m[0]) { out.pop(); const z = C.makeMove(m[0], C.turns(l) + C.turns(m)); if (z) out.push(z); } else out.push(m); }
    this.plan = [...this.plan.slice(0, this.idx), ...out]; this.mode = out.length ? 'guide' : 'check';
    // mezzo giro fatto in due volte: il primo quarto è giusto, quindi stesso suono di una mossa riuscita e non quello di errore
    const half = x.path.length === 1 && p[0]?.[0] === x.path[0][0] && C.turns(p[0]) === 2 && C.turns(x.path[0]) !== 2;
    this.note = !out.length ? '' : half ? 'Bene, ancora un giro uguale.' : x.path.length === 1 && p[0]?.[0] === x.path[0][0] ? 'Continua: manca ancora un pezzo del giro.' : head > 1 ? 'Mi sono riallineato: riparti da qui.' : 'Era un’altra mossa: annullala così.';
    this.settle(); this.onChange(!out.length || half ? 'auto' : 'fix');
  }
  // esito dell'inseguimento della striscia (track.js): quando è sicuro comanda lui, il confronto delle facce resta come riserva
  track(o, now) {
    if (this.mode !== 'guide' && this.mode !== 'check' && this.mode !== 'done') return; // anche a cubo finito: se l'ultima mossa non era stata fatta davvero, torna indietro
    if (o.path) return this.resync({ path: o.path, state: o.path.reduce((s, m) => C.apply(s, m), this.state) }); // filo ritrovato: mosse sfuggite
    if (o.done) return o.done === this.move ? this.next(true) : this.resync({ path: [o.done], state: C.apply(this.state, o.done) });
    // se l'immagine non torna da un po', lo stato creduto è sbagliato: lascia decidere al confronto delle facce, che sa risalire a più mosse
    if (o.ok && o.sure !== false && this.mode !== 'check') { this.lock = now + 250; this.agree = this.rolled = 0; this.bad = []; this.badAt = 0; this.guess = null; this.still = !!o.still; if (this.doubt) { this.doubt = false; this.onChange('cover'); } }
  }
  // caselle che continuano a non tornare: la lettura iniziale era sbagliata
  check(a, o) {
    if (!(a.alts.length === 1 && a.cost < 3)) return false;
    const w = a.alts[0], grip = this.idx + w.f + w.k; if (grip !== this.errGrip) { this.errGrip = grip; this.errBase = [...this.err]; } // un riflesso in una sola posizione non basta: serve lo stesso errore in almeno tre
    [w, ...w.rest].forEach((q, j) => { const s = o.seen[j], v = C.VIEW[q.f][q.k]; if (!q.tie) for (let i = 0; i < 9; i++) if (s.ok[i]) this.err[v[i]] = Math.min(this.errBase[v[i]] + 0.24, this.err[v[i]] + (s.T[i][this.state[v[i]]] - this.err[v[i]]) * 0.05); });
    if (this.err.filter(e => e > 0.65).length > 1) return this.rescue();
    return false;
  }
  // Ciò che si vede non torna da tempo. La partita non si butta mai via da sola: prima si cercano le mosse sfuggite, poi due colori scambiati nella lettura iniziale; se non basta si chiede aiuto.
  // Ricominciare la lettura lo decide solo la persona, con il pulsante.
  rescue() {
    const all = this.memo, obs = all.filter((_, i) => i % Math.ceil(all.length / 8) === 0), mean = s => obs.reduce((t, o) => t + this.score(s, o).cost, 0) / Math.max(1, obs.length), now = mean(this.state);
    if (obs.length > 3) {
      const x = this.explain(obs, 2); if (x?.path && mean(x.state) < now - 0.7) { this.memo = []; this.tries = 0; this.resync(x); this.wipe(); return true; }
      const s = [...this.state]; this.tally.forEach((c, i) => { if (i % 9 === 4 || c.n < 4 || c[s[i]] / c.n < 0.5) return; const b = [...C.FACES].sort((p, q) => c[p] - c[q])[0]; if (c[b] / c.n < 0.2) s[i] = b; });
      const fixed = s.join(''); if (fixed !== this.state && !C.check(fixed) && mean(fixed) < now * 0.4) { this.memo = []; this.tries = 0; this.wipe(); this.replan(fixed); return true; }
    }
    // mosse finite ma cubo in disordine: qui non c'è una partita da salvare, si rilegge e si riparte da com'è davvero
    if (this.mode === 'check') { this.reset(); this.note = 'Il cubo non è ancora in ordine: fammi rivedere le facce.'; this.onChange('retry'); return true; }
    this.err = this.err.map(e => e * 0.75); this.errGrip = null; this.lock = 0; this.doubt = true; if (++this.tries > 2) this.help = true; this.onChange('cover'); return false;
  }
  // stessa partita, stato corretto: ricalcola le mosse che mancano
  async replan(state) {
    const run = this.run; this.state = state; this.mode = 'solving'; this.onChange('solving');
    try { const plan = await this.solve(state); if (run !== this.run) return; this.plan = plan; this.idx = 0; this.note = 'Ho corretto un colore letto male: riparti da qui.'; this.mode = plan.length ? 'guide' : 'check'; this.settle(); this.onChange(plan.length ? 'ready' : 'auto'); }
    catch { if (run === this.run) { this.reset(); this.onChange('retry'); } }
  }
  // «Risolto» si dice solo dopo aver visto davvero tutte di un colore due facce vicine: con uno strato fuori posto non può succedere. Contare le mosse non basta.
  proven(o) {
    for (const s of o.seen) {
      const n = s.ok.filter(Boolean).length; if (n < 7 || !s.ok[4]) continue;
      const cost = f => s.T.reduce((t, c, i) => t + (s.ok[i] ? c[f] : 0), 0), f = [...C.FACES].sort((a, b) => cost(a) - cost(b))[0];
      if (s.T.filter((c, i) => s.ok[i] && c[f] > 0.6).length > 1) for (const k in this.whole) this.whole[k] = Math.max(0, this.whole[k] - 2); // un disordine vero cancella le prove
      else if (cost(f) < 1) this.whole[f] = Math.min(12, (this.whole[f] || 0) + 1);
    }
    const k = Object.keys(this.whole).filter(f => this.whole[f] >= 5); return k.some(a => k.some(b => Math.abs(C.dot(C.FR[a].n, C.FR[b].n)) < 0.5));
  }
  follow(faces, now) {
    const o = this.observe(faces); if (!o) return [];
    if (this.mode === 'check' && now >= this.mute && this.proven(o)) { this.mode = 'done'; this.note = ''; this.settle(); this.onChange('done'); }
    const fresh = o.cells >= 8 && !(now - this.memoAt < 120); if (fresh) { this.memoAt = now; this.memo.push({ ...o, t: now }); } while (this.memo.length > 70 || now - this.memo[0]?.t > 12000) this.memo.shift();
    const a = this.score(this.state, o, true), after = this.move && C.apply(this.state, this.move), b = after ? this.score(after, o, true) : { cost: 99, alts: [] }; if (fresh && a.cost <= b.cost) this.tell(o, a);
    const pick = a.cost <= b.cost ? a : b, limit = 1.5 + 0.4 * (o.seen.length - 1), out = [];
    if (pick.cost <= limit) { // posa: fra le letture equivalenti sceglie quella più vicina all'ultima vista
      const w = pick.alts.length > 1 && this.closest ? this.closest(o.seen[0].d, pick.alts) : pick.alts[0];
      out.push({ ...o.seen[0].d, f: w.f, k: w.k }); w.rest.forEach((r, j) => { if (!r.tie) out.push({ ...o.seen[j + 1].d, f: r.f, k: r.k }); });
      if (a.cost < 0.5 && o.cells >= 8 && pick === a) { const v = C.VIEW[w.f][w.k], s = o.seen[0]; for (let i = 0; i < 9; i++) if (s.ok[i]) { const m = this.means[this.state[v[i]]]; for (let j = 0; j < 3; j++) m[j] += (s.L[i][j] - m[j]) * 0.01; } } // segue la luce
    }
    if (now < this.mute || o.cells < 6) return out;
    // prima o dopo la mossa? Conta la faccia di fronte, poi i lati di sbieco (solo se almeno una delle due ipotesi li spiega bene)
    let gain = a.cost - b.cost; const near = after && Math.min(a.cost, b.cost) <= limit && Math.abs(gain) <= 0.6 + 1e-6 ? this.wing(this.state, after, o, a.alts, b.alts) : null;
    if (near && (near.pro > 1 || near.con > 1 || Math.abs(near.gain) > 0.8)) gain += Math.max(-1.5, Math.min(near.pro > 1 && !near.con ? 1.2 : 0.8, near.gain));
    // da qui la mossa si vedrebbe? Lo dice la geometria, sulle facce che ora si leggono
    if (after) { const v = this.state === this.seenState ? this.vis : 0.5, see = this.shows(o, pick.alts[0], this.state, after) ? 1 : 0; this.seenState = this.state; this.vis = v + (see - v) * 0.12; if (this.vis > 0.55) this.canSee = true; else if (this.vis < 0.2) this.canSee = false; }
    // l'inseguimento può spiegare una faccia sola e credersi sicuro: se le facce intere lo smentiscono a lungo, comandano loro
    const no = after && b.cost < 0.6 && gain >= 1.4 && o.cells >= 9, lost = Math.min(a.cost, b.cost) > limit + 0.5; if (!no) this.noAt = 0; if (!lost) this.lostAt = 0;
    if (now < this.lock && no) { this.noAt ||= now; if (now - this.noAt > 450) { this.noAt = 0; this.next(true); return out; } }
    if (now < this.lock && lost) { this.lostAt ||= now; if (now - this.lostAt > 1000) this.lock = 0; }
    if (now < this.lock) { if (this.still && a.cost <= b.cost && this.check(a, o)) return []; return out; }
    // La faccia che si gira è proprio quella di fronte: i suoi colori ruotano come se girasse tutto il cubo. Se la presa non è cambiata, è la mossa.
    const w0 = pick.alts[0], q0 = o.seen[0].d.quad, ang = Math.atan2(q0[1][1] - q0[0][1], q0[1][0] - q0[0][0]), one = a.alts.length === 1 && a.cost <= limit;
    if (after && Math.abs(gain) < 0.7 && this.hold && this.hold.n >= 6 && w0.f === this.move[0] && this.hold.f === w0.f && Math.abs(ang - this.hold.ang) < 0.45 && a.alts.every(x => x.k !== this.hold.k) && b.cost <= limit && b.alts.some(x => x.f === this.hold.f && x.k === this.hold.k)) {
      if (++this.rolled >= 12) { this.next(true); return out; }
      return out;
    }
    this.rolled = Math.max(0, this.rolled - 1);
    if (one) { const h = this.hold; if (h && h.f === a.alts[0].f && h.k === a.alts[0].k) { h.n++; h.ang += (ang - h.ang) * 0.2; } else if (!h || h.f !== a.alts[0].f || ++h.off > 25) this.hold = { f: a.alts[0].f, k: a.alts[0].k, ang, n: 1, off: 0 }; }
    // prove accumulate: con tutto lo strato in vista bastano tre fotogrammi, con una casella sola ne servono di più
    if (b.cost <= limit && gain >= 0.7) { this.bad = []; this.good = 0; this.agreeAt ||= now; this.agree += Math.min(1.5, gain);
      // il cubo virtuale si muove solo dopo la mossa vera: prove costanti nel tempo, e il doppio se il «prima» non si è mai visto bene
      const seenBefore = this.sure >= 3; if (this.agree >= (seenBefore ? 6 : 11) && now - this.agreeAt >= (seenBefore ? 300 : 700)) this.next(true); return out; }
    this.agree = Math.max(0, this.agree - (gain < -0.7 ? 3 : 0.3)); if (!this.agree) this.agreeAt = 0; if (gain < -0.7 && a.cost <= limit) this.sure++;
    if (a.cost <= b.cost && this.check(a, o)) return [];
    if (a.cost <= limit && a.cost <= b.cost) { this.good++; this.bad = []; if (this.good > 2) { this.guess = null; this.badAt = 0; this.doubt = false; if (this.good > 8) { this.tries = 0; this.help = false; } } return out; }
    this.good = 0;
    if (a.cost <= limit) return out;
    // ciò che si vede non corrisponde né a prima né a dopo la mossa
    this.badAt ||= now; this.bad.push({ ...o, t: now }); this.bad = this.bad.filter(x => now - x.t < 1500); this.count = (this.count || 0) + 1;
    const age = now - this.badAt; if (this.bad.length < 5) return out;
    if (now - this.lastTry > (age > 1200 ? 700 : 200)) {
      this.lastTry = now; const deep = age > 1200 ? 3 : 2, few = a => a.length > 6 ? a.filter((_, i) => i % Math.ceil(a.length / 6) === 0) : a;
      const x = this.explain(few(this.bad), deep) || this.explain(this.bad.slice(-4), 2); 
      // si riallinea solo se la stessa spiegazione regge per un po': una lettura storta passeggera non deve cambiare i colori
      if (x?.path) { const key = x.path.join(), plan = this.plan.slice(this.idx, this.idx + x.path.length).join() === key; if (this.guess?.key !== key) this.guess = { key, t: now, n: 1 }; else if (++this.guess.n >= 3 && now - this.guess.t >= (plan ? 600 : 1000)) { this.resync(x); return out; } } else this.guess = null;
      this.doubt = age > 600;
    }
    if (age > (this.mode === 'check' ? 8000 : 12000) && this.count > (this.mode === 'check' ? 40 : 80)) { this.badAt = now; this.count = 0; if (this.rescue()) return []; }
    return out;
  }
}
root.Guide = Guide;
})(typeof self !== 'undefined' ? self : globalThis);
