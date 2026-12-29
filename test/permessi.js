// Permesso della telecamera: negato, solo telecamera virtuale, immagini nere, ferme, e telecamera che si ferma durante l'AR.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),p=require('path');const A=p.join(__dirname,'..');
http.createServer((q,r)=>{const f=p.join(A,q.url==='/'?'index.html':q.url.slice(1).split('?')[0]);fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':f.endsWith('js')?'text/javascript':'text/html'});r.end(d)})}).listen(8130);
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
await Promise.all(['negato','virtuale','richiesta','permessi','nera','ferma','ok'].map(async c=>{const x=await b.newContext(),pg=await x.newPage();pg.on('pageerror',e=>console.log(c,'ERR',e.message));
 await pg.addInitScript({path:p.join(__dirname,'node_modules/iwer/build/iwer.min.js')});
 await pg.addInitScript(c=>{const d=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:false});d.installRuntime({forceInstall:true});const v=document.createElement('canvas');v.width=1280;v.height=960;const g=v.getContext('2d');let k=0;self.__stop=false;setInterval(()=>{if(self.__stop||(c==='ferma'&&k>0))return;k++;g.fillStyle=c==='nera'?'#000':`hsl(${k*7%360} 50% 50%)`;g.fillRect(0,0,1280,960)},40);
  navigator.permissions.query=async()=>({state:'prompt'});navigator.mediaDevices.enumerateDevices=async()=>[{kind:'videoinput',label:'camera 1, facing back',deviceId:'a'}];
  let concesso=c!=='richiesta'&&c!=='virtuale';const F={kind:'videoinput',label:'camera 0, facing front',deviceId:'z'},B={kind:'videoinput',label:'camera 1, facing back',deviceId:'a'},B2={kind:'videoinput',label:'camera 2, facing back',deviceId:'b'};
  navigator.mediaDevices.enumerateDevices=async()=>c==='permessi'?[F,B2,B]:concesso?[F,B]:[F];self.__q='';
  // come il Quest: finché «Headset cameras» non è concesso si vede solo la telecamera dell'avatar, e un vincolo "exact" fallisce senza finestra
  navigator.mediaDevices.getUserMedia=async q=>{const x=q.video;self.__q+=JSON.stringify(x.facingMode||x.deviceId||x);if(c==='negato')throw new DOMException('Permission denied','NotAllowedError');
   if(!concesso&&x.facingMode?.exact)throw new DOMException('','OverconstrainedError');if(c==='richiesta'&&!concesso){self.__finestra=true;await new Promise(r=>setTimeout(r,1500));setTimeout(()=>{concesso=true},600)}
   if(c==='permessi'){if(x.facingMode?.exact)throw new DOMException('','OverconstrainedError');if(x.deviceId?.exact==='a')throw new DOMException('Could not start video source','NotReadableError');const s=v.captureStream(30);Object.defineProperty(s.getVideoTracks()[0],'label',{value:x.deviceId?.exact==='b'?B2.label:F.label});return s}
   const s=v.captureStream(30);Object.defineProperty(s.getVideoTracks()[0],'label',{value:concesso&&!(c==='richiesta'&&!x.deviceId)?B.label:F.label});return s}},c);
 await pg.goto('http://localhost:8130/');await pg.waitForTimeout(800);await pg.click('#go');await pg.waitForFunction(()=>!/Aspetto/.test(document.getElementById('go').textContent),null,{timeout:25000});
 const st=()=>pg.evaluate(()=>[document.getElementById('go').textContent,document.getElementById('note').textContent.slice(0,95),!!__cubo.session,__q].join(' | '));console.log(c,'->',await st(),'\n    ',(await pg.locator('#log div').allTextContents()).join(' > '));if(c==='virtuale')await pg.screenshot({path:'/tmp/perm.png'});
 if(c==='nera'){await pg.click('#force');await pg.waitForTimeout(1500);console.log('nera, entra comunque ->',await st());await pg.waitForTimeout(8000);console.log('nera, dopo ->',await st())}
 if(c==='ok'){await pg.click('#go');await pg.waitForTimeout(1500);console.log('in AR ->',await st());await pg.evaluate(()=>{__stop=true});await pg.waitForTimeout(7000);console.log('telecamera ferma in AR ->',await st())}}));
{const pg=await b.newPage();await pg.route('**/xr.js*',r=>r.abort());await pg.goto('http://localhost:8130/');await pg.click('#go');console.log('app non caricata ->',await pg.textContent('#note'))}
await b.close();process.exit()})();
