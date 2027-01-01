// Gesti sul pannello: tocco con l'indice, pizzico da lontano, mani che passano senza premere. Uso: node mani.test.js
const fs = require('fs'), vm = require('vm'), path = require('path'), R = path.join(__dirname, '../..'), assert = require('assert');
function start() {
  const c = vm.createContext({ console }); for (const f of ['android/app/src/main/assets/app.js', 'core.js', 'scene.js', 'track.js', 'guide.js']) vm.runInContext(fs.readFileSync(path.join(R, f), 'utf8'), c);
  const io = vm.runInContext('new ArrayBuffer(1048576)', c), d = new Float64Array(io, 0, 256), r = new Float64Array(io, 2048, 256); c.boot(io); d.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.5, 0, 1], 2); let t = 5000, exits = 0, buttons, out = [];
  const step = () => { d[0] = t += 11; const e = JSON.parse(c.frame() || '[]'); for (const x of e) { if (x.panel) buttons = x.panel.buttons; if (x.exit) exits++; if (x.log) { out.push(x.log); assert(!x.log.startsWith('Errore'), x.log); } } };
  for (let i = 0; i < 80; i++) step(); out = [];
  const world = (x, y, z) => [0, 1, 2].map(i => r[10 + i] * x + r[14 + i] * y + r[18 + i] * z + r[22 + i]), centre = id => { const b = buttons.find(b => b.id === id); return [((b.x + b.w / 2) / 1024 - 0.5) * 0.3, (0.5 - (b.y + b.h / 2) / 389) * 0.114]; };
  const tip = (h, p, gap = 0.06) => { const o = 100 + h * 12; if (!p) { d.fill(0, o, o + 12); d[126 + h] = 0; return; } d[o] = d[o + 1] = 1; d.set(p, o + 2); d[126 + h] = gap; };
  return { exits: () => exits, d, step, world, centre, tip, pressed: () => out.filter(x => x.startsWith('pulsante')) };
}
const cases = {
  'tocco rapido: una sola pressione'() { const s = start(), [x, y] = s.centre('nuovo'); for (const z of [0.15, 0.1, 0.05, 0.005, -0.03, -0.05, -0.02, 0.01, 0.06, 0.15]) { s.tip(1, s.world(x, y, z)); s.step(); } assert.deepEqual(s.pressed(), ['pulsante nuovo (dito)']); },
  'dito tremante sul pulsante: una sola pressione'() { const s = start(), [x, y] = s.centre('nuovo'); s.tip(0, s.world(x, y, 0.1)); s.step(); for (let i = 0; i < 90; i++) { s.tip(0, s.world(x, y, 0.014 + 0.006 * Math.sin(i))); s.step(); } assert.equal(s.pressed().length, 1); },
  'due tocchi: due pressioni'() { const s = start(), [x, y] = s.centre('nuovo'); for (let n = 0; n < 2; n++) for (let i = 0; i < 50; i++) { s.tip(1, s.world(x, y, 0.06 + 0.06 * Math.cos(i / 50 * 2 * Math.PI))); s.step(); } assert.equal(s.pressed().length, 2); },
  'dito che arriva da dietro: niente'() { const s = start(), [x, y] = s.centre('nuovo'); for (const z of [-0.2, -0.1, -0.05, 0.005, 0.02]) { s.tip(1, s.world(x, y, z)); s.step(); } assert.equal(s.pressed().length, 0); },
  'dito che copre il pulsante e pizzica'() { const s = start(), w = s.world(...s.centre('nuovo'), 0), p = w.map((v, i) => [0, 1.5, 0][i] + (v - [0, 1.5, 0][i]) * 0.65); for (const g of [0.06, 0.04, 0.02, 0.012, 0.01, 0.018, 0.012, 0.05]) { s.tip(1, p, g); s.step(); } assert.deepEqual(s.pressed(), ['pulsante nuovo (pizzico)']); },
  'pizzico lontano dai pulsanti (mani sul cubo): niente'() { const s = start(); for (let i = 0; i < 40; i++) { s.tip(0, [-0.03, 1.25, -0.35], i % 8 < 4 ? 0.01 : 0.05); s.tip(1, [0.03, 1.25, -0.35], i % 6 < 3 ? 0.01 : 0.05); s.step(); } assert.equal(s.pressed().length, 0); },
  'Esci chiede conferma: due tocchi chiudono, uno no'() { for (const [n, wait, want] of [[1, 0, 0], [2, 20, 1], [2, 400, 0]]) { const s = start(), [x, y] = s.centre('esci'); for (let k = 0; k < n; k++) { for (let i = 0; i < 50; i++) { s.tip(1, s.world(x, y, 0.06 + 0.06 * Math.cos(i / 50 * 2 * Math.PI))); s.step(); } s.tip(1, null); for (let i = 0; i < wait; i++) s.step(); } assert.equal(s.exits(), want); } },
  'controller e grilletto'() { const s = start(), w = s.world(...s.centre('foto'), 0), o = [0.2, 1.2, -0.1]; s.d[100] = s.d[105] = 1; s.d.set(o, 106); s.d.set(w.map((v, i) => v - o[i]), 109); s.step(); s.d[124] = 1; s.step(); s.step(); assert.deepEqual(s.pressed(), ['pulsante foto (grilletto)']); },
};
let bad = 0; for (const [n, f] of Object.entries(cases)) try { f(); console.log('ok  ', n); } catch (e) { bad++; console.log('NO  ', n, e.message); } process.exit(bad ? 1 : 0);
