const {test}=require('node:test');const assert=require('node:assert/strict');
const {createCommunityPresentation,scope}=require('../src/modules/community/presentation');
function fixture(options={}){
 const store=new Map(),effects=[],timers=[];
 let clock=1000;
 const db={
  getSetting:async(k,t)=>store.get(String(t)+':'+k)??null,
  setSetting:async(k,v,t)=>{store.set(String(t)+':'+k,v);effects.push(['store',k,t]);},
  getAllGroups:async(t)=>[{chat_id:-11,type:'supergroup',tenant_id:t},{chat_id:-12,type:'supergroup',tenant_id:'other'}],
  getSubBotById:async id=>id?{id}:null,
 };
 const api={
  getChatMember:async(c,u)=>({status:u===99?(options.botDenied?'member':'administrator'):u===5?(options.denied?'member':'administrator'):'member'}),
  sendMessage:async(c,text,opts)=>{effects.push(['send',c,text,opts]);return {message_id:77};},
  deleteMessage:async(c,m)=>effects.push(['delete',c,m]),
  editMessageReplyMarkup:async(c,m,opts)=>effects.push(['edit',c,m,opts]),
 };
 const ctx={api,chat:{id:-11,type:'supergroup',title:'Grupo <prueba>'},tenant:{id:'tenantA'},me:{id:99},from:{id:5,first_name:'Admin'},answerCallbackQuery:async opts=>effects.push(['answer',opts.text])};
 const user={id:7,first_name:'A <b>',is_bot:false};
 const svc=createCommunityPresentation({db,now:()=>clock,setTimer:(fn,ms)=>{timers.push({fn,ms});return {unref(){}};}});
 return {db,ctx,user,svc,store,effects,timers,advance:ms=>{clock+=ms;}};
}
test('Unconfigured group preserves verified-only welcome; no ordinary or farewell clutter',async()=>{
 const f=fixture();assert.equal(await f.svc.send(f.ctx,f.user,'join'),false);assert.equal(await f.svc.send(f.ctx,f.user,'farewell'),false);
 assert.equal(await f.svc.send(f.ctx,f.user,'verified'),true);
 assert.equal(f.effects.filter(x=>x[0]==='send').length,1);
 assert.match(f.effects[0][2],/A &lt;b&gt;/);
});
test('Explicit welcome configuration, safe placeholders and duplicate events',async()=>{
 const f=fixture();await f.svc.update(f.ctx,-11,{welcomeMode:'all',welcomeText:'Hola {name} en {group} <b>literal</b>'});
 await Promise.all([f.svc.send(f.ctx,f.user,'join'),f.svc.send(f.ctx,f.user,'join')]);
 const sent=f.effects.filter(x=>x[0]==='send');assert.equal(sent.length,1);assert.match(sent[0][2],/A &lt;b&gt; en Grupo &lt;prueba&gt; &lt;b&gt;literal&lt;\/b&gt;/);
});
test('No farewell unless opted in; explicit farewell sends once and no restrictions',async()=>{
 const f=fixture();assert.equal(await f.svc.send(f.ctx,f.user,'farewell'),false);f.advance(31000);
 await f.svc.update(f.ctx,-11,{farewell:true});
 await Promise.all([f.svc.send(f.ctx,f.user,'farewell'),f.svc.send(f.ctx,f.user,'farewell')]);
 assert.equal(f.effects.filter(x=>x[0]==='send').length,1);
});
test('Disabled welcome has no output even for verified user',async()=>{
 const f=fixture();await f.svc.update(f.ctx,-11,{welcomeMode:'off'});
 assert.equal(await f.svc.send(f.ctx,f.user,'verified'),false);assert.equal(f.effects.filter(x=>x[0]==='send').length,0);
});
test('Settings and rules are explicitly isolated by tenant and group',async()=>{
 const f=fixture();await f.svc.update(f.ctx,-11,{rulesText:'A',welcomeMode:'all'});
 assert.equal((await f.svc.get(-11,'tenantA')).rulesText,'A');
 assert.equal((await f.svc.get(-11,'tenantB')).rulesText,null);
 assert.equal((await f.svc.get(-12,'tenantA')).rulesText,null);
 assert.match(Array.from(f.store.keys())[0],/tenantA:-11$/);assert.equal(scope('tenantA',-11),'community_presentation_v1:tenantA:-11');
});
test('Reject non-admin, unregistered and bot permissions missing without write',async()=>{
 for(const options of [{denied:true},{botDenied:true}]){
  const f=fixture(options);await assert.rejects(f.svc.update(f.ctx,-11,{welcomeMode:'all'}));assert.deepEqual(f.effects,[]);
 }
 const f=fixture();await assert.rejects(f.svc.update(f.ctx,-12,{welcomeMode:'all'}));assert.deepEqual(f.effects,[]);
});
test('Auto-delete schedules only own greeting message and never other messages',async()=>{
 const f=fixture();await f.svc.update(f.ctx,-11,{welcomeMode:'all',autoDelete:30});await f.svc.send(f.ctx,f.user,'join');
 assert.equal(f.timers.length,1);assert.equal(f.timers[0].ms,30000);await f.timers[0].fn();assert.deepEqual(f.effects.at(-1),['delete',-11,77]);
});
test('Optional challenge is accessible, restricted to prompt owner, and does not change permissions',async()=>{
 const f=fixture();await f.svc.update(f.ctx,-11,{welcomeMode:'all',challenge:true});await f.svc.send(f.ctx,f.user,'join');
 const sent=f.effects.find(x=>x[0]==='send');const answer=Number(sent[2].match(/Pulsa el número (\d)/)[1]);
 const buttons=sent[3].reply_markup.inline_keyboard.flat();assert.equal(buttons.length,3);
 const callback=buttons.find(b=>b.text===String(answer)).callback_data;
 const match=callback.match(/^cp_ack:([\w-]{12}):([123])$/);
 const clicked={...f.ctx,from:f.user,match,callbackQuery:{message:{chat:f.ctx.chat,message_id:77}}};
 await f.svc.acknowledge({...clicked,from:{id:111}});assert.equal(f.effects.filter(x=>x[0]==='edit').length,0);
 const wrong=buttons.find(b=>b.text!==String(answer)).callback_data.match(/^cp_ack:([\w-]{12}):([123])$/);
 await f.svc.acknowledge({...clicked,match:wrong});assert.equal(f.effects.filter(x=>x[0]==='edit').length,0);
 await f.svc.acknowledge(clicked);await f.svc.acknowledge(clicked);assert.equal(f.effects.filter(x=>x[0]==='edit').length,1);
});
test('Expired optional challenge has no effect',async()=>{
 const f=fixture();await f.svc.update(f.ctx,-11,{welcomeMode:'all',challenge:true});await f.svc.send(f.ctx,f.user,'join');const sent=f.effects.find(x=>x[0]==='send');
 const match=sent[3].reply_markup.inline_keyboard.flat()[0].callback_data.match(/^cp_ack:([\w-]{12}):([123])$/);f.advance(130000);
 await f.svc.acknowledge({...f.ctx,from:f.user,match,callbackQuery:{message:{chat:f.ctx.chat,message_id:77}}});
 assert.equal(f.effects.filter(x=>x[0]==='edit').length,0);
});
test('Command registration changes only the selected community and replies with current state',async()=>{
 const f=fixture(),commands=new Map();
 f.svc.register({command:(names,fn)=>[].concat(names).forEach(n=>commands.set(n,fn)),callbackQuery:()=>{}});
 const ctx={...f.ctx,match:'texto Saludos {name}',reply:async(...args)=>f.effects.push(['reply',...args])};
 await commands.get('bienvenida')(ctx);
 assert.equal((await f.svc.get(-11,'tenantA')).welcomeText,'Saludos {name}');
 assert.match(f.effects.at(-1)[1],/Bienvenida y despedida/);
 assert.equal((await f.svc.get(-11,'tenantB')).welcomeText,'');
});
