require('../core.js'); const C=globalThis.Cubo; const Cube=require('cubejs');
let bad=0;
for(const m of C.MOVES){const c=new Cube();c.move(m);if(c.asString()!==C.apply(C.SOLVED,m)){bad++;console.log('perm',m)}}
let t=Date.now();Cube.initSolver();console.log('init',Date.now()-t);
let multi=0,wrong=0,tt=0,maxlen=0;
for(let i=0;i<60;i++){
  const s=Cube.random().asString();if(C.check(s)){bad++;console.log('check',C.check(s))}
  // facce viste con rotazioni casuali
  const faces={};const ks=[...C.FACES].map(()=>Math.random()*4|0);[...C.FACES].forEach((f,q)=>faces[f]=C.VIEW[f][ks[q]].map(i=>s[i]));
  t=Date.now();const r=C.resolveRolls(faces);tt+=Date.now()-t;if(r.count>1)multi++;if(r.state!==s)wrong++;
  let z=s;const sol=Cube.fromString(s).solve().split(' ');maxlen=Math.max(maxlen,sol.length);for(const m of sol)z=C.apply(z,m);if(z!==C.SOLVED){bad++;console.log('solve')}
}
const s=Cube.random().asString().split('');[s[1],s[46]]=[s[46],s[1]];console.log('invalid example',C.check(s.join('')));
console.log({bad,multi,wrong,rollms:tt/60,maxlen});
