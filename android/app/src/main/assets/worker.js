// Fa girare detector-worker.js e solver-worker.js della versione web, senza modifiche, dentro l'app.
var self = globalThis, out = null, onmessage = null; // onmessage dichiarata: qui V8 gira in modo stretto
var importScripts = () => { };            // i file li carica Java
var performance = { now: () => Date.now() };
var postMessage = m => { out = JSON.stringify(m); };
var detect = (buf, json) => { const d = JSON.parse(json); d.px = new Uint8Array(buf, 0, d.w * d.h * 4); out = null; onmessage({ data: d }); return out; };
var solve = json => { out = null; onmessage({ data: JSON.parse(json) }); };
var take = () => out;
var detectShared = json => detect(memoria, json); // i pixel sono già nella memoria condivisa
