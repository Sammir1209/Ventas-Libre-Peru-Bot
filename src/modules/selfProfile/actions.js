'use strict';
const {randomBytes}=require('node:crypto');

const CALLBACK=/^vlp-profile:(verify|hide):([A-Za-z0-9_-]{16})$/;
const TTL=3*60*1000, MAX=256;
const invalid='Esta opción expiró o no te corresponde. Vuelve a abrir /info.';
function validId(v){return Number.isSafeInteger(v)&&v>0;}
function publicUsername(user){return typeof user?.username==='string'&&/^[A-Za-z0-9_]{1,32}$/.test(user.username)?user.username:null;}
function validScope(ctx,scope){
  if(!validId(ctx?.from?.id)||ctx.from.is_bot!==false)return false;
  if(scope==='private')return ctx?.chat?.type==='private'&&ctx.chat.id===ctx.from.id;
  return scope==='group'&&['group','supergroup'].includes(ctx?.chat?.type)
    &&Number.isSafeInteger(ctx.chat.id)&&ctx.chat.id<0&&!ctx.tenant;
}

function createProfileActions({authorizeGroup=async()=>null,now=Date.now,makeToken=()=>randomBytes(12).toString('base64url')}={}){
  // Bounded, expiring metadata only; no names, usernames, photographs or
  // history. Each bot instance gets a separate controller.
  const state=new Map();
  function drop(key){const value=state.get(key);if(value?.timer)clearTimeout(value.timer);state.delete(key);}
  function prune(){
    const time=now();
    for(const [key,value] of state) if(value.expires<=time) drop(key);
  }
  function prepare(ctx,user,options={}){
    const scope=options.groupRole?'group':'private';
    if(!validScope(ctx,scope)||!validId(user?.id)||!validId(ctx.me?.id)||ctx.me.is_bot!==true
      ||(scope==='private'&&ctx.from.id!==user.id))return null;
    const token=makeToken();
    if(!/^[A-Za-z0-9_-]{16}$/.test(token))return null;
    const row=[{text:'Verificar',callback_data:'vlp-profile:verify:'+token},
      {text:'Ocultar',callback_data:'vlp-profile:hide:'+token}];
    const username=publicUsername(user);
    if(username)row.push({text:'Perfil',url:'https://t.me/'+username});
    else if(scope==='private')row.push({text:'Perfil',url:'tg://user?id='+String(ctx.from.id)});
    return {token,record:{scope,chatId:ctx.chat.id,requesterId:ctx.from.id,targetId:user.id,
      botId:ctx.me.id,expires:now()+TTL},markup:{inline_keyboard:[row]}};
  }
  function bind(ticket,sent){
    if(!ticket||!Number.isSafeInteger(sent?.message_id)||sent.message_id<1
      ||sent.chat?.id!==ticket.record.chatId||ticket.record.expires<=now()
      ||(sent.from&&sent.from.id!==ticket.record.botId))return;
    prune();
    if(state.has(ticket.token))return;
    while(state.size>=MAX)drop(state.keys().next().value);
    const record={...ticket.record,messageId:sent.message_id,busy:false};
    record.timer=setTimeout(()=>{if(state.get(ticket.token)===record)drop(ticket.token);},Math.max(1,record.expires-now()));
    record.timer.unref?.();
    state.set(ticket.token,record);
  }
  async function reply(ctx,text){try{await ctx.answerCallbackQuery({text,show_alert:true});}catch{}}
  async function handle(ctx){
    const match=CALLBACK.exec(ctx?.callbackQuery?.data||'');
    if(!match)return reply(ctx,invalid);
    prune();
    const [,action,token]=match,record=state.get(token),message=ctx.callbackQuery.message;
    if(!record||!validScope(ctx,record.scope)||record.expires<=now()||ctx.from.id!==record.requesterId
      ||ctx.callbackQuery.from?.id!==record.requesterId||ctx.chat.id!==record.chatId
      ||ctx.me?.id!==record.botId||message?.from?.id!==record.botId||message?.chat?.id!==record.chatId
      ||message?.message_id!==record.messageId||record.scope==='private'&&record.targetId!==record.requesterId)
      return reply(ctx,invalid);
    if(record.busy)return reply(ctx,'Espera un momento e inténtalo de nuevo.');
    record.busy=true;
    try{
      let role=null;
      if(record.scope==='group'){
        try{role=await authorizeGroup(ctx,record.chatId,record.targetId);}catch{}
        if(!role||record.expires<=now())return reply(ctx,'No se pudo confirmar la membresía actual en este grupo.');
      }
      if(action==='verify'){
        // General current membership only; never query global reputation,
        // blacklists, history, sanctions or other communities.
        return reply(ctx,record.scope==='group'
          ? 'Membresía actual confirmada. Rol general: '+role+'. No se consultó otra verificación.'
          : 'Ficha propia en privado. No se consultó la verificación de ningún grupo.');
      }
      try{
        // Delete only the exact bot-created card bound above. Never a user
        // message or a supplied message ID.
        if(await ctx.api.deleteMessage(record.chatId,record.messageId)!==true)throw Error('not deleted');
        drop(token);
        return reply(ctx,'Ficha ocultada.');
      }catch{
        return reply(ctx,'No se pudo ocultar esta ficha.');
      }
    }finally{record.busy=false;}
  }
  return {prepare,bind,handle};
}
module.exports={CALLBACK,createProfileActions};
