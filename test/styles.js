// Cubi realistici: con e senza adesivi, riflessi, sfumature, sfocatura, rumore, poca luce. Quante facce lette e quante sbagliate.
const {chromium}=require('playwright');const p=require('path'),fs=require('fs');
(async()=>{const b=await chromium.launch();const pg=await b.newPage();for(const f of['core.js','render.js'])await pg.addScriptTag({path:p.join(__dirname,'..',f)});
const r=await pg.evaluate(SIZE=>{const C=Cubo,G=Disegno;let sd=11;const R=()=>(sd=(sd*16807)%2147483647)/2147483647;
 const pal={U:[215,215,210],R:[170,25,40],F:[25,145,80],D:[222,200,40],L:[230,100,40],B:[30,80,160]};
 const styles={adesivi:{s:.42,r:.08,gap:[12,12,14]},adesiviBianco:{s:.41,r:.08,gap:[205,205,200]},senza:{s:.475,r:.13,gap:null},senzaLucido:{s:.475,r:.13,gap:null,shine:1},buio:{s:.475,r:.13,gap:null,dim:.4,noise:20,shine:.4},sfocato:{s:.475,r:.13,gap:null,blur:1.6,noise:12},adesiviDifficile:{s:.42,r:.08,gap:[12,12,14],shine:1,blur:1.2,noise:16,dim:.6}};
 const cv=document.createElement('canvas');cv.width=cv.height=400;const g=cv.getContext('2d',{willReadFrequently:true});const out={},img=[];
 for(const[name,s]of Object.entries(styles)){const o=out[name]={vis:0,ok:0,parz:0,sbagl:0,vuoti:0};
 for(let n=0;n<40;n++){let st=C.SOLVED;for(let i=0;i<20;i++)st=C.apply(st,C.MOVES[R()*18|0]);const f='URFDLB'[R()*6|0],P=G.look(f,0,(R()-.5)*80,(R()-.5)*80,13+R()*12,0,0,(R()-.5)*90),eye=G.eyeOf(P);
  const z=868/P.t[2],side=z*6,k=Math.min(1,400/side),cam={f:868*k,cx:200,cy:200};const dim=(s.dim||1)*(.8+R()*.3);
  const sc=c=>`rgb(${c.map(v=>Math.round(Math.min(255,v*dim))).join()})`;
  g.filter='none';g.fillStyle=sc([150,140,130]);g.fillRect(0,0,400,400);g.fillStyle=sc([95,76,61]);g.fillRect(0,220,400,180);
  const lig=C.norm([R()-.5,1,R()]);if(s.blur)g.filter=`blur(${s.blur*k}px)`;
  const pj=q=>G.proj(cam,G.toCam(P,q));
  C.CELLS.forEach((c,i)=>{if(C.dot(C.add(eye,c.p,-1),c.n)<=0)return;const l=.55+.45*Math.max(0,C.dot(c.n,lig)),col=pal[st[i]].map(v=>v*l);
   const quad=h=>[[-h,-h],[h,-h],[h,h],[-h,h]].map(([a,b])=>pj(C.add(C.add(c.p,c.u,a),c.v,b)));const path=q=>{g.beginPath();q.forEach(v=>g.lineTo(...v));g.closePath()};
   path(quad(.5));g.fillStyle=s.gap?sc(s.gap.map(v=>v*l)):sc(col.map(v=>v*.35));g.fill();
   path(quad(s.s-s.r));g.lineJoin='round';const Q=quad(s.s),gr=g.createLinearGradient(...Q[0],...Q[2]);gr.addColorStop(0,sc(col.map(v=>v*1.08)));gr.addColorStop(1,sc(col.map(v=>v*.86)));g.fillStyle=g.strokeStyle=gr;g.lineWidth=2*s.r*868*k/G.toCam(P,c.p)[2];g.fill();g.stroke();});
  if(s.shine)for(let q=0;q<3;q++){const x=200+(R()-.5)*z*k*2.4,y=200+(R()-.5)*z*k*2.4,rr=z*k*(.3+R()*.5),gg=g.createRadialGradient(x,y,0,x,y,rr);gg.addColorStop(0,`rgba(255,255,255,${.6*s.shine})`);gg.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gg;g.fillRect(0,0,400,400)}
  g.filter='none';const d=g.getImageData(0,0,400,400),N=s.noise||8;for(let i=0;i<d.data.length;i++)if(i%4<3)d.data[i]+=(R()+R()-1)*N*1.6;
  const m={};for(const q in pal)m[q]=C.lab(pal[q].map(v=>Math.min(255,v*dim*.8)));
  const vis=[...C.FACES].filter(q=>C.dot(C.norm(C.add(eye,C.mul(C.FR[q].n,1.5),-1)),C.FR[q].n)>.42).length;o.vis+=vis;
  const q2=SIZE,s2=document.createElement('canvas');s2.width=s2.height=q2;const k2=s2.getContext('2d',{willReadFrequently:true});g.putImageData(d,0,0);k2.imageSmoothingQuality='medium';k2.drawImage(cv,0,0,q2,q2);const fs=C.detect(k2.getImageData(0,0,q2,q2).data,q2,q2,5);if(!fs.length)o.vuoti++;for(const q of fs){const l=q.rgb.map(c=>C.nearest(C.lab(c),m)),a=C.match(st,l,q.ok);a.miss>2?o.sbagl++:q.n===9?o.ok++:o.parz++}
  if(n<1){g.putImageData(d,0,0);g.strokeStyle='#f0f';g.lineWidth=2;for(const q of fs){g.beginPath();q.quad.forEach(v=>g.lineTo(v[0]*400/SIZE,v[1]*400/SIZE));g.closePath();g.stroke()}img.push(cv.toDataURL())}}}
 return{out,img}},+(process.env.LATO||400));
r.img.forEach((x,i)=>fs.writeFileSync('/tmp/c'+i+'.png',Buffer.from(x.split(',')[1],'base64')));console.table(r.out);await b.close()})();
