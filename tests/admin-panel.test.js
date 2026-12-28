const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const originalLoad = Module._load;
const groups = Array.from({length:8},(_,i)=>({chat_id:-100-i,title:'Grupo '+i,tenant_id:'t',type:'supergroup'}));
const db = {getAllGroups:async()=>groups, getStaffMember:async()=>null};
let panel;
try {
 Module._load = function (request,parent,isMain) {
   if (request==='../../database/postgres') return db;
   if (request==='../../database/redis') return {};
   if (request==='../../config/env') return {};
   if (request==='../../utils/tenantContext') return {isGlobalOwner:()=>false,DEFAULT_COMMUNITY_NAME:'VLP'};
   return originalLoad.call(this,request,parent,isMain);
 };
 panel=require('../src/modules/security/panelHandler');
} finally {Module._load=originalLoad;}
function botFixture() {
 const handlers={commands:new Map(), callbacks:[]}; 
 const bot={api:{getMe:async()=>({username:'bot_prueba'})},command:(names,fn)=>{for(const n of [].concat(names))handlers.commands.set(n,fn);},callbackQuery:(trigger,fn)=>handlers.callbacks.push([trigger,fn])};panel.register(bot);return handlers;
}
function buttons(keyboard) {return keyboard.inline_keyboard.flat().map(b=>b.text+' '+(b.callback_data||''));}
function context(overrides={}) {const effects=[];const ctx={chat:{id:77,type:'private'},from:{id:1,first_name:'A <B>'},tenant:{id:'t'},api:{getChatMember:async id=>({status:id===-100?'administrator':'member'})},reply:async(text,opts)=>effects.push(['reply',text,opts]),editMessageText:async(text,opts)=>effects.push(['edit',text,opts]),answerCallbackQuery:async opts=>effects.push(['answer',opts]),...overrides};return {ctx,effects};}
test('Main panel includes accessible grouped sections and no retired module',()=>{
 const s=panel.renderGroupHelpMainMenu('<Grupo>',-100,'A & B',true);assert.match(s,/&lt;Grupo&gt;/);assert.match(s,/A &amp; B/);
 const keys=buttons(panel.getGroupHelpMainKeyboard(-100,true));assert.match(keys.join('|'),/protection/);assert.match(keys.join('|'),/community/);assert.match(keys.join('|'),/configuration/);assert.doesNotMatch(keys.join('|'),/quizz|claim|recompensa|stock/i);
});
test('Private command only offers authorized communities',async()=>{
 const h=botFixture(),{ctx,effects}=context();await h.commands.get('paneladmin')(ctx);assert.equal(effects.length,1);assert.match(effects[0][1],/Grupo 0/);assert.doesNotMatch(effects[0][1],/Grupo 1/);
});
test('Private user without permission cannot see group list',async()=>{
 const h=botFixture(),{ctx,effects}=context({api:{getChatMember:async()=>({status:'member'})}});await h.commands.get('panel')(ctx);assert.match(effects[0][1],/No hay comunidades/);assert.doesNotMatch(effects[0][1],/Grupo 0/);
});
test('Authorized category renders clear navigation',async()=>{
 const h=botFixture(),{ctx,effects}=context();const data='gh_sub:-100:community';const [trigger,handler]=h.callbacks.find(([r])=>r instanceof RegExp&&r.test(data));ctx.match=data.match(trigger);await handler(ctx);assert.equal(effects[1][0],'edit');assert.match(effects[1][1].normalize('NFKC'),/COMUNIDAD/);assert.match(buttons(effects[1][2].reply_markup).join('|').normalize('NFKC'),/BIENVENIDA/);
});
test('Unauthorized callback fails before group settings mutation',async()=>{
 const h=botFixture(),{ctx,effects}=context();const data='gh_wel_tog:-101';const [trigger,handler]=h.callbacks.find(([r])=>r instanceof RegExp&&r.test(data));ctx.match=data.match(trigger);await handler(ctx);assert.equal(effects.length,1);assert.equal(effects[0][1].show_alert,true);
});
