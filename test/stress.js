// Viste casuali del cubo: quante facce lette, quante sbagliate, per diverse soglie. Esegue nel browser.
const {chromium}=require('playwright');const p=require('path');
(async()=>{const b=await chromium.launch();const pg=await b.newPage();for(const f of['core.js','render.js'])await pg.addScriptTag({path:p.join(__dirname,'..',f)});
const r=await pg.evaluate(()=>{const C=Cubo,G=Disegno,cv=document.createElement('canvas');cv.width=1280;cv.height=960;const g=cv.getContext('2d',{willReadFrequently:true,alpha:false}),sm=document.createElement('canvas'),s=sm.getContext('2d',{willReadFrequently:true});
 let sd=7;const R=()=>(sd=(sd*16807)%2147483647)/2147483647;const pal={U:'#d2d0c8',R:'#a51c2c',F:'#1d8f52',D:'#dcc022',L:'#e2672a',B:'#22509c'};const m={};for(const k in pal)m[k]=C.lab([1,3,5].map(q=>parseInt(pal[k].slice(q,q+2),16)));
 const ims=[];for(let n=0;n<100;n++){let st=C.SOLVED;for(let i=0;i<20;i++)st=C.apply(st,C.MOVES[R()*18|0]);
  const f='URFDLB'[R()*6|0],P=G.look(f,0,(R()-.5)*90,(R()-.5)*90,14+R()*16,(R()-.5)*2,(R()-.5)*2,(R()-.5)*90),cam={f:868,cx:640,cy:480};
  g.fillStyle='#9b9086';g.fillRect(0,0,1280,960);g.fillStyle='#5f4c3d';g.fillRect(0,520,1280,440);G.cube(g,P,cam,st,null,pal);
  const c=G.proj(cam,P.t),z=868/P.t[2];if(n%2){g.fillStyle='#c98f6c';for(const q of[-1,1]){g.beginPath();g.ellipse(c[0]+q*z*1.6,c[1]+(R()-.5)*z*3,z*.8,z*.4,R()*3,0,7);g.fill()}}
  const w=z*6,o=Math.min(400,Math.round(w));sm.width=sm.height=o;s.filter=n%3?'none':'blur(0.8px)';s.drawImage(cv,c[0]-w/2,c[1]-w/2,w,w,0,0,o,o);const d=s.getImageData(0,0,o,o);for(let i=0;i<d.data.length;i++)if(i%4<3)d.data[i]+=(R()+R()-1)*14;
  // facce ben visibili
  const eye=G.eyeOf(P);const vis=[...C.FACES].filter(q=>{const v=C.add(eye,C.mul(C.FR[q].n,1.5),-1);return C.dot(C.norm(v),C.FR[q].n)>.35}).length;ims.push({d:d.data,o,st,vis})}
 const T=performance.now();const o={vis:0,good:0,part:0,bad:0,none:0,log:[],img:[]};
 ims.forEach((x,i)=>{o.vis+=x.vis;const f=C.detect(x.d,x.o,x.o,5);if(!f.length)o.none++;let B=0;for(const q of f){const l=q.rgb.map(c=>C.nearest(C.lab(c),m)),a=C.match(x.st,l,q.ok);if(a.miss){B=1;o.bad++;o.log.push([i,'n'+q.n,'miss'+a.miss,l.join(''),x.st.match(/.{9}/g).join(' '),'facce'+f.length].join('  '))}else q.n===9?o.good++:o.part++}
 if(B&&o.img.length<6){const c=document.createElement('canvas');c.width=c.height=x.o;const k=c.getContext('2d');k.putImageData(new ImageData(x.d,x.o,x.o),0,0);k.strokeStyle='#f0f';k.lineWidth=2;for(const q of f){k.beginPath();q.quad.forEach(p=>k.lineTo(...p));k.closePath();k.stroke()}o.img.push(c.toDataURL())}});o.ms=((performance.now()-T)/ims.length).toFixed(1);return o});
r.img.forEach((x,i)=>require('fs').writeFileSync('/tmp/b'+i+'.png',Buffer.from(x.split(',')[1],'base64')));delete r.img;console.log(r);await b.close()})();
