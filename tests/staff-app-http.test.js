const {test}=require('node:test');const assert=require('node:assert/strict');
const {createHmac}=require('node:crypto');const express=require('express');
const {createStaffAppRouter}=require('../src/web/staffApp/router');
const {register}=require('../src/modules/staffApp/command');
const {mountStaffAppFrontend}=require('../src/web/staffApp/frontend');
const origin='https://fixture.example',token='999:synthetic-fixture-token';const now=1_700_000_000_000;
function signed(userId=7,date=now,key=token){
 const fields={auth_date:String(Math.floor(date/1000)),user:JSON.stringify({id:userId,first_name:'Synthetic'})};
 const secret=createHmac('sha256','WebAppData').update(key).digest();
 const hash=createHmac('sha256',secret).update(Object.keys(fields).sort().map(k=>k+'='+fields[k]).join('\n')).digest('hex');
 return 'tma '+new URLSearchParams({...fields,hash}).toString();
}
async function fixture(t,options={}){
 const state={welcomeMode:'verified',farewell:false,challenge:false,autoDelete:0,rulesText:null,welcomeText:'',farewellText:''};
 const changes=[],lookups=[],sends=[];let currentTime=now;
 let role='ADMIN',canChange=true,botAdmin=true;
 const groups=[{chat_id:-11,title:'Autorizado',type:'supergroup',tenant_id:null},{chat_id:-12,title:'Otro tenant',type:'supergroup',tenant_id:'other'},{chat_id:-13,title:'Otro grupo',type:'group',tenant_id:null},{chat_id:-14,title:'Excluido',type:'group',tenant_id:null}];
 const db={getAllGroups:async()=>groups,getStaffAppGroups:async id=>groups.filter(g=>Number(g.chat_id)===id),getStaffMember:async id=>id===7?{user_id:7,role,tenant_id:null}:null,getSetting:async()=>null};
 const api={getChatMember:async(id,who)=>{lookups.push([id,who]);if(who===999)return{status:botAdmin?'administrator':'member'};return {status:(id===-11||(options.secondAuthorized&&id===-13))&&who===7?'administrator':'member',can_change_info:canChange};},sendMessage:async(chatId,text,opts)=>{sends.push({chatId,text,opts});if(options.sendFailure)throw Error('synthetic uncertain');return {message_id:100+sends.length};}};
 const presentation={get:async()=>({...state}),update:async(ctx,id,patch)=>{changes.push({id,actor:ctx.from.id,tenant:ctx.tenant||null,patch});Object.assign(state,patch);}};
 const app=express();app.use('/api/staff-app',createStaffAppRouter({db,api,botToken:token,owners:[],origin,presentation,excludedGroupIds:[-14],assistantStatus:{geminiConfigured:true,groqConfigured:false},clock:()=>currentTime,announcementGate:options.gate,primaryGroupId:'-11'}));
 mountStaffAppFrontend(app,'/nonexistent-fixture-staff-directory');
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 async function post(path,body={},overrides={}){
  const headers={Origin:origin,'Content-Type':'application/json',Authorization:signed(),...(overrides.headers||{})};
  const r=await fetch(base+'/api/staff-app/'+path,{method:'POST',headers,body:JSON.stringify(body)});
  return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};
 }
 return {db,api,post,state,changes,lookups,sends,base,advance:ms=>{currentTime+=ms;},revokeRole:()=>{role='TRATO ADMIN';},revokeRight:()=>{canChange=false;},revokeBot:()=>{botAdmin=false;}};
}
test('Authenticated staff see only eligible, current authorized group; no raw user data',async t=>{
 const f=await fixture(t);const r=await f.post('groups');assert.equal(r.status,200);assert.deepEqual(r.body.groups,[{id:'-11',title:'Autorizado'}]);assert.match(r.cache,/no-store/);
 assert.equal('user' in r.body,false);assert.equal(r.body.displayName,'Synthetic');assert.equal(f.lookups.some(([id])=>id===-12||id===-14),false);
});
test('Unauthorized, wrong origin, invalid signature and expired data denied before Telegram lookups',async t=>{
 const f=await fixture(t);
 for(const [headers,expected] of [[{Authorization:signed(8)},403],[{Origin:'https://other.example'},403],[{Authorization:signed(7,now,'111:wrong')},401],[{Authorization:signed(7,now-301000)},401],[{Authorization:''},401],[{'Content-Type':'text/plain'},415]])assert.equal((await f.post('groups',{}, {headers})).status,expected);
 assert.equal(f.lookups.length,0);
});
test('Other tenant/direct unknown group and insufficient rights fail without settings read/write',async t=>{
 const f=await fixture(t);for(const id of ['-12','-13','-14','-99'])assert.equal((await f.post('group',{groupId:id})).status,403);
 f.revokeRight();assert.equal((await f.post('group',{groupId:'-11'})).status,403);assert.equal(f.changes.length,0);
});
test('Validated scoped save returns fresh nonce; same nonce replay and foreign group denied',async t=>{
 const f=await fixture(t);const read=await f.post('group',{groupId:'-11'});assert.equal(read.status,200);assert.deepEqual(read.body.assistant,{geminiConfigured:true,groqConfigured:false,available:false});
 const body={groupId:'-11',writeNonce:read.body.writeNonce,settings:{welcomeMode:'all',farewell:true,rulesText:'Reglas sintéticas'}};
 const result=await f.post('settings',body);assert.equal(result.status,200);assert.equal(result.body.settings.welcomeMode,'all');assert.notEqual(result.body.writeNonce,read.body.writeNonce);
 assert.deepEqual(f.changes,[{id:-11,actor:7,tenant:null,patch:body.settings}]);assert.equal((await f.post('settings',body)).status,409);
 assert.equal((await f.post('settings',{...body,groupId:'-12',writeNonce:result.body.writeNonce})).status,403);
});
test('Changed settings snapshot and lost group permissions reject mutation',async t=>{
 const f=await fixture(t);const read=await f.post('group',{groupId:'-11'});f.state.welcomeMode='off';
 const body={groupId:'-11',writeNonce:read.body.writeNonce,settings:{welcomeMode:'all'}};
 assert.equal((await f.post('settings',body)).status,409);
 const second=await f.post('group',{groupId:'-11'});f.revokeBot();assert.equal((await f.post('settings',{...body,writeNonce:second.body.writeNonce})).status,403);assert.deepEqual(f.changes,[]);
});
test('Staff role revoked since read is checked on save; invalid settings reject early',async t=>{
 const f=await fixture(t);const read=await f.post('group',{groupId:'-11'});const body={groupId:'-11',writeNonce:read.body.writeNonce,settings:{quietHours:true}};
 assert.equal((await f.post('settings',body)).status,400);f.revokeRole();assert.equal((await f.post('settings',{...body,settings:{farewell:true}})).status,403);assert.deepEqual(f.changes,[]);
});
test('Frontend route redirects safely and limits unavailable assets; no old auth fallback',async t=>{
 const f=await fixture(t);const redirect=await fetch(f.base+'/staff-app',{redirect:'manual'});assert.equal(redirect.status,302);assert.equal(redirect.headers.get('location'),'/staff-app/');
 const missing=await fetch(f.base+'/staff-app/');assert.equal(missing.status,404);assert.match(missing.headers.get('content-security-policy'),/https:\/\/telegram\.org/);
 const invalid=await f.post('groups',{}, {headers:{Authorization:'', 'x-admin-key':'fixture-admin'}});assert.equal(invalid.status,401);
});
test('Private aliases render HTTPS WebApp only for authorized staff; group uses private deep link',async()=>{
 const handlers={};register({command:(name,handler)=>handlers[name]=handler,callbackQuery:()=>{}},{db:{getStaffMember:async()=>null},owners:[7],location:{url:origin+'/staff-app/'}});
 const effects=[];const ctx={chat:{type:'private'},from:{id:7},me:{username:'fixtureStaffBot'},reply:async(...args)=>effects.push(args)};
 await handlers.staffapp(ctx);await handlers.panelapp(ctx);
 for(const reply of effects){const button=reply[1].reply_markup.inline_keyboard[0][0];assert.equal(button.text,'𝗔𝗕𝗥𝗜𝗥 𝗣𝗔𝗡𝗘𝗟');assert.equal(button.web_app.url,origin+'/staff-app/');}
 await handlers.staffapp({...ctx,from:{id:8}});assert.equal(effects[2].length,1);
 await handlers.panelapp({...ctx,chat:{type:'supergroup'}});
 assert.equal(effects[3][1].reply_markup.inline_keyboard[0][0].text,'𝗣𝗔𝗡𝗘𝗟 𝗘𝗡 𝗣𝗥𝗜𝗩𝗔𝗗𝗢');
 assert.equal(effects[3][1].reply_markup.inline_keyboard[0][0].url,'https://t.me/fixtureStaffBot?start=panelapp');
 assert.equal(effects[3][1].reply_markup.inline_keyboard[0][0].web_app,undefined);
 await handlers.panelapp({...ctx,chat:{type:'group'},from:{id:8}});assert.equal(effects[4].length,1);
});
test('Narrow /start panelapp deep link launches only the private app and delegates unrelated start',async()=>{
 const handlers={};register({command:(name,handler)=>handlers[name]=handler,callbackQuery:()=>{}},{db:{getStaffMember:async()=>null},owners:[7],location:{url:origin+'/staff-app/'}});
 const effects=[];const ctx={chat:{type:'private'},from:{id:7},reply:async(...args)=>effects.push(args)};
 let delegated=0;
 await handlers.start({...ctx,match:'panelapp'},async()=>delegated++);
 assert.equal(effects[0][1].reply_markup.inline_keyboard[0][0].web_app.url,origin+'/staff-app/');
 await handlers.start({...ctx,match:'otra-ruta'},async()=>delegated++);
 await handlers.start({...ctx,match:''},async()=>delegated++);
 assert.equal(delegated,2);assert.equal(effects.length,1);
 await handlers.start({...ctx,match:'panelapp',from:{id:8}},async()=>delegated++);
 assert.equal(effects.length,2);assert.equal(effects[1].length,1);assert.equal(delegated,2);
});
test('Invalid Telegram username fallback cannot construct an external group button',async()=>{
 const handlers={};register({command:(name,handler)=>handlers[name]=handler,callbackQuery:()=>{},api:{getMe:async()=>({username:'bad/https://outside.example'})}},{db:{},owners:[7],location:{url:origin+'/staff-app/'}});
 const effects=[];const ctx={chat:{type:'supergroup'},from:{id:7},me:{username:'bad?x'},reply:async(...args)=>effects.push(args)};
 await handlers.panelapp(ctx);assert.equal(effects[0].length,1);assert.match(effects[0][0],/privado/);
});
const {createPublicationGate}=require('../src/modules/announcements/publicationGate');
async function preview(f,body={groupId:'-11',title:'Aviso de prueba',body:'Contenido sintético de la comunidad.'},overrides={}){
  return f.post('announcement/preview',body,overrides);
}
test('Web announcement preview returns exact plain draft and sends nothing until confirm',async t=>{
 const f=await fixture(t);const p=await preview(f,{groupId:'-11',title:'  Título | jornada  ',body:' Líneas de convivencia.\nSegunda línea. '});
 assert.equal(p.status,200);assert.deepEqual(p.body.preview,{title:'Título | jornada',body:'Líneas de convivencia.\nSegunda línea.'});assert.equal(f.sends.length,0);
 const r=await f.post('announcement/confirm',{groupId:'-11',confirmNonce:p.body.confirmNonce});
 assert.equal(r.status,200);assert.deepEqual(r.body,{ok:true,state:'published'});assert.equal(f.sends.length,1);
 assert.equal(f.sends[0].chatId,-11);assert.match(f.sends[0].text,/Título \| jornada/);assert.match(f.sends[0].text,/Segunda línea/);
});
test('Web announcements reject invalid signed auth, nonstaff, other tenant and wrong origin',async t=>{
 const f=await fixture(t);for(const [body,headers,status] of [
  [{groupId:'-11',title:'Prueba',body:'Texto'}, {Authorization:signed(7,now,'111:wrong')},401],
  [{groupId:'-11',title:'Prueba',body:'Texto'}, {Authorization:signed(8)},403],
  [{groupId:'-12',title:'Prueba',body:'Texto'}, {},403],
  [{groupId:'-11',title:'Prueba',body:'Texto'}, {Origin:'https://other.example'},403],
 ])assert.equal((await preview(f,body,{headers})).status,status);
 assert.equal(f.sends.length,0);
});
test('Web text-only announcement input rejects external links, credentials, tags, markup and unknown media fields',async t=>{
 const invalid=[
  {body:'Visita https://example.invalid'}, {body:'Escribe a @otraPersona'}, {body:'API_KEY: fixture'}, {body:'#etiqueta'},
  {body:'<b>texto</b>'},{body:'Cookies de sesión'},{body:'a'.repeat(1801)},{title:'a'.repeat(71)},{photo:'FAKE_FILE'},{targets:['-11','-13']},
 ];
 for(const patch of invalid){
  const f=await fixture(t);
  const result=await preview(f,{groupId:'-11',title:'Aviso',body:'Texto',...patch});
  assert.equal(result.status,400,JSON.stringify(patch).slice(0,80));assert.equal(f.sends.length,0);
 }
});
test('Cancel and duplicate confirmations cannot publish after nonce is consumed',async t=>{
 const f=await fixture(t);const a=await preview(f);const body={groupId:'-11',confirmNonce:a.body.confirmNonce};
 assert.deepEqual((await f.post('announcement/cancel',body)).body,{ok:true,state:'cancelled'});
 assert.equal((await f.post('announcement/confirm',body)).status,409);assert.equal(f.sends.length,0);
 const b=await preview(f);const next={groupId:'-11',confirmNonce:b.body.confirmNonce};
 const results=await Promise.all([f.post('announcement/confirm',next),f.post('announcement/confirm',next)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(f.sends.length,1);
});
test('Nonce cannot be moved to another authorized group or another signed session',async t=>{
 const f=await fixture(t,{secondAuthorized:true});const p=await preview(f);
 const wrong=await f.post('announcement/confirm',{groupId:'-13',confirmNonce:p.body.confirmNonce});assert.equal(wrong.status,403);
 const differentProof=await f.post('announcement/confirm',{groupId:'-11',confirmNonce:p.body.confirmNonce},{headers:{Authorization:signed(7,now-1000)}});
 assert.equal(differentProof.status,409);assert.equal(f.sends.length,0);
 assert.equal((await f.post('announcement/confirm',{groupId:'-11',confirmNonce:p.body.confirmNonce})).status,200);
 assert.equal(f.sends[0].chatId,-11);
});
test('Replacement previews, expired nonce and revoked roles/permissions all fail closed',async t=>{
 const f=await fixture(t);
 const first=await preview(f),second=await preview(f);
 assert.equal((await f.post('announcement/confirm',{groupId:'-11',confirmNonce:first.body.confirmNonce})).status,409);
 f.advance(121000);
 assert.equal((await f.post('announcement/confirm',{groupId:'-11',confirmNonce:second.body.confirmNonce})).status,409);
 const third=await preview(f);f.revokeRight();
 assert.equal((await f.post('announcement/confirm',{groupId:'-11',confirmNonce:third.body.confirmNonce})).status,403);assert.equal(f.sends.length,0);
 const roleFixture=await fixture(t);const p=await preview(roleFixture);roleFixture.revokeRole();
 assert.equal((await roleFixture.post('announcement/confirm',{groupId:'-11',confirmNonce:p.body.confirmNonce})).status,403);
 assert.equal(roleFixture.sends.length,0);
});
test('Shared group/author publication cooldown is enforced and allows later confirmation',async t=>{
 const gate=createPublicationGate();const f=await fixture(t,{gate});
 // Represents an already confirmed command-path publication in this same process.
 assert.equal(gate.reserve({chatId:-11,userId:7,now}),true);
 const p=await preview(f);const body={groupId:'-11',confirmNonce:p.body.confirmNonce};
 assert.equal((await f.post('announcement/confirm',body)).status,429);assert.equal(f.sends.length,0);
 f.advance(61000);assert.equal((await f.post('announcement/confirm',body)).status,200);assert.equal(f.sends.length,1);
});
test('Ambiguous Telegram send consumes nonce and never automatically retries',async t=>{
 const f=await fixture(t,{sendFailure:true});const p=await preview(f);
 const body={groupId:'-11',confirmNonce:p.body.confirmNonce};const result=await f.post('announcement/confirm',body);
 assert.equal(result.status,503);assert.equal(result.body.code,'UNCERTAIN');assert.equal(f.sends.length,1);
 assert.equal((await f.post('announcement/confirm',body)).status,409);assert.equal(f.sends.length,1);
});
