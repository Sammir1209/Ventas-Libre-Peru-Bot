const {test}=require('node:test');const assert=require('node:assert/strict');
const {register}=require('../src/modules/staffApp/command');
const {resolvePrimaryGroup}=require('../src/modules/staffApp/primaryGroup');
const express=require('express');
const {createHmac}=require('node:crypto');
const {createStaffAppRouter}=require('../src/web/staffApp/router');
function fixture(options={}){
 const commands={},callbacks=[],effects=[],inserts=[],binds=[];let status=options.status||'absent',bound=options.primary??null,clock=1000;
 const owners=options.staffOnly?[]:[7];
 const db={
   getStaffAppAuthority:async id=>id===7?{user_id:7,role:'ADMIN',tenant_id:null}:null,
   getStaffAppGroupRegistrationStatus:async()=>status,
   getStaffAppPrimaryGroupId:async()=>options.dbUnavailable?{status:'unavailable'}:bound===null?{status:'unset'}:{status:'set',id:bound},
   bindStaffAppPrimaryGroupIfUnset:async id=>{binds.push(id);if(bound!==null)return 'conflict';bound=id;return 'bound';},
   insertStaffAppGroupIfAbsent:async(...args)=>{inserts.push(args);if(status!=='absent')return 'conflict';status='main';return 'registered';},
 };
 register({command:(name,fn)=>commands[name]=fn,callbackQuery:(re,fn)=>callbacks.push([re,fn])},{db,owners,location:{url:'https://fixture.example/staff-app/'},primaryGroupId:options.env||'',clock:()=>clock,excludedGroupIds:options.excluded?[-11]:[]});
 const ctx={chat:{id:-11,type:'supergroup',title:'Grupo de prueba'},from:{id:7},me:{id:99,username:'fixtureStaffBot'},
  api:{getChatMember:async(_chat,id)=>id===99?{status:options.botDenied?'member':'administrator'}:{status:'administrator',can_change_info:!options.userDenied}},
  reply:async(...args)=>{effects.push(['reply',...args]);return {message_id:77};},
  answerCallbackQuery:async opts=>effects.push(['answer',opts.text]),
 };
 function registerButton(){return effects.findLast(e=>e[0]==='reply')?.[2]?.reply_markup.inline_keyboard.flat().find(b=>b.callback_data?.startsWith('staffapp_register:'));}
 async function confirm(overrides={}){
   const button=registerButton(),[re,fn]=callbacks[0];const match=button.callback_data.match(re);
   return fn({...ctx,match,callbackQuery:{message:{chat:ctx.chat,message_id:77}},...overrides});
 }
 return {commands,ctx,effects,inserts,binds,registerButton,confirm,advance:ms=>{clock+=ms;},setStatus:n=>{status=n;},setPrimary:n=>{bound=n;}};
}
test('/panelapp never registers arbitrary group and guides owner to explicit /registrargrupo',async()=>{
 const f=fixture();await f.commands.panelapp(f.ctx);
 assert.match(f.effects[0][1],/registrargrupo/);assert.equal(f.registerButton(),undefined);assert.deepEqual(f.inserts,[]);assert.deepEqual(f.binds,[]);
});
test('New primary binds once only after owner confirmation exact prompt and registry insertion',async()=>{
 const f=fixture();await f.commands.registrargrupo(f.ctx);assert.ok(f.registerButton());assert.equal(f.registerButton().text,'𝗩𝗜𝗡𝗖𝗨𝗟𝗔𝗥 𝗚𝗥𝗨𝗣𝗢');assert.equal(f.inserts.length,0);assert.equal(f.binds.length,0);
 await f.confirm({from:{id:8}});await f.confirm({callbackQuery:{message:{chat:f.ctx.chat,message_id:78}}});assert.equal(f.inserts.length,0);
 await f.confirm();await f.confirm();assert.deepEqual(f.binds,[-11]);assert.deepEqual(f.inserts,[[-11,'Grupo de prueba','supergroup']]);
});
test('Foreign/legacy/excluded group, existing different primary and staff without owner never register',async()=>{
 for(const options of [{status:'foreign'},{status:'legacy'},{excluded:true},{staffOnly:true},{userDenied:true},{botDenied:true},{primary:-12},{env:'-12'}]){
  const f=fixture(options);await f.commands.registrargrupo(f.ctx);assert.equal(f.registerButton(),undefined);assert.equal(f.inserts.length,0);assert.equal(f.binds.length,0);
 }
});
test('Conflicting primary created while owner deliberates, expiry and revoked permissions prevent changes',async()=>{
 const f=fixture();await f.commands.registrargrupo(f.ctx);f.setPrimary(-12);await f.confirm();assert.equal(f.inserts.length,0);assert.equal(f.binds.length,0);
 const expired=fixture();await expired.commands.registrargrupo(expired.ctx);expired.advance(121000);await expired.confirm();assert.equal(expired.inserts.length,0);
 const revoked=fixture();await revoked.commands.registrargrupo(revoked.ctx);await revoked.confirm({api:{getChatMember:async()=>({status:'member'})}});assert.equal(revoked.inserts.length,0);
});
test('Unavailable durable binding only returns exact group ID privately to confirmed owner, no insert',async()=>{
 const f=fixture({dbUnavailable:true,status:'unavailable'});await f.commands.registrargrupo(f.ctx);await f.confirm();
 assert.equal(f.binds.length,0);assert.equal(f.inserts.length,0);
 assert.doesNotMatch(f.effects.map(x=>x[1]||'').join('|'),/STAFF_APP_PRIMARY_GROUP_ID=-11/);
 await f.commands.panelapp({...f.ctx,chat:{id:7,type:'private'}});
 assert.match(f.effects.at(-1)[1],/STAFF_APP_PRIMARY_GROUP_ID=-11/);
});
test('Primary resolution handles explicit env fallback and conflicts without overwrite',async()=>{
 assert.deepEqual(await resolvePrimaryGroup({getStaffAppPrimaryGroupId:async()=>({status:'unavailable'})},'-11'),{status:'set',id:-11,source:'env'});
 assert.deepEqual(await resolvePrimaryGroup({getStaffAppPrimaryGroupId:async()=>({status:'set',id:-12})},'-11'),{status:'conflict'});
 assert.deepEqual(await resolvePrimaryGroup({},''),{status:'unset'});
});
test('API exposes ONLY exact primary group; other registered-admin groups never looked up or authorized',async t=>{
 const now=1_700_000_000_000,token='999:synthetic-test-token',origin='https://fixture.example';
 const groups=[{chat_id:-11,title:'Principal',type:'supergroup',tenant_id:null},{chat_id:-12,title:'Otra',type:'group',tenant_id:null}];
 let bound=-11,allowed=true;const queries=[],lookups=[];
 const db={getStaffAppAuthority:async()=>({user_id:7,role:'ADMIN',tenant_id:null}),getStaffAppPrimaryGroupId:async()=>bound==null?{status:'unset'}:{status:'set',id:bound},
  getStaffAppGroups:async id=>{queries.push(id);return groups.filter(g=>g.chat_id===id);},getSetting:async()=>null};
 const api={getChatMember:async(chatId,id)=>{lookups.push(chatId);return {status:id===999||allowed?'administrator':'member',can_change_info:allowed};}};
 const app=express();app.use('/api/staff-app',createStaffAppRouter({db,api,botToken:token,owners:[],origin,presentation:{get:async()=>({})},clock:()=>now,primaryGroupId:''}));
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(r=>server.close(r)));
 const fields={auth_date:String(Math.floor(now/1000)),user:JSON.stringify({id:7,first_name:'Synthetic'})};
 const secret=createHmac('sha256','WebAppData').update(token).digest();
 const hash=createHmac('sha256',secret).update(Object.keys(fields).sort().map(k=>k+'='+fields[k]).join('\n')).digest('hex');
 async function request(path,body={}){
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/staff-app/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'tma '+new URLSearchParams({...fields,hash})},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};
 }
 assert.deepEqual((await request('groups')).body.groups,[{id:'-11',title:'Principal'}]);
 assert.equal((await request('group',{groupId:'-12'})).status,403);assert.deepEqual(queries,[-11]);assert.equal(lookups.some(id=>id===-12),false);
 allowed=false;const denied=await request('groups');assert.equal(denied.body.reason,'PRIMARY_FORBIDDEN');assert.deepEqual(denied.body.groups,[]);
 bound=null;const empty=await request('groups');assert.equal(empty.body.reason,'PRIMARY_UNCONFIGURED');assert.match(empty.body.guidance,/registrargrupo/);
});

test('Owner registration diagnosis checks bot first and displays only coarse caller status and permission',async()=>{
 for(const [user,expectedStatus,expectedPermission] of [
  [{status:'administrator',can_change_info:false,user:{id:999123,first_name:'Private fixture'}},'administrador','no'],
  [{status:'administrator',can_change_info:'true'},'administrador','no informado'],
  [{status:'member'},'miembro','no informado'],
  [{status:'restricted',can_change_info:false},'restringido','no'],
  [{status:'unknown-field'},'desconocido','no informado'],
 ]){
  const f=fixture(),calls=[];
  await f.commands.registrargrupo({...f.ctx,api:{getChatMember:async(_chat,id)=>{calls.push(id);return id===99?{status:'administrator'}:user;}}});
  assert.deepEqual(calls,[99,7]);
  const text=f.effects.at(-1)[1];
  assert.match(text,new RegExp('Tu estado: '+expectedStatus));
  assert.match(text,new RegExp('Cambiar información: '+expectedPermission));
  assert.doesNotMatch(text,/999123|Private fixture|unknown-field/);
  assert.deepEqual(f.inserts,[]);assert.deepEqual(f.binds,[]);
 }
});
test('Bot without admin rights short-circuits caller lookup; creator/admin permission still accepted',async()=>{
 const f=fixture(),calls=[];
 await f.commands.registrargrupo({...f.ctx,api:{getChatMember:async(_chat,id)=>{calls.push(id);return {status:'member'};}}});
 assert.deepEqual(calls,[99]);assert.match(f.effects.at(-1)[1],/El bot debe ser administrador/);
 for(const user of [{status:'creator'},{status:'administrator',can_change_info:true}]){
  const ok=fixture();await ok.commands.registrargrupo({...ok.ctx,api:{getChatMember:async(_chat,id)=>id===99?{status:'administrator'}:user}});
  assert.ok(ok.registerButton());assert.equal(ok.inserts.length,0);
 }
});
test('Generic staff /panelapp refusal and nonowner /registrargrupo do not reveal detailed status',async()=>{
 const f=fixture({staffOnly:true});
 const ctx={...f.ctx,api:{getChatMember:async(_chat,id)=>id===99?{status:'administrator'}:{status:'restricted',can_change_info:false}}};
 await f.commands.panelapp(ctx);
 assert.doesNotMatch(f.effects.at(-1)[1],/Tu estado:/);
 await f.commands.registrargrupo(ctx);
 assert.match(f.effects.at(-1)[1],/Solo un propietario/);
 assert.doesNotMatch(f.effects.at(-1)[1],/Tu estado:/);
});
