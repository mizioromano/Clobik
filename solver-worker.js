// Risolutore a due fasi (cubejs, MIT). Le tabelle si calcolano una volta e restano in IndexedDB: dalle volte successive è subito pronto.
importScripts('cube.js', 'solve.js');
const KEY = 'tabelle-1';
const db = new Promise((ok, no) => { const r = indexedDB.open('cuboAR', 1); r.onupgradeneeded = () => r.result.createObjectStore('t'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const ask = (mode, fn) => db.then(d => new Promise((ok, no) => { const q = fn(d.transaction('t', mode).objectStore('t')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }));
const ready = (async () => {
  let t = null; try { t = await ask('readonly', s => s.get(KEY)); } catch { }
  if (t) { Object.assign(Cube.moveTables, t.m); Object.assign(Cube.pruningTables, t.p); }
  Cube.initSolver(); postMessage({ ready: true, cached: !!t });
  if (!t) ask('readwrite', s => s.put({ m: { ...Cube.moveTables }, p: { ...Cube.pruningTables } }, KEY)).catch(() => { });
})();
onmessage = async e => {
  const { id, state } = e.data;
  try { await ready; postMessage({ id, moves: Cube.fromString(state).solve() }); } catch (err) { postMessage({ id, error: String(err) }); }
};
