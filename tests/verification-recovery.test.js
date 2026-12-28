const { test }=require('node:test');
const assert=require('node:assert/strict');
const {applyOwnedRestriction,releaseOwnedRestriction,createSpeakerReconciler,repairIndividual,keyFor}=require('../src/modules/verification/recovery');
function fixture(options={}) {
  const effects=[]; const store=new Map();
  const cache={getCache:async k=>store.get(k)||null,setCache:async(k,v)=>store.set(k,v),clearCache:async k=>store.delete(k)};
  let current=options.moderated?{status:'restricted',is_member:true,until_date:123}: {status:'member'};
  let pending=options.pending?{welcome_msg_id:99,first_name:'Prueba'}:null;
  let externalLookups=0;
  const api={
    getChat:async id=>id===-11||id==='@fixture_chat'?{type:'channel',id:-11,title:'Canal de prueba',username:'fixture_chat'}:{id:-10,type:'supergroup',permissions:{can_send_messages:true}},
    getChatMember:async(chat,id)=>{
      if(id===9)return {status:'administrator',can_restrict_members:!options.noPermission};
      if(id===55)return {status:options.noAdmin?'member':'administrator'};
      if(chat===-10)return current;
      externalLookups++;
      if (options.pause) await options.pause;
      if(options.failure)throw Error('temporary error');
      return {status:options.missing?'left':'member'};
    },
    restrictChatMember:async(chat,user,perms,opts)=>{
      if(options.restrictFailure)throw Error('permission failed');
      effects.push(['restriction',chat,user,perms,opts]);
      current=opts.until_date?{status:'restricted',is_member:true,until_date:opts.until_date,...perms}:{status:'member'};
    },
    sendMessage:async(...args)=>{effects.push(['send',...args]);return {message_id:100};},
    deleteMessage:async(...args)=>effects.push(['delete',...args]),
  };
  const ctx={api,chat:{id:-10,type:'supergroup',title:'Grupo'},tenant:{id:'fixture'},me:{id:9},from:{id:7,first_name:'Prueba'},message:{text:'Mensaje de prueba'}};
  const deps={cache,isManagedGroup:async()=>!options.unmanaged,getChannels:async()=>['@fixture_chat'],getPending:async()=>pending,addPending:async(c,u,n,f,id)=>{pending={welcome_msg_id:id};effects.push(['pending',c,u,id]);},removePending:async(...args)=>{pending=null;effects.push(['remove',...args]);},persist:async(...args)=>effects.push(['persist',...args]),renderPrompt:()=>({text:'Ingreso',keyboard:{}}),renderWelcome:()=> 'Bienvenida'};
  return {ctx,api,deps,effects,store,cache,lookups:()=>externalLookups,setCurrent:value=>{current=value;},setPending:value=>{pending=value;}};
}
test('Current eligible speaker is not muted, deleted or sent any clutter',async()=>{
 const f=fixture(),check=createSpeakerReconciler(f.deps);await check(f.ctx);assert.equal(f.lookups(),1);assert.deepEqual(f.effects,[]);
});
test('Only current sender checked, missing speaker receives informational prompt without restriction',async()=>{
 const f=fixture({missing:true}),check=createSpeakerReconciler(f.deps);await check(f.ctx);assert.deepEqual(f.effects.map(x=>x[0]),['send','pending']);assert.equal(f.effects[1][2],7);
 await check(f.ctx);assert.equal(f.effects.length,2);assert.equal(f.lookups(),1);
});
test('Unmanaged group or API failure never creates new restriction',async()=>{
 for(const options of [{unmanaged:true},{failure:true}]){const f=fixture(options);await createSpeakerReconciler(f.deps)(f.ctx);assert.deepEqual(f.effects,[]);}
});
test('Concurrent duplicate speech checks coalesce',async()=>{
 let finish;const pause=new Promise(r=>{finish=r;});
 const f=fixture({pause,missing:true}),check=createSpeakerReconciler(f.deps);
 const first=check(f.ctx);await new Promise(r=>setImmediate(r));await check(f.ctx);finish();await first;
 assert.equal(f.lookups(),1);assert.equal(f.effects.filter(x=>x[0]==='send').length,1);
});
test('Moderation restrictions and unknown historic origin are never removed',async()=>{
 const f=fixture({moderated:true,pending:true});
 assert.equal(await applyOwnedRestriction(f.ctx,7,f.cache),false);
 assert.equal((await releaseOwnedRestriction(f.ctx,7,f.cache)).status,'manual_review');
 await createSpeakerReconciler(f.deps)(f.ctx);
 assert.deepEqual(f.effects,[]);
});
test('Recorded verification hold expires and can restore current group permissions only',async()=>{
 const f=fixture();
 assert.equal(await applyOwnedRestriction(f.ctx,7,f.cache),true);
 const entry=f.store.get(keyFor(f.ctx,7));
 assert.equal(entry.state,'applied');
 assert.ok(entry.untilDate>Math.floor(Date.now()/1000)+590);assert.ok(entry.untilDate<Math.floor(Date.now()/1000)+670);
 assert.equal((await releaseOwnedRestriction(f.ctx,7,f.cache)).status,'released');
 assert.deepEqual(f.effects[1][3],{can_send_messages:true});assert.equal(f.store.has(keyFor(f.ctx,7)),false);
});
test('Later different moderation sanctions do not match recorded fingerprint',async()=>{
 const f=fixture();assert.equal(await applyOwnedRestriction(f.ctx,7,f.cache),true);
 const initial=f.effects[0];
 f.setCurrent({status:'restricted',is_member:true,until_date:initial[4].until_date+3,...initial[3]});
 assert.equal((await releaseOwnedRestriction(f.ctx,7,f.cache)).status,'manual_review');
 assert.equal(f.effects.length,1);
});
test('Bot without restriction rights or API failure leaves permission state untouched',async()=>{
 for(const options of [{noPermission:true},{restrictFailure:true}]){
   const f=fixture(options);assert.equal(await applyOwnedRestriction(f.ctx,7,f.cache),false);
   assert.equal(f.effects.length,0);
 }
});
test('Authorized individual staff recovery checks actual membership and marker',async()=>{
 const f=fixture({pending:true});assert.equal(await applyOwnedRestriction(f.ctx,7,f.cache),true);
 const staff={...f.ctx,from:{id:55}};
 assert.equal(await repairIndividual(staff,7,f.deps),'released');
 assert.deepEqual(f.effects.map(x=>x[0]),['restriction','restriction','persist','remove','delete','send']);
 assert.deepEqual(f.effects[4].slice(1),[-10,99]);
});
test('Unauthorized repair or missing membership never lifts a hold',async()=>{
 for(const options of [{pending:true,noAdmin:true},{pending:true,missing:true}]){
  const f=fixture(options);assert.equal(await applyOwnedRestriction(f.ctx,7,f.cache),true);
  const outcome=await repairIndividual({...f.ctx,from:{id:55}},7,f.deps);
  assert.ok(['denied','missing'].includes(outcome));assert.equal(f.effects.filter(e=>e[0]==='restriction').length,1);
 }
});
