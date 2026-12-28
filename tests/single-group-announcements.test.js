const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createSingleGroupAnnouncements,parseDraft,ordinaryPhoto,render}=require('../src/modules/announcements/singleGroup');
function fixture(options={}){
 const effects=[];let clock=1000,nextId=100,currentRole=true,botAccess=true,tokenCount=0;
 const api={
  getChatMember:async(chat,who)=>{
    if(who===99)return {status:botAccess?'administrator':'member'};
    return {status:currentRole&&who===7?'administrator':'member',can_change_info:currentRole};
  },
  sendMessage:async(chat,text,opts)=>{effects.push(['text',chat,text,opts]);if(options.failFinal&&text.includes('<b>ANUNCIO</b>'))throw Error('temporary');return {message_id:nextId++};},
  sendPhoto:async(chat,fileId,opts)=>{effects.push(['photo',chat,fileId,opts]);return {message_id:nextId++};},
  editMessageText:async(...args)=>effects.push(['editText',...args]),
  editMessageCaption:async(...args)=>effects.push(['editCaption',...args]),
  editMessageReplyMarkup:async(...args)=>effects.push(['editMarkup',...args]),
  deleteMessage:async(...args)=>effects.push(['delete',...args]),
 };
 const ctx={chat:{id:-11,type:'supergroup'},from:{id:7},me:{id:99},api,match:'Título de prueba | Texto de prueba <literal>',message:{entities:[]},reply:async(...args)=>effects.push(['reply',...args]),answerCallbackQuery:async opts=>effects.push(['answer',opts.text])};
 const db={getStaffAppGroups:async()=>options.unregistered?[]:[{chat_id:-11,type:'supergroup',tenant_id:null},{chat_id:-12,type:'supergroup',tenant_id:'other'}],getStaffAppAuthority:async()=>({user_id:7,role:'ADMIN',tenant_id:null})};
 const service=createSingleGroupAnnouncements({db,owners:[],clock:()=>clock,makeToken:()=>String(++tokenCount).padStart(12,'0')});
 const preview=()=>effects.findLast(x=>['text','photo'].includes(x[0])&&String(x[0]==='text'?x[2]:x[3].caption).includes('BORRADOR'));
 function press(action,modified={}){
  const p=preview(),markup=p[3].reply_markup.inline_keyboard.flat(),data=markup.find(b=>b.callback_data.startsWith('sgan:'+action+':')).callback_data;
  const id=modified.previewId??100;
  return service.callback({...ctx,match:data.match(/^sgan:(send|edit|cancel):([\w-]{12})$/),callbackQuery:{message:{chat:{id:-11},message_id:id}},...modified});
 }
 const final=()=>effects.filter(x=>['text','photo'].includes(x[0])&&String(x[0]==='text'?x[2]:x[3].caption).includes('<b>ANUNCIO</b>'));
 return {ctx,service,effects,press,preview,final,advance:ms=>{clock+=ms;},revoke:()=>{currentRole=false;},revokeBot:()=>{botAccess=false;}};
}
test('Single-group plain preview never publishes before confirmation; literal HTML escaped',async()=>{
 const f=fixture();await f.service.compose(f.ctx);
 assert.deepEqual(f.preview()[3].reply_markup.inline_keyboard.flat().map(({text,callback_data,style})=>({text,action:callback_data.split(':')[1],style})),[
  {text:'𝗣𝗨𝗕𝗟𝗜𝗖𝗔𝗥 𝗔𝗤𝗨𝗜́',action:'send',style:'primary'},
  {text:'𝗘𝗗𝗜𝗧𝗔𝗥 𝗧𝗘𝗫𝗧𝗢',action:'edit',style:undefined},
  {text:'𝗖𝗔𝗡𝗖𝗘𝗟𝗔𝗥',action:'cancel',style:'danger'},
 ]);
 assert.equal(f.final().length,0);assert.match(f.preview()[2],/BORRADOR/);assert.match(f.preview()[2],/&lt;literal&gt;/);
 await f.press('send');assert.equal(f.final().length,1);assert.equal(f.final()[0][1],-11);assert.match(f.final()[0][2],/&lt;literal&gt;/);
 assert.deepEqual(f.effects.find(e=>e[0]==='delete'),['delete',-11,100]);
});
test('Actor/chat/message/expiry mismatches cannot publish',async()=>{
 const f=fixture();await f.service.compose(f.ctx);
 await f.press('send',{from:{id:8}});await f.press('send',{chat:{id:-12,type:'supergroup'}});
 await f.press('send',{previewId:101});f.advance(301000);await f.press('send');
 assert.equal(f.final().length,0);
});
test('Latest Telegram user and bot permission must both still be valid',async()=>{
 for(const revoke of ['revoke','revokeBot']){
  const f=fixture();await f.service.compose(f.ctx);f[revoke]();await f.press('send');assert.equal(f.final().length,0);
 }
});
test('At most one send for simultaneous confirmations and repeated callback',async()=>{
 const f=fixture();await f.service.compose(f.ctx);await Promise.all([f.press('send'),f.press('send')]);await f.press('send');
 assert.equal(f.final().length,1);
});
test('Cancel removes exact preview and never publishes even after later send click',async()=>{
 const f=fixture();await f.service.compose(f.ctx);await f.press('cancel');await f.press('send');
 assert.equal(f.final().length,0);assert.deepEqual(f.effects.find(e=>e[0]==='delete'),['delete',-11,100]);
});
test('Ordinary replied photo and caption use same group Telegram file ID; no external fetching',async()=>{
 const f=fixture();const reply={chat:{id:-11},message_id:40,photo:[{file_id:'SYNTHETIC_FILE_ID'}],caption:'Foto del evento'};
 await f.service.compose({...f.ctx,match:'',message:{reply_to_message:reply}});
 assert.equal(f.preview()[0],'photo');assert.equal(f.preview()[2],'SYNTHETIC_FILE_ID');assert.equal(f.final().length,0);
 await f.press('send');assert.equal(f.final()[0][0],'photo');assert.equal(f.final()[0][2],'SYNTHETIC_FILE_ID');
});
test('Forwarded, protected, album, other-chat, or URL photo rejected',()=>{
 for(const patch of [{forward_origin:{}},{has_protected_content:true},{media_group_id:'fixture'},{chat:{id:-12}},{photo:[{file_id:'https://example.invalid/a'}]}]){
  assert.throws(()=>ordinaryPhoto({chat:{id:-11},photo:[{file_id:'SYNTHETIC_FILE_ID'}],...patch},-11));
 }
});
test('Reject unsafe text/entities and too-long media captions; plain markup is escaped',()=>{
 for(const content of ['Mira https://example.invalid','Enlace t.me/ejemplo','Mensaje para @otraPersona','API_KEY: synthetic-value','cookie=fixture','clave: ejemplo','www.example.invalid', 'Titulo | '+ 'x'.repeat(1801)])assert.throws(()=>parseDraft(content));
 assert.throws(()=>parseDraft('Texto breve',{entities:[{type:'text_link'}]}));
 assert.throws(()=>parseDraft('a'.repeat(701),{photo:'SYNTHETIC_FILE_ID'}));
 const draft=parseDraft('Título | Texto <b>literal</b>');assert.match(render(draft,false),/&lt;b&gt;literal&lt;\/b&gt;/);
});
test('Only reply to exact preview can edit and updated draft publishes once',async()=>{
 const f=fixture();await f.service.compose(f.ctx);
 await f.service.compose({...f.ctx,match:'Nuevo | Texto editado',message:{reply_to_message:{message_id:100,chat:{id:-11}}}});
 assert.equal(f.effects.filter(e=>e[0]==='editText').length,1);await f.press('send');assert.match(f.final()[0][2],/Texto editado/);
});
test('Unregistered group, private chat and ambiguous failed publication never send final',async()=>{
 const g=fixture({unregistered:true});await g.service.compose(g.ctx);assert.equal(g.preview(),undefined);
 const privateFixture=fixture();await privateFixture.service.compose({...privateFixture.ctx,chat:{id:7,type:'private'}});assert.equal(privateFixture.preview(),undefined);
 const f=fixture({failFinal:true});await f.service.compose(f.ctx);await f.press('send');await f.press('send');assert.equal(f.final().length,1);assert.match(f.effects.find(e=>e[0]==='answer'&&e[1].includes('No se pudo confirmar'))[1],/Revisa este grupo/);
});
test('Second confirmation within group cooldown blocked until minute elapsed',async()=>{
 const f=fixture();await f.service.compose(f.ctx);await f.press('send');f.advance(16000);
 await f.service.compose({...f.ctx,match:'Segundo | Aviso preparado'});
 // first preview=100, first final=101, second preview=102
 await f.press('send',{previewId:102});assert.equal(f.final().length,1);
 f.advance(46000);await f.press('send',{previewId:102});assert.equal(f.final().length,2);
});
