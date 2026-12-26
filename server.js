'use strict';
const http=require('node:http'), https=require('node:https'), fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto'), os=require('node:os');
const {repoURL,download,checkManifest,compare}=require('./updater');
const {buildClientInstaller}=require('./lib/client-installer');
const {isLocal,requestAllowed,expectedOrigin,secureRequest}=require('./lib/relay-network');
const ROOT=__dirname, DATA=path.join(ROOT,'dati'), DB=path.join(DATA,'server.json');
fs.mkdirSync(DATA,{recursive:true});
const env=process.env, PORT=Number(env.RELAY_PORT||8787), HOST=env.RELAY_HOST||'127.0.0.1';
const tls=!!(env.RELAY_CERT&&env.RELAY_KEY); let state;
if(fs.existsSync(DB)){state=JSON.parse(fs.readFileSync(DB,'utf8'));}else{state={invite:crypto.randomBytes(5).toString('hex').toUpperCase(),users:[],rooms:[{id:'generale',name:'Generale',type:'text'},{id:'gaming',name:'Gaming',type:'text'},{id:'offtopic',name:'Fuori tema',type:'text'},{id:'voce',name:'Sala amici',type:'voice'}],messages:[]};save();}
function save(){const tmp=DB+'.tmp';fs.writeFileSync(tmp,JSON.stringify(state,null,2),{mode:0o600});fs.renameSync(tmp,DB);}
const sessions=new Map(), streams=new Map(), voice=new Map(), attempts=new Map();
const id=()=>crypto.randomUUID();
function publicUser(u){return {id:u.id,name:u.name,role:u.role};}
function token(req){return /(?:^|;\s*)relay_session=([a-f0-9]+)/.exec(req.headers.cookie||'')?.[1];}
function user(req){const t=token(req),s=sessions.get(t);if(!s||s.exp<Date.now()){if(t)sessions.delete(t);return null;}return state.users.find(u=>u.id===s.uid)||null;}
function json(res,code,obj){res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj));}
function send(res,event,data){try{res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);}catch{}}
function emit(event,data,uid){for(const [r,u] of streams)if(!uid||u===uid)send(r,event,data);}
function online(){return [...new Set(streams.values())];}
function presence(){emit('presence',online());}
function roomVoices(room){return Array.from(voice).filter(([,v])=>v.room===room).map(([uid,v])=>({id:uid,...v}));}
function leaveVoice(uid){const old=voice.get(uid);if(old){voice.delete(uid);emit('voice',{room:old.room,peers:roomVoices(old.room)});}}
function body(req){return new Promise((resolve,reject)=>{let size=0;const chunks=[];req.on('data',c=>{size+=c.length;if(size>65536){reject(new Error('Richiesta troppo grande'));req.destroy();}else chunks.push(c);});req.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}'));}catch{reject(new Error('JSON non valido'));}});req.on('error',reject);});}
function loginCookie(req,res,u){let key=crypto.randomBytes(32).toString('hex');sessions.set(key,{uid:u.id,exp:Date.now()+7*86400000});res.setHeader('Set-Cookie',`relay_session=${key}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${secureRequest(req,HOST,tls)?'; Secure':''}`);}
function slow(req){const ip=req.socket.remoteAddress||'unknown',now=Date.now();let a=attempts.get(ip)||{count:0,reset:now+60000};if(a.reset<now)a={count:0,reset:now+60000};a.count++;attempts.set(ip,a);return a.count>12;}
function roomBy(r){return state.rooms.find(x=>x.id===r);}
function snapshot(u){return {me:publicUser(u),users:state.users.map(publicUser),rooms:state.rooms,online:online(),invite:u.role==='admin'?state.invite:undefined,voice:[...voice.keys()].map(uid=>({id:uid,...voice.get(uid)})),iceServers:env.RELAY_STUN?[{urls:env.RELAY_STUN}]:[]};}
const staticFiles={'/app':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/voice-meter.js':['voice-meter.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
const launcherFiles={'/launcher':['launcher.html','text/html; charset=utf-8'],'/launcher.css':['launcher.css','text/css; charset=utf-8'],'/launcher.js':['launcher.js','text/javascript; charset=utf-8']};
function localVersion(){try{return JSON.parse(fs.readFileSync(path.join(ROOT,'versione.json'),'utf8')).version||'0.2.4';}catch{return '0.2.4';}}
function lastCheck(){try{const c=JSON.parse(fs.readFileSync(path.join(ROOT,'ultimo-controllo.json'),'utf8'));return Number.isFinite(c.time)&&['updated','current','error'].includes(c.result)?{time:c.time,result:c.result}:null;}catch{return null;}}
let checkCache=null,checkPending=null;
async function checkLauncher(){if(checkCache&&Date.now()-checkCache.checkedAt<15000)return checkCache;if(checkPending)return checkPending;checkPending=(async()=>{const c=JSON.parse(fs.readFileSync(path.join(ROOT,'aggiornamenti.json'),'utf8'));const m=checkManifest(JSON.parse((await download(repoURL(c.repository)+'updates/manifest.json',32768)).toString('utf8')));const version=localVersion();checkCache={version,latest:m.version,updateAvailable:compare(m.version,version)>0,checkedAt:Date.now()};return checkCache;})();try{return await checkPending;}finally{checkPending=null;}}
async function handle(req,res){
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'");
  try{
    const url=new URL(req.url,'http://localhost'), p=url.pathname,method=req.method;
    if(!requestAllowed(req,HOST))return json(res,403,{error:'Connessione proxy non autorizzata. Usa Tailscale Serve privato e il server in modalità localhost.'});
    if(method==='POST'){const origin=req.headers.origin,expected=expectedOrigin(req,HOST,tls);if(!expected||origin!==expected)return json(res,403,{error:'Origine non consentita'});}
    if(method==='POST'&&p==='/api/launcher/build-installer'){if(!isLocal(req)||req.headers.origin!==`${tls?'https':'http'}://${req.headers.host}`||!(req.headers['content-type']||'').startsWith('application/json'))return json(res,403,{error:'La creazione è disponibile solo dal launcher locale.'});await body(req);try{const binary=await buildClientInstaller();res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename=RelaySetup.exe','Content-Length':binary.length,'Cache-Control':'no-store'});return res.end(binary);}catch(e){return json(res,e.status||500,{error:e.message});}}
    if(method==='GET'&&p==='/api/launcher/status'){if(!isLocal(req))return json(res,404,{error:'Non trovato'});return json(res,200,{version:localVersion(),lastCheck:lastCheck()});}
    if(method==='GET'&&p==='/api/launcher/check'){if(!isLocal(req))return json(res,404,{error:'Non trovato'});try{return json(res,200,await checkLauncher());}catch{return json(res,503,{error:'Controllo aggiornamenti non disponibile'});}}
    if(method==='GET'&&(p==='/'||staticFiles[p]||launcherFiles[p])){if(launcherFiles[p]&&!isLocal(req))return json(res,404,{error:'Non trovato'});const [file,mime]=p==='/'?(isLocal(req)?launcherFiles['/launcher']:staticFiles['/app']):(staticFiles[p]||launcherFiles[p]);res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'});return res.end(fs.readFileSync(path.join(ROOT,'public',file)));}
    if(method==='POST'&&(p==='/api/login'||p==='/api/register')){
      if(slow(req))return json(res,429,{error:'Troppi tentativi. Attendi un minuto.'});const b=await body(req),name=String(b.name||'').trim(),password=String(b.password||'');
      if(!/^[\p{L}\p{N}_ .-]{2,24}$/u.test(name))return json(res,400,{error:'Usa un nome utente (2–24 caratteri), non un indirizzo e-mail. Sono ammessi lettere, numeri, spazi, punto, trattino e underscore.'});
      if(password.length<8||password.length>128)return json(res,400,{error:'La password deve contenere da 8 a 128 caratteri.'});
      let u=state.users.find(x=>x.name.toLowerCase()===name.toLowerCase());
      if(p.endsWith('register')){if(u)return json(res,409,{error:'Nome già utilizzato'});if(String(b.invite||'').trim().toUpperCase()!==state.invite)return json(res,403,{error:'Codice invito non valido'});const salt=crypto.randomBytes(16).toString('hex');u={id:id(),name,salt,hash:crypto.scryptSync(password,salt,64).toString('hex'),role:state.users.length?'member':'admin'};state.users.push(u);save();emit('users',state.users.map(publicUser));}
      else{let computed=crypto.scryptSync(password,u?.salt||'dummy-salt',64);if(!u||!crypto.timingSafeEqual(computed,Buffer.from(u.hash,'hex')))return json(res,401,{error:'Credenziali errate'});}
      loginCookie(req,res,u);return json(res,200,snapshot(u));
    }
    const u=user(req);if(!u)return json(res,401,{error:'Accedi per continuare'});
    if(method==='GET'&&p==='/api/state')return json(res,200,snapshot(u));
    if(method==='GET'&&p==='/api/events'){
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();streams.set(res,u.id);send(res,'ready',snapshot(u));presence();const ping=setInterval(()=>res.write(': heartbeat\n\n'),15000);res.on('close',()=>{clearInterval(ping);streams.delete(res);if(!online().includes(u.id))leaveVoice(u.id);presence();});return;
    }
    if(method==='GET'&&p==='/api/messages'){let room=roomBy(url.searchParams.get('room'));if(!room||room.type!=='text')return json(res,404,{error:'Canale non trovato'});return json(res,200,state.messages.filter(x=>x.room===room.id).slice(-150));}
    if(method==='POST'){
      const b=await body(req);
      if(p==='/api/logout'){sessions.delete(token(req));for(const [r,uid]of streams)if(uid===u.id)r.end();leaveVoice(u.id);res.setHeader('Set-Cookie','relay_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'+(secureRequest(req,HOST,tls)?'; Secure':''));return json(res,200,{ok:true});}
      if(p==='/api/message'){const room=roomBy(b.room),text=String(b.text||'').trim();if(!room||room.type!=='text'||!text||text.length>2000)return json(res,400,{error:'Messaggio non valido'});const msg={id:id(),room:room.id,user:u.id,name:u.name,text,time:Date.now()};state.messages.push(msg);if(state.messages.filter(x=>x.room===room.id).length>500){const idx=state.messages.findIndex(x=>x.room===room.id);state.messages.splice(idx,1);}save();emit('message',msg);return json(res,200,msg);}
      if(p==='/api/room'){if(u.role!=='admin')return json(res,403,{error:'Solo amministratori'});const name=String(b.name||'').trim();if(!/^[\p{L}\p{N}_ .-]{2,32}$/u.test(name)||!['text','voice'].includes(b.type)||state.rooms.length>=30)return json(res,400,{error:'Nome o tipo non valido, oppure limite canali raggiunto'});const room={id:id(),name,type:b.type};state.rooms.push(room);save();emit('rooms',state.rooms);return json(res,200,room);}
      if(p==='/api/voice/join'){const room=roomBy(b.room);if(!room||room.type!=='voice')return json(res,400,{error:'Sala non valida'});leaveVoice(u.id);if(roomVoices(room.id).length>=6)return json(res,409,{error:'Sala piena (massimo 6)'});voice.set(u.id,{room:room.id,name:u.name,muted:false,screen:false});const peers=roomVoices(room.id);emit('voice',{room:room.id,peers});return json(res,200,{peers});}
      if(p==='/api/voice/leave'){leaveVoice(u.id);return json(res,200,{ok:true});}
      if(p==='/api/voice/status'){const v=voice.get(u.id);if(!v)return json(res,400,{error:'Non sei in una sala'});v.muted=!!b.muted;v.screen=!!b.screen;emit('voice',{room:v.room,peers:roomVoices(v.room)});return json(res,200,{ok:true});}
      if(p==='/api/signal'){const from=voice.get(u.id),to=voice.get(b.to);if(!from||!to||from.room!==to.room||u.id===b.to||!b.signal||!['offer','answer','candidate'].includes(b.signal.type))return json(res,400,{error:'Segnale non valido'});emit('signal',{from:u.id,signal:b.signal},b.to);return json(res,200,{ok:true});}
    }
    return json(res,404,{error:'Non trovato'});
  }catch(e){if(!res.headersSent)json(res,400,{error:'Richiesta non valida'});else res.end();console.error(e.message);}
}
const server=tls?https.createServer({cert:fs.readFileSync(env.RELAY_CERT),key:fs.readFileSync(env.RELAY_KEY)},handle):http.createServer(handle);
server.requestTimeout=30000;server.headersTimeout=10000;server.listen(PORT,HOST,()=>{console.log('\n  RELAY  /  server privato\n');console.log(`  Apri ${tls?'https':'http'}://localhost:${PORT}`);console.log(`  Codice invito (condividi solo con amici): ${state.invite}`);if(HOST==='0.0.0.0'){for(const list of Object.values(os.networkInterfaces()))for(const n of list||[])if(n.family==='IPv4'&&!n.internal)console.log(`  Rete: ${tls?'https':'http'}://${n.address}:${PORT}`);if(!tls)console.log('  ATTENZIONE: LAN HTTP non cifrata. Non esporre la porta su Internet.');}console.log('  Ctrl+C per arrestare.\n');});
setInterval(()=>{const now=Date.now();for(const [k,v] of sessions)if(v.exp<now)sessions.delete(k);for(const [k,v]of attempts)if(v.reset<now)attempts.delete(k);},60000).unref();
