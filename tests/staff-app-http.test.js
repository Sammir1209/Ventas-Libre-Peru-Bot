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
 const changes=[],lookups=[];
 let role='ADMIN',canChange=true,botAdmin=true;
 const groups=[{chat_id:-11,title:'Autorizado',type:'supergroup',tenant_id:null},{chat_id:-12,title:'Otro tenant',type:'supergroup',tenant_id:'other'},{chat_id:-13,title:'Otro grupo',type:'group',tenant_id:null},{chat_id:-14,title:'Excluido',type:'group',tenant_id:null}];
 const db={getAllGroups:async()=>groups,getStaffMember:async id=>id===7?{user_id:7,role,tenant_id:null}:null,getSetting:async()=>null};
 const api={getChatMember:async(id,who)=>{lookups.push([id,who]);if(who===999)return{status:botAdmin?'administrator':'member'};return {status:id===-11&&who===7?'administrator':'member',can_change_info:canChange};}};
 const presentation={get:async()=>({...state}),update:async(ctx,id,patch)=>{changes.push({id,actor:ctx.from.id,tenant:ctx.tenant||null,patch});Object.assign(state,patch);}};
 const app=express();app.use('/api/staff-app',createStaffAppRouter({db,api,botToken:token,owners:[],origin,presentation,excludedGroupIds:[-14],assistantStatus:{geminiConfigured:true,groqConfigured:false},clock:()=>now}));
 mountStaffAppFrontend(app,'/nonexistent-fixture-staff-directory');
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 async function post(path,body={},overrides={}){
  const headers={Origin:origin,'Content-Type':'application/json',Authorization:signed(),...(overrides.headers||{})};
  const r=await fetch(base+'/api/staff-app/'+path,{method:'POST',headers,body:JSON.stringify(body)});
  return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};
 }
 return {db,api,post,state,changes,lookups,base,revokeRole:()=>{role='TRATO ADMIN';},revokeRight:()=>{canChange=false;},revokeBot:()=>{botAdmin=false;}};
}
test('Authenticated staff see only eligible, current authorized group; no raw user data',async t=>{
 const f=await fixture(t);const r=await f.post('groups');assert.equal(r.status,200);assert.deepEqual(r.body.groups,[{id:'-11',title:'Autorizado'}]);assert.match(r.cache,/no-store/);
 assert.equal('user' in r.body,false);assert.equal(f.lookups.some(([id])=>id===-12||id===-14),false);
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
test('Private /staffapp only renders HTTPS web_app for authorized staff',async()=>{
 const handlers={};register({command:(name,handler)=>handlers[name]=handler},{db:{getStaffMember:async()=>null},owners:[7],location:{url:origin+'/staff-app/'}});
 const effects=[];const ctx={chat:{type:'private'},from:{id:7},reply:async(...args)=>effects.push(args)};
 await handlers.staffapp(ctx);assert.equal(effects[0][1].reply_markup.inline_keyboard[0][0].web_app.url,origin+'/staff-app/');
 await handlers.staffapp({...ctx,from:{id:8}});assert.equal(effects[1].length,1);
 await handlers.staffapp({...ctx,chat:{type:'group'}});assert.equal(effects.length,2);
});
