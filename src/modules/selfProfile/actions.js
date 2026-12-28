'use strict';
const {randomBytes,createHash}=require('node:crypto');
const {buttonLabel,callbackButton,DECORATION,STYLE}=require('../../utils/communityStyle');

const CALLBACK=/^vlp-profile:(verify|hide):([A-Za-z0-9_-]{16})$/;
const TTL=3*60*1000, MAX=256;
const invalid='Esta opción expiró o no te corresponde. Vuelve a abrir /info.';
const ROLES=new Set(['Propietario','Administrador','Miembro']);
const hash=text=>createHash('sha256').update(text,'utf8').digest('hex');
function validId(v){return Number.isSafeInteger(v)&&v>0;}
function publicUsername(user){return typeof user?.username==='string'&&/^[A-Za-z0-9_]{1,32}$/.test(user.username)?user.username:null;}
function validScope(ctx,scope){
  if(!validId(ctx?.from?.id)||ctx.from.is_bot!==false)return false;
  if(scope==='private')return ctx?.chat?.type==='private'&&ctx.chat.id===ctx.from.id;
  return scope==='group'&&['group','supergroup'].includes(ctx?.chat?.type)
    &&Number.isSafeInteger(ctx.chat.id)&&ctx.chat.id<0&&!ctx.tenant;
}
function keyboard(token,profileUrl,expanded=false){
  const row=[callbackButton(expanded?'Ocultar':'Verificar',
    'vlp-profile:'+(expanded?'hide':'verify')+':'+token,
    {decoration:DECORATION.sansBold,style:expanded?undefined:STYLE.success})];
  // Telegram Bot API supports native success/primary styles. The client
  // chooses the exact theme shades. Fixed button labels only are decorated.
  if(profileUrl)row.push({text:buttonLabel('Perfil',{decoration:DECORATION.sansBold}),
    url:profileUrl,style:STYLE.primary});
  return {inline_keyboard:[row]};
}
function currentText(message,kind){
  const text=message?.[kind];
  return typeof text==='string'?text:null;
}
function validText(text,kind){
  return typeof text==='string'&&text.length>0&&text.length<=(kind==='caption'?1024:4096);
}

function createProfileActions({authorizeGroup=async()=>null,now=Date.now,makeToken=()=>randomBytes(12).toString('base64url')}={}){
  // Bounded, expiring scope metadata: only the permitted visible profile
  // link, original text hash (not the name/caption), and exact message IDs.
  // No photos, identity history, user lists or external storage.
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
    const username=publicUsername(user);
    const profileUrl=username?'https://t.me/'+username
      :scope==='private'?'tg://user?id='+String(ctx.from.id):null;
    return {token,record:{scope,chatId:ctx.chat.id,requesterId:ctx.from.id,targetId:user.id,
      botId:ctx.me.id,expires:now()+TTL,profileUrl},markup:keyboard(token,profileUrl)};
  }
  function bind(ticket,sent,{kind,text}={}){
    if(!ticket||!Number.isSafeInteger(sent?.message_id)||sent.message_id<1
      ||sent.chat?.id!==ticket.record.chatId||ticket.record.expires<=now()
      ||(sent.from&&sent.from.id!==ticket.record.botId)||!['text','caption'].includes(kind))return;
    // Telegram's returned text, if present, is the authoritative original.
    // Otherwise bind the exact text supplied by our command handler.
    const base=currentText(sent,kind)??text;
    if(!validText(base,kind))return;
    prune();
    if(state.has(ticket.token))return;
    while(state.size>=MAX)drop(state.keys().next().value);
    const record={...ticket.record,messageId:sent.message_id,busy:false,kind,
      baseHash:hash(base),expanded:false,suffix:''};
    record.timer=setTimeout(()=>{if(state.get(ticket.token)===record)drop(ticket.token);},Math.max(1,record.expires-now()));
    record.timer.unref?.();
    state.set(ticket.token,record);
  }
  async function reply(ctx,text,showAlert=true){try{await ctx.answerCallbackQuery({text,show_alert:showAlert});}catch{}}
  async function editExact(ctx,record,text,markup){
    const result=record.kind==='caption'
      ? await ctx.api.editMessageCaption(record.chatId,record.messageId,{caption:text,reply_markup:markup})
      : await ctx.api.editMessageText(record.chatId,record.messageId,text,{reply_markup:markup});
    // Official API returns edited Message (or True for inline messages).
    if(result!==true&&(!result||result.message_id!==record.messageId||result.chat?.id!==record.chatId))
      throw Error('Unexpected edit result');
  }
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
    const willExpand=action==='verify';
    if(willExpand===record.expanded)
      return reply(ctx,'Esta ficha ya cambió. Usa el botón actual o abre /info de nuevo.');
    const original=currentText(message,record.kind);
    if(!validText(original,record.kind))return reply(ctx,'No se pudo comprobar el texto actual. Abre /info de nuevo.');
    // On collapse remove only the exact section we appended. A hash avoids
    // keeping the original identity text and prevents editing another layout.
    let base=original;
    if(record.expanded){
      if(!record.suffix||!original.endsWith(record.suffix))
        return reply(ctx,'La ficha cambió. Abre /info de nuevo.');
      base=original.slice(0,-record.suffix.length);
    }
    if(hash(base)!==record.baseHash)return reply(ctx,'La ficha cambió. Abre /info de nuevo.');
    record.busy=true;
    try{
      let role=null;
      if(record.scope==='group'){
        try{role=await authorizeGroup(ctx,record.chatId,record.targetId);}catch{}
        if(!ROLES.has(role)||record.expires<=now())return reply(ctx,'No se pudo confirmar la membresía actual en este grupo.');
      }
      if(record.expires<=now())return reply(ctx,invalid);
      const suffix=willExpand?(record.scope==='group'
        ? '\n\nMEMBRESÍA ACTUAL\nEstado: Confirmada en este grupo.\nRol general: '+role+'.'
        : '\n\nVERIFICACIÓN DE COMUNIDAD\nNo se consultó un grupo en esta ficha privada.'):'';
      const next=base+suffix;
      if(!validText(next,record.kind))return reply(ctx,'El texto de esta ficha es demasiado extenso para ampliar.');
      try{
        // Edit only the exact bot-created card bound above. Never delete.
        await editExact(ctx,record,next,keyboard(token,record.profileUrl,willExpand));
        record.expanded=willExpand;
        record.suffix=suffix;
        return reply(ctx,willExpand?'Información ampliada.':'Información colapsada.',false);
      }catch{
        return reply(ctx,'No se pudo actualizar esta ficha. Abre /info de nuevo.');
      }
    }finally{record.busy=false;}
  }
  return {prepare,bind,handle};
}
module.exports={CALLBACK,createProfileActions};
