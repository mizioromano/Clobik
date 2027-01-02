// Visore simulato (IWER) + telecamera simulata con la geometria del Quest 3: ciclo completo, precisione e tempi.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),p=require('path');
const A=p.join(__dirname,'..');const PITCH=+(process.env.PITCH||0.19),LIM=+(process.env.LIM||120)*1000;
http.createServer((q,r)=>{const f=p.join(A,q.url==='/'?'index.html':q.url.slice(1).split('?')[0]);fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':f.endsWith('js')?'text/javascript':'text/html'});r.end(d)})}).listen(+process.env.PORT||8124);
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});const pg=await b.newPage({viewport:{width:1100,height:620},deviceScaleFactor:+(process.env.DSF||1)});
pg.on('console',m=>{if(!/GPU stall|GL Driver/.test(m.text()))console.log('C',m.text())});pg.on('pageerror',e=>console.log('ERR',e.message,(e.stack||'').split('\n').slice(1,3).join('|')));
await pg.addInitScript({path:p.join(__dirname,'node_modules/iwer/build/iwer.min.js')});
await pg.addInitScript(([FOV,VIDEO])=>{
  const dev=self.__dev=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:false});dev.installRuntime({forceInstall:true});
  dev.position.set(0,1.5,0);dev.ipd=0.063;if(FOV)dev.fovy=FOV;if(VIDEO)delete self.MediaStreamTrackProcessor;
  const cv=document.createElement('canvas');cv.width=1280;cv.height=960;self.__camcv=cv;
  const tr=()=>{const s=cv.captureStream(30);Object.defineProperty(s.getVideoTracks()[0],'label',{value:'camera 1, facing back'});return s};
  navigator.mediaDevices.getUserMedia=async()=>self.__tr=tr();
  navigator.mediaDevices.enumerateDevices=async()=>[{kind:'videoinput',label:'camera 1, facing back',deviceId:'a'},{kind:'videoinput',label:'camera 2, facing back',deviceId:'b'}];
},[+(process.env.FOV||0),process.env.VIDEO]);
await pg.goto('http://localhost:'+(process.env.PORT||8124)+'/');await pg.waitForTimeout(1500);await pg.screenshot({path:'/tmp/x0.png'});
await pg.evaluate(([PITCH,NOBLACK,MUOVI])=>{
  const C=Cubo,G=Disegno,cv=__camcv,g=cv.getContext('2d',{alpha:false});
  const sim=self.__sim={real:C.SOLVED,m:null,at:0,done:true,err:[],R:null,view:0,vt:0,noise:null,log:[]};
  let l='';for(let i=0;i<20;i++){let f;do f=C.FACES[Math.random()*6|0];while(f===l);l=f;sim.real=C.apply(sim.real,C.makeMove(f,1+(Math.random()*3|0)))}
  const pal={U:'#d2d0c8',R:'#a51c2c',F:'#1d8f52',D:'#dcc022',L:'#e2672a',B:'#22509c'};
  const mulV=(R,v)=>R.map(r=>C.dot(r,v)), T=R=>[0,1,2].map(i=>R.map(r=>r[i]));
  const euler=(yw,pt,rl)=>{const cols=[[1,0,0],[0,1,0],[0,0,1]].map(v=>C.rotAbout(C.rotAbout(C.rotAbout(v,[0,1,0],yw),[1,0,0],pt),[0,0,1],rl));return T(cols)};
  const nz=document.createElement('canvas');nz.width=320;nz.height=240;const ng=nz.getContext('2d'),id=ng.createImageData(320,240);for(let i=0;i<id.data.length;i+=4){const v=Math.random()*255;id.data[i]=id.data[i+1]=id.data[i+2]=v;id.data[i+3]=16}ng.putImageData(id,0,0);
  function tick(){const now=performance.now(),q=__cubo.guide;
    // testa: piccoli movimenti
    const hy=0.05*Math.sin(now/1700),hp=-0.42+0.03*Math.sin(now/1300),hd=[0.01*Math.sin(now/1100),1.5+0.006*Math.sin(now/900),0];
    __dev.position.set(...hd);const cy=Math.cos(hy/2),sy=Math.sin(hy/2),cp=Math.cos(hp/2),sp=Math.sin(hp/2);__dev.quaternion.set(cy*sp,sy*cp,-sy*sp,cy*cp);
    // orientazioni: due viste d'angolo coprono tutte le facce; in guida cambia vista se la mossa non si vede
    const V=[[-.55,.5,.08],[.9,.45,-.1],[2.45,-.55,.12],[-2.4,-.5,0],[1.8,.5,.3],[.3,-1.05,.1]];if(q.mode==='scan')sim.view=Math.floor((now-(sim.s0||=now))/1400)%6;const vv=V[sim.view%6]; 
    const want=euler(vv[0]+0.1*Math.sin(now/2000),vv[1],vv[2]);
    if(!sim.R)sim.R=want;{const k=1-Math.exp(-Math.min(200,now-(sim.last||now))/130);sim.last=now;sim.R=sim.R.map((r,i)=>C.add(C.mul(r,1-k),want[i],k))}{let c=T(sim.R),x=C.norm(c[0]),y=C.norm(C.add(c[1],x,-C.dot(c[1],x)));sim.R=T([x,y,C.cross(x,y)])}
    const of=sim.off||(MUOVI?[.07*Math.sin(now/330),0,0]:[0,0,0]),cw=[0.02*Math.sin(now/2300)+of[0],1.31+0.01*Math.cos(now/1900)+of[1],-0.36+of[2]];
    // telecamera vera
    const hr=v=>C.rotAbout(C.rotAbout(v,[1,0,0],hp),[0,1,0],hy),cr=v=>C.rotAbout(v,[1,0,0],-PITCH);
    const ax=[[1,0,0],[0,-1,0],[0,0,-1]].map(v=>hr(cr(v))),cp0=C.add(hd,hr([-0.032,-0.0125,-0.075]));
    const m=ax.map(a=>[0,1,2].map(j=>C.dot(a,[sim.R[0][j],sim.R[1][j],sim.R[2][j]]))),t=ax.map(a=>C.dot(a,C.add(cw,cp0,-1))/0.019);
    g.fillStyle='#9b9086';g.fillRect(0,0,1280,960);g.fillStyle='#5f4c3d';g.fillRect(0,520,1280,440);g.fillStyle='#c9c2b8';g.fillRect(150,120,260,340);g.fillStyle='#38444f';g.fillRect(900,80,200,460);
    let layer=null;
    if(q.mode==='guide'){
      if(sim.m!==q.idx+'/'+q.plan.length){if(sim.m)(sim.late||(sim.late=[])).push(sim.done?Math.round(now-sim.at-1150):-1);if(sim.m&&!sim.done)sim.real=C.apply(sim.real,sim.mv);sim.m=q.idx+'/'+q.plan.length;sim.at=now;sim.mv=q.idx===3&&!sim.wrong?(sim.wrong=1,Cubo.MOVES.find(m=>m[0]!==q.move[0]&&m[0]!==({U:'D',D:'U',L:'R',R:'L',F:'B',B:'F'})[q.move[0]])):q.move;sim.done=false}
      const x=(now-sim.at-700)/450;if(!sim.done){if(x>=1){sim.real=C.apply(sim.real,sim.mv);sim.done=true;sim.tdone=now}else if(x>0){const k=C.turns(sim.mv);layer={f:sim.mv[0],ang:(k===3?1:-k)*Math.PI/2*x}}}
      else if(now-sim.tdone>1200){sim.view=(sim.view+1)%6;sim.tdone=now;sim.log.push('gira '+sim.mv)}
    }
    if(q.mode==='check'&&now-sim.tdone>1800){sim.view=(sim.view+1)%6;sim.tdone=now} // mosse finite: la persona mostra le facce
    G.cube(g,{m,t},{f:868,cx:640,cy:480},sim.real,layer,pal,NOBLACK);
    // dita sui bordi
    g.fillStyle='#c98f6c';for(const s of[-1,1]){const P=G.proj({f:868,cx:640,cy:480},G.toCam({m,t},[0,0,0]));g.beginPath();g.ellipse(P[0]+s*85,P[1]+60*Math.sin(now/1400),34,17,s*-0.5,0,7);g.fill()}
    g.drawImage(nz,Math.random()*-60,Math.random()*-60,1360,1040);
    const c=__cubo.cube;if(c&&q.mode==='guide'&&now-c.seen<100){const o=__cubo.on,e=Math.hypot(...C.add(C.add([o[12],o[13],o[14]],[0,1.6,0]),cw,-1))*1000,a=Math.acos(Math.min(1,(C.dot(c.x,[sim.R[0][0],sim.R[1][0],sim.R[2][0]]))))*57.3;sim.err.push([e,a])}
    const w=__cubo.shown;if(w&&w.state){const L=self.__D||(self.__D=[]),l=L[L.length-1],z=w.pose.flat().map(v=>v.toFixed(1)).join();if(!l||l.s!==w.state||l.z!==z)L.push({t:Math.round(now),c:l?(l.s!==w.state?'colori':'')+(l.z!==z?' vista':''):'inizio',s:w.state,z,vero:w.state===sim.real})}
    setTimeout(tick,25)}
  tick();
},[PITCH,!process.env.NERO,process.env.MUOVI]);
await pg.click("#go",{timeout:5000});await pg.waitForFunction(()=>document.getElementById('go').textContent==='Entra in AR',null,{timeout:12000});await pg.screenshot({path:'/tmp/x05.png'});await pg.click("#go");if(process.env.STOP){await pg.waitForTimeout(300);await pg.evaluate(()=>__tr.getTracks().forEach(t=>t.stop()))}const t=Date.now();let last='',last2,shot=0;
while(Date.now()-t<LIM){const s=await pg.evaluate(()=>{const c=__cubo,q=c.guide;return{mode:q.mode,shots:q.shots.length,cand:q.cand.map(c=>c.num.join('')).join(),idx:q.idx,len:q.plan.length,mv:q.move,same:q.state===__sim.real,note:q.note,log:__sim.log.splice(0).join(),ms:+c.stats.ms.toFixed(1),loop:+c.stats.loop.toFixed(0),hz:+c.stats.hz.toFixed(0),cam:c.stats.cam,via:c.stats.via,again:c.stats.again,n:document.getElementById('note').textContent}});
 const k=[s.mode,s.shots,s.idx,s.len].join();if(k!==last){console.log(((Date.now()-t)/1000).toFixed(1),JSON.stringify(s));last=k}
 if(s.mode==='scan'&&s.shots===3&&shot<1){shot=1;await pg.screenshot({path:'/tmp/x1.png'});fs.writeFileSync('/tmp/p1.png',Buffer.from((await pg.evaluate(()=>__cubo.pc.toDataURL())).split(',')[1],'base64'))}
 if(s.mode==='guide'&&s.idx>=1&&shot<2){shot=2;await pg.waitForTimeout(350);await pg.screenshot({path:'/tmp/x2.png'});fs.writeFileSync('/tmp/cam.png',Buffer.from((await pg.evaluate(()=>__camcv.toDataURL())).split(',')[1],'base64'))}
 if(process.env.INPUT&&s.mode==='guide'&&!globalThis.did){globalThis.did=1;await pg.addStyleTag({content:'body>*:not(div){visibility:hidden}'});
  const aim=(px,py)=>pg.evaluate(([px,py])=>{const {panel,PW,PH}=__cubo,m=panel.m,c=__dev.controllers.right,x=[m[0],m[1],m[2]],y=[m[4],m[5],m[6]],z=[m[8],m[9],m[10]];const p=[0,1,2].map(i=>m[12+i]+x[i]*(px/1024-.5)*PW+y[i]*(.5-py/389)*PH+z[i]*.2);const w=Math.sqrt(1+x[0]+y[1]+z[2])/2;c.quaternion.set((y[2]-z[1])/(4*w),(z[0]-x[2])/(4*w),(x[1]-y[0])/(4*w),w);c.position.set(p[0],p[1]+1.6,p[2])},[px,py]);
  const trig=v=>pg.evaluate(v=>__dev.controllers.right.updateButtonValue('trigger',v),v),st=()=>pg.evaluate(()=>[__cubo.guide.mode,__cubo.guide.idx,__cubo.guide.shots.length].join(' '));
  const hit=async(px,n,id)=>{for(let i=0;i<30;i++){await aim(px,304+(i%5-2)*18);await pg.waitForTimeout(50);if(await pg.evaluate(()=>__cubo.hover)===id)break}await trig(1);await pg.waitForTimeout(60);await trig(0);await pg.waitForTimeout(40);console.log(n,await st(),await pg.evaluate(()=>__cubo.hover))};
  console.log('prima',await st());await hit(873,'fatto','next');await hit(637,'indietro','back');await hit(165,'sovrapponi','sopra');await pg.waitForTimeout(300);await pg.screenshot({path:'/tmp/x4.png'});await hit(401,'allinea','allinea');
  const cal=()=>pg.evaluate(()=>[__cubo.align,...['yaw','pitch','f'].map(k=>__cubo.cal[k].toFixed(3))].join(' '));console.log('cal',await cal());
  await pg.evaluate(()=>{const c=__dev.controllers.right;c.position.x+=.5;c.position.z+=.1});await pg.waitForTimeout(100);await trig(1);await pg.waitForTimeout(120);await pg.evaluate(()=>{const c=__dev.controllers.right;c.position.x+=.03;c.position.y+=.02});await pg.waitForTimeout(150);await trig(0);console.log('trascina',await cal());
  for(let i=0;i<20;i++){await aim(918,63);await pg.waitForTimeout(50);if(await pg.evaluate(()=>__cubo.hover)==='foto')break}await trig(1);await pg.waitForTimeout(80);await trig(0);await pg.waitForTimeout(1500);console.log('foto',await pg.evaluate(()=>document.querySelectorAll('#shots figure').length+' '+__cubo.hover+' '+[...document.querySelectorAll('#log div')].at(-1)?.textContent));const im=await pg.evaluate(async()=>{const i=document.querySelector('#shots img');if(!i)return'';const b=await(await fetch(i.src)).blob();return new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)})});if(im)fs.writeFileSync('/tmp/foto.png',Buffer.from(im.split(',')[1],'base64'));await pg.waitForTimeout(2600);
  await hit(580,'azzera','zero');console.log(await cal());await hit(860,'salva','salva');console.log(await cal());await hit(165,'accanto','sopra');await hit(401,'rileggi','nuovo');await pg.evaluate(()=>__cubo.session.end());await pg.waitForTimeout(500);const seen=()=>pg.evaluate(()=>[document.querySelectorAll('#shots figure').length,document.querySelector('#photos').hidden,Math.round(document.querySelector('#photos').getBoundingClientRect().top)].join(' '));console.log('foto dopo AR',await seen());await pg.screenshot({path:'/tmp/x6.png'});await pg.reload();await pg.waitForTimeout(1200);console.log('foto dopo ricarica',await seen());process.exit()}
 if(s.mode==='guide'&&s.idx>=3&&shot<3){shot=3;await pg.waitForTimeout(300);await pg.screenshot({path:'/tmp/x3.png'})}
 if(process.env.FUORI&&s.mode==='guide'&&s.idx>=1&&!globalThis.fu){globalThis.fu=1;const fr=()=>pg.evaluate(()=>JSON.stringify(__cubo.frame));console.log(await fr());for(const [x,y,z] of [[-.2,0,0],[.2,0,0],[0,0,-.9],[0,0,0],[5,0,0]]){await pg.evaluate(o=>{__sim.off=o},[x,y,z]);await pg.waitForTimeout(1700);console.log([x,y,z],await fr());await pg.screenshot({path:`/tmp/f${x}${z}.png`})}break}
 last2=s;if(s.mode==='done'||(process.env.SCAN&&s.mode==='guide'))break;await pg.waitForTimeout(60)}
console.log('RITARDI ms',await pg.evaluate(()=>(__sim.late||[]).join(' ')));console.log('DISEGNO',await pg.evaluate(()=>(self.__D||[]).map(d=>d.t+' '+d.c+' '+d.vero).join(' | ')));console.log('fine',JSON.stringify(last2));if((await pg.evaluate(()=>__cubo.guide.mode))==='scan')console.log(await pg.evaluate(async()=>{const pal={U:'#d2d0c8',R:'#a51c2c',F:'#1d8f52',D:'#dcc022',L:'#e2672a',B:'#22509c'};const m={};for(const k in pal)m[k]=Cubo.lab([1,3,5].map(q=>parseInt(pal[k].slice(q,q+2),16)));const lb=r=>r.map(c=>c?Cubo.nearest(Cubo.lab(c),m):'?').join('');let o='shots '+__cubo.guide.shots.map(s=>lb(s.rgb)).join(' ')+'\nreal '+__sim.real.match(/.{9}/g).join(' ');for(let i=0;i<12;i++){await new Promise(r=>setTimeout(r,450));const g=__camcv.getContext('2d').getImageData(400,150,520,520);const f=Cubo.detect(g.data,520,520,6);o+='\n'+__sim.view+' '+f.map(d=>lb(d.rgb)+d.n+' '+d.ok.map(Number).join('')).join(' | ')}return o}));console.log(await pg.evaluate(()=>{const q=(a,k)=>{a=[...a].sort((x,y)=>x-y);return[a[a.length>>1],a[a.length*.95|0]].map(v=>v?.toFixed(1))};return JSON.stringify({campioni:__sim.err.length,mm:q(__sim.err.map(e=>e[0])),gradi:q(__sim.err.map(e=>e[1]))})}));
await pg.waitForTimeout(300);await pg.screenshot({path:'/tmp/x9.png'});await b.close();process.exit()})();
