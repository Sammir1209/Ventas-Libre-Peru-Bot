'use strict';
const {randomBytes,createHash}=require('node:crypto');
const {buttonLabel,callbackButton,DECORATION,STYLE}=require('../../utils/communityStyle');
const {InputFile}=require('grammy');
const {renderSelfProfile}=require('./card');
const {getOwnAvatar}=require('./avatar');
const {profileTextEntities}=require('./profileText');

const CALLBACK=/^vlp-profile:(card|verify|hide):([A-Za-z0-9_-]{16})$/;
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
function keyboard(token,profileUrl,expanded=false,kind='caption'){
  const toggle=callbackButton(expanded?'Ocultar':'Verificar',
    'vlp-profile:'+(expanded?'hide':'verify')+':'+token,
    {decoration:DECORATION.sansBold,style:expanded?undefined:STYLE.success});
  // Text-first mode offers the card on demand. Once converted to an image,
  // the same verification toggle and the permitted public profile link remain.
  if(kind==='text')return {inline_keyboard:[[
    callbackButton('Tarjeta','vlp-profile:card:'+token,{decoration:DECORATION.sansBold,style:STYLE.primary}),
    toggle,
  ]]};
  const row=[toggle];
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

/**
 * Read only the name and public username already displayed in this exact,
 * hash-bound bot message. No target lookup or stored identity is involved.
 * Names in the native caption are sanitized single lines by textSelfProfile.
 */
function identityFromText(base,record){
  const lines=base.split('\n');
  const own=record.scope==='private';
  if(lines[0]!== (own?'MI PERFIL PERSONAL':'FICHA DE ESTA COMUNIDAD')
    ||!lines[1]?.startsWith('Nombre: ')||!lines[2]?.startsWith('Usuario: '))return null;
  const name=lines[1].slice('Nombre: '.length),handle=lines[2].slice('Usuario: '.length);
  if(!name||name.length>512)return null;
  const username=handle.startsWith('@')&&/^[A-Za-z0-9_]{1,32}$/.test(handle.slice(1))?handle.slice(1):null;
  if(!username&&handle!=='Sin nombre de usuario')return null;
  if(username&&record.profileUrl!=='https://t.me/'+username)return null;
  if(!username&&record.profileUrl!==(own?'tg://user?id='+String(record.requesterId):null))return null;
  if(own&&lines[3]!=='ID de Telegram: '+String(record.requesterId))return null;
  // The image needs only the already visible full name; don't infer a
  // first/last split or pass another member's numeric ID to the renderer.
  return {first_name:name,...(username?{username}:{}),...(own?{id:record.requesterId}:{})};
}

function createProfileActions({authorizeGroup=async()=>null,now=Date.now,makeToken=()=>randomBytes(12).toString('base64url'),
  renderCard=renderSelfProfile,makeInput=buffer=>new InputFile(buffer,'perfil.jpg'),ownAvatar=getOwnAvatar}={}){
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
    const kind=options.kind==='text'?'text':'caption';
    if(!validScope(ctx,scope)||!validId(user?.id)||!validId(ctx.me?.id)||ctx.me.is_bot!==true
      ||(scope==='private'&&ctx.from.id!==user.id))return null;
    const token=makeToken();
    if(!/^[A-Za-z0-9_-]{16}$/.test(token))return null;
    const username=publicUsername(user);
    const profileUrl=username?'https://t.me/'+username
      :scope==='private'?'tg://user?id='+String(ctx.from.id):null;
    return {token,record:{scope,chatId:ctx.chat.id,requesterId:ctx.from.id,targetId:user.id,
      botId:ctx.me.id,expires:now()+TTL,profileUrl,kind},markup:keyboard(token,profileUrl,false,kind)};
  }
  function bind(ticket,sent,{kind,text}={}){
    if(!ticket||!Number.isSafeInteger(sent?.message_id)||sent.message_id<1
      ||sent.chat?.id!==ticket.record.chatId||ticket.record.expires<=now()
      ||(sent.from&&sent.from.id!==ticket.record.botId)||!['text','caption'].includes(kind)||kind!==ticket.record.kind)return;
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
      ? await ctx.api.editMessageCaption(record.chatId,record.messageId,{caption:text,caption_entities:profileTextEntities(text),reply_markup:markup})
      : await ctx.api.editMessageText(record.chatId,record.messageId,text,{entities:profileTextEntities(text),reply_markup:markup});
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
    const showCard=action==='card';
    const willExpand=action==='verify';
    if(showCard&&record.kind!=='text')return reply(ctx,'La tarjeta ya se muestra en esta ficha.');
    if(!showCard&&willExpand===record.expanded)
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
      if(showCard){
        if(!validText(original,'caption'))return reply(ctx,'Esta ficha es demasiado extensa para mostrar como tarjeta.');
        const identity=identityFromText(base,record);
        if(!identity)return reply(ctx,'No se pudo comprobar la identidad visible. Abre /info de nuevo.');
        try{
          // Fetch only the invoking user's own visible avatar in their
          // private chat; group cards never fetch a photo.
          let avatar=null;
          if(record.scope==='private'){try{avatar=await ownAvatar(ctx);}catch{}}
          if(record.expires<=now())return reply(ctx,invalid);
          const options=record.scope==='private'?{showOwnId:true,avatar}:{groupRole:role};
          const image=await renderCard(identity,options);
          if(!Buffer.isBuffer(image)||!image.length||image.length>120*1024)throw Error('Invalid card image');
          if(record.expires<=now())return reply(ctx,invalid);
          // Bot API supports editing this exact text message into media.
          // Keep the visible native text as its caption without reformatting.
          const result=await ctx.api.editMessageMedia(record.chatId,record.messageId,
            {type:'photo',media:makeInput(image),caption:original,caption_entities:profileTextEntities(original)},
            {reply_markup:keyboard(token,record.profileUrl,record.expanded,'caption')});
          if(result!==true&&(!result||result.message_id!==record.messageId||result.chat?.id!==record.chatId))
            throw Error('Unexpected media edit result');
          record.kind='caption';
          return reply(ctx,'Tarjeta mostrada.',false);
        }catch{
          // No duplicate send or deletion after failure; text remains the
          // safe accessible option (if the server did not apply the edit).
          return reply(ctx,'No se pudo mostrar la tarjeta. Abre /info de nuevo si es necesario.');
        }
      }
      const suffix=willExpand?(record.scope==='group'
        ? '\n\nMEMBRESÍA ACTUAL\nEstado: Confirmada en este grupo.\nRol general: '+role+'.'
        : '\n\nVERIFICACIÓN DE COMUNIDAD\nNo se consultó un grupo en esta ficha privada.'):'';
      const next=base+suffix;
      if(!validText(next,record.kind))return reply(ctx,'El texto de esta ficha es demasiado extenso para ampliar.');
      try{
        // Edit only the exact bot-created card bound above. Never delete.
        await editExact(ctx,record,next,keyboard(token,record.profileUrl,willExpand,record.kind));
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
