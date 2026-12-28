const { test } = require('node:test');
const assert = require('node:assert/strict');
const { completeOnboarding, resolveRequiredChats } = require('../src/modules/verification/onboarding');
function fixture(options = {}) {
  const effects = [];
  const pending = { welcome_msg_id: options.stale ? 88 : 90 };
  const api = {
    getChat: async id => ({id: -11, type:'channel', title:'Canal de prueba', username:'canal_prueba'}),
    getChatMember: async (chat, user) => {
      if (user === 999) return {status:'administrator'};
      if (options.error) throw new Error('Temporary API error');
      if (options.pause) await options.pause;
      return {status: options.missing ? 'left' : 'member'};
    },
    deleteMessage: async (chat,id) => effects.push(['delete',chat,id]),
    sendMessage: async (chat,text) => effects.push(['welcome',chat,text]),
  };
  const ctx = {from:{id:42},chat:{id:-10,type:'supergroup'}, me:{id:999}, tenant:{id:'test'}, match:['verify:42',options.other?'43':'42'],callbackQuery:{message:{chat:{id:-10},message_id:90}},api};
  const dependencies = {
    getChannels: async () => ['@canal_prueba'], getPending: async () => pending,
    persist: async (...args) => effects.push(['persist',...args]),
    removePending: async (...args) => effects.push(['remove',...args]),
    welcome: () => 'Bienvenida de prueba.',
    answer: async (ctx,opts) => effects.push(['answer',opts.text]),
    unmute: async (...args) => { effects.push(['unmute', args[1], args[2]]); return !options.unmuteError; },
  };
  return { ctx, dependencies, effects, run: () => completeOnboarding(ctx, dependencies) };
}
test('Successful verification releases and removes only original prompt, tenant-scoped',async()=>{
  const f=fixture(); await f.run();
  assert.deepEqual(f.effects.slice(0,5),[['unmute',-10,42],['persist',42,'test'],['remove',-10,42],['delete',-10,90],['welcome',-10,'Bienvenida de prueba.']]);
});
for (const [name,options] of [['missing membership',{missing:true}],['API failure',{error:true}],['stale prompt',{stale:true}],['other user',{other:true}]]) {
  test(name+' does not release, delete, or welcome',async()=>{
    const f=fixture(options); await f.run(); assert.equal(f.effects.length,1); assert.equal(f.effects[0][0],'answer');
  });
}
test('Failed release retains exact pending prompt',async()=>{
  const f=fixture({unmuteError:true});await f.run();assert.deepEqual(f.effects.map(x=>x[0]),['unmute','answer']);
});
test('Duplicate simultaneous taps release and welcome once',async()=>{
  let resume; const pause=new Promise(r=>{resume=r;});
  const f=fixture({pause}); const p=f.run(); await new Promise(r=>setImmediate(r)); await f.run(); resume(); await p;
  assert.equal(f.effects.filter(x=>x[0]==='welcome').length,1);
});
test('Configured inaccessible or unrecognized chats fail closed',async()=>{
  await assert.rejects(resolveRequiredChats({getChat:async()=>({id:-2,type:'channel'}),getChatMember:async()=>({status:'member'})},['@configured'],99));
  await assert.rejects(resolveRequiredChats({},['https://example.invalid/'],99));
});
