// Un mezzo giro fatto in due quarti deve suonare come due mosse riuscite; una mossa sbagliata no.
require('../core.js'); require('../guide.js'); const C = globalThis.Cubo, assert = require('assert');
const go = (plan, done) => { const ev = [], g = new globalThis.Guide(async () => [], e => ev.push(e)); g.mode = 'guide'; g.plan = [...plan]; g.idx = 0; g.state = plan.reduceRight((s, m) => C.apply(s, C.makeMove(m[0], -C.turns(m))), C.SOLVED); g.means = C.REFLAB; for (const m of done) g.track({ done: m }, 1000); return [ev.join(), g.state === C.SOLVED, g.move]; };
assert.deepEqual(go(['F2', 'R'], ['F', 'F']), ['auto,auto', false, 'R']);
assert.deepEqual(go(['F2', 'R'], ["F'", "F'"]), ['auto,auto', false, 'R']);
assert.deepEqual(go(['F2', 'R'], ['F2']), ['auto', false, 'R']);
assert.deepEqual(go(['F2'], ['F', 'F']), ['auto,done', true, null]);
assert.equal(go(['F', 'R'], ["F'"])[0], 'fix'); assert.equal(go(['F2', 'R'], ['U'])[0], 'fix');
console.log('suoni ok');
