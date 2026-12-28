'use strict';
const { randomBytes }=require('node:crypto');
const { InlineKeyboard }=require('grammy');
const {buttonLabel,DECORATION}=require('../../utils/communityStyle');
const label=value=>buttonLabel(value,{decoration:DECORATION.sansBold});
const { escapeHtml }=require('../../utils/formatting');
const { hasStaffAuthority }=require('../staffApp/security');
const {createPublicationGate}=require('./publicationGate');
const TTL=5*60*1000, PREVIEW_COOLDOWN=15*1000;
const defaultTitle='Comunicado de la comunidad';
const prohibitedEntities=new Set(['url','text_link','mention','text_mention','email','phone_number','bank_card']);
const roles=new Set(['OWNER','OWNER SUPREMO','CO-OWNER','COOWNER','CO OWNER','ADMIN','ADMINISTRADOR']);
function clean(raw){return String(raw??'').normalize('NFC').replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim();}
function containsRestricted(text){
  // Reject rather than follow, expand, or retrieve any outside link or private identifier.
  const value=String(text).normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff]/g,'');
  return /@|(?:https?|ftp|tg|mailto|tel|file|data):|www\.|(?:[\p{L}\p{N}-]+\.)+(?:[\p{L}]{2,}|xn--[\w-]+)\b|\b(?:\d{1,3}\.){3}\d{1,3}\b/iu.test(value)
    || /\b(?:password|passwd|contrase(?:ñ|n)a|clave|secret|api[_ ]?key|cookie|token|authorization|credential(?:s)?|credencial(?:es)?|session|usuario|username)\s*[:=]|\bBearer\s+\S+|\b\d{5,}:[A-Za-z0-9_-]{15,}|\b[A-Za-z0-9_-]{40,}\b|\b\d{13,}\b/iu.test(value);
}
function hasRestrictedEntities(entities){return Array.isArray(entities)&&entities.some(e=>prohibitedEntities.has(e?.type));}
function parseAnnouncementFields(title,body,{photo=null,entities=[],web=false}={}){
  if(typeof title!=='string'||typeof body!=='string')throw Error('Completa el título y el texto.');
  title=clean(title);body=clean(body);
  if(!title||!body||title.length>70||body.length>(photo?700:1800))throw Error('Completa el título (hasta 70 caracteres) y el texto (700 con foto, 1800 sin foto).');
  const text=title+'\n'+body;
  if(hasRestrictedEntities(entities)||containsRestricted(text))throw Error('El comunicado debe ser texto propio, sin enlaces externos, credenciales ni menciones.');
  // Web editor accepts benign plain announcements only, never markup, tags, or sensitive account content.
  const webText=text.normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff]/g,'');
  if(web&&(title.includes('\n')||/[<>]|(?:^|\s)#[\p{L}\p{N}_]+/u.test(webText)||/\b(?:credenciales?|cookies?\s+de\s+sesi[oó]n|cuentas?\s+robadas?|phishing|ddos)\b/iu.test(webText)))throw Error('Usa texto plano de convivencia o información comunitaria; no etiquetas ni datos sensibles.');
  return {title,body,photo};
}
function parseDraft(raw,{photo=null,previousTitle=defaultTitle,entities=[]}={}){
  const text=clean(raw),separator=text.indexOf('|');
  const title=separator>=0?clean(text.slice(0,separator)):previousTitle;
  const body=separator>=0?clean(text.slice(separator+1)):text;
  return parseAnnouncementFields(title,body,{photo,entities});
}
function ordinaryPhoto(reply,chatId){
  if(!reply||!Array.isArray(reply.photo)||!reply.photo.length)return null;
  if(reply.chat?.id!==chatId||reply.forward_origin||reply.forward_date||reply.has_protected_content||reply.media_group_id||reply.via_bot)throw Error('Usa una foto normal publicada directamente en este grupo.');
  const file=reply.photo.at(-1)?.file_id;
  if(typeof file!=='string'||!/^[A-Za-z0-9_=-]{8,512}$/.test(file))throw Error('La foto no se puede utilizar como comunicado.');
  return file;
}
function render(draft,preview){
  const head=preview?'📝 <b>BORRADOR · no publicado</b>':'📣 <b>ANUNCIO</b>';
  const base=[head,'━━━━━━━━━━━━━━━━━━',`<b>${escapeHtml(draft.title)}</b>`,'',escapeHtml(draft.body)];
  if(preview)base.push('',draft.photo?'<i>Solo este grupo. Revisa que la foto esté autorizada y no incluya datos privados ni enlaces.</i>':'<i>Solo en este grupo. Comprueba el contenido antes de publicar.</i>');
  return base.join('\n');
}
function keyboard(token){
  return new InlineKeyboard().text(label('Publicar aquí'),'sgan:send:'+token).primary().row()
    .text(label('Editar texto'),'sgan:edit:'+token).text(label('Cancelar'),'sgan:cancel:'+token).danger();
}
function createSingleGroupAnnouncements({db,owners=[],excludedGroupIds=[],clock=Date.now,makeToken=()=>randomBytes(9).toString('base64url'),publicationGate=createPublicationGate()}){
  const records=new Map(),active=new Map(),previewRate=new Map();
  const exclusions=new Set(excludedGroupIds.map(Number).filter(Number.isSafeInteger));
  const tenantKey=ctx=>ctx.tenant?.id||null;
  const keyFor=ctx=>[tenantKey(ctx)||'global',ctx.chat?.id,ctx.from?.id].join(':');
  function remember(map,key,value,limit=500){map.delete(key);map.set(key,value);while(map.size>limit)map.delete(map.keys().next().value);}
  function release(record){
    records.delete(record.token);if(active.get(record.key)===record.token)active.delete(record.key);
  }
  function cleanup(now){
    for(const record of records.values())if(record.expires<=now&&record.status!=='sending')release(record);
    for(const [k,v] of previewRate)if(v<=now)previewRate.delete(k);
  }
  async function authorized(ctx){
    try{
      const chat=ctx.chat,userId=ctx.from?.id,botId=ctx.me?.id,tenant=tenantKey(ctx);
      if(!['group','supergroup'].includes(chat?.type)||!Number.isSafeInteger(chat.id)||chat.id>=0||exclusions.has(chat.id)||!userId||!botId||ctx.from?.is_bot)return false;
      if(tenant){
        if(!(Array.isArray(ctx.tenant.owner_ids)&&ctx.tenant.owner_ids.some(x=>Number(x)===userId))){
          const member=await db.getStaffMember(userId,tenant);
          if(!member||Number(member.user_id)!==userId||String(member.tenant_id)!==String(tenant)||!String(member.role||'').toUpperCase().split(/[|,;&+\/•]/).map(x=>x.trim()).some(x=>roles.has(x)))return false;
        }
      }else if(!await hasStaffAuthority(db,owners,userId))return false;
      const groups=!tenant&&db.getStaffAppGroups?await db.getStaffAppGroups(chat.id):await db.getAllGroups(tenant);
      if(!Array.isArray(groups)||!groups.some(g=>Number(g.chat_id)===chat.id&&['group','supergroup'].includes(g.type)&&(tenant?String(g.tenant_id)===String(tenant):g.tenant_id===null)))return false;
      const caller=await ctx.api.getChatMember(chat.id,userId);
      if(caller?.status!=='creator'&&!(caller?.status==='administrator'&&caller.can_change_info===true))return false;
      const bot=await ctx.api.getChatMember(chat.id,botId);
      return ['creator','administrator'].includes(bot?.status);
    }catch{return false;}
  }
  async function sendPreview(ctx,record){
    const draft=record.draft,options={parse_mode:'HTML',reply_markup:keyboard(record.token),disable_notification:true};
    return draft.photo?ctx.api.sendPhoto(record.chatId,draft.photo,{...options,caption:render(draft,true)}):ctx.api.sendMessage(record.chatId,render(draft,true),{...options,link_preview_options:{is_disabled:true}});
  }
  async function changePreview(ctx,record,draft){
    const options={parse_mode:'HTML',reply_markup:keyboard(record.token)};
    if(record.draft.photo)return ctx.api.editMessageCaption(record.chatId,record.messageId,{...options,caption:render(draft,true)});
    return ctx.api.editMessageText(record.chatId,record.messageId,render(draft,true),{...options,link_preview_options:{is_disabled:true}});
  }
  async function compose(ctx){
    // This command can never select another destination or trigger a broadcast.
    if(!['group','supergroup'].includes(ctx.chat?.type))return ctx.reply('Usa /anuncio dentro del grupo registrado donde se publicará.');
    if(!await authorized(ctx))return ctx.reply('Solo el equipo administrador autorizado de este grupo puede preparar comunicados.');
    const now=clock();cleanup(now);
    const raw=typeof ctx.match==='string'?ctx.match.trim():String(ctx.message?.text||'').replace(/^\/(?:anuncio|anc)(?:@[a-zA-Z0-9_]+)?\s*/i,'').trim();
    const reply=ctx.message?.reply_to_message,key=keyFor(ctx);
    const existing=records.get(active.get(key));
    if(existing&&existing.expires>now){
      if(existing.status!=='pending'||reply?.message_id!==existing.messageId||reply?.chat?.id!==existing.chatId)return ctx.reply('Ya tienes un borrador. Responde a él con /anc para editarlo, o cancélalo.');
      if(!raw)return ctx.reply('Responde al borrador con /anc Título | Texto.');
      existing.status='editing';
      try{
        const draft=parseDraft(raw,{photo:existing.draft.photo,previousTitle:existing.draft.title,entities:ctx.message?.entities||[]});
        await changePreview(ctx,existing,draft);
        existing.draft=draft;existing.status='pending';
      }catch{
        existing.status='pending';await ctx.reply('No se pudo actualizar el borrador. Revisa el texto: sin enlaces, credenciales, menciones y dentro del límite.');
      }
      return;
    }
    const rateKey=(tenantKey(ctx)||'global')+':'+ctx.from.id;
    if((previewRate.get(rateKey)||0)>now||records.size>=200)return ctx.reply('Espera unos segundos antes de crear otro borrador.');
    let draft;
    try{
      const photo=ordinaryPhoto(reply,ctx.chat.id);
      const caption=photo?reply.caption||'':'';
      const text=raw||caption;
      if(!text)return ctx.reply('Uso: /anuncio Título | Texto. También puedes responder a una foto del grupo con /anc Título | Texto.');
      draft=parseDraft(text,{photo,entities:raw?ctx.message?.entities||[]:reply?.caption_entities||[]});
    }catch(err){return ctx.reply(err.message);}
    const token=makeToken(),record={token,key,tenant:tenantKey(ctx),chatId:ctx.chat.id,userId:ctx.from.id,expires:now+TTL,status:'creating',draft};
    if(records.has(token))return ctx.reply('No se pudo preparar el borrador. Reintenta.');
    // Reserve before awaiting the Telegram preview to coalesce duplicate commands.
    records.set(token,record);active.set(key,token);remember(previewRate,rateKey,now+PREVIEW_COOLDOWN);
    try{
      const sent=await sendPreview(ctx,record);
      if(!Number.isSafeInteger(sent?.message_id)||sent.message_id<=0){release(record);return ctx.reply('No se confirmó la vista previa. No se publicó el anuncio.');}
      record.messageId=sent.message_id;record.status='pending';
    }catch{release(record);await ctx.reply('No se confirmó la vista previa. No se publicó el anuncio.');}
  }
  async function dismiss(ctx,record){
    // Only the exact preview message created by this service may be removed.
    try{await ctx.api.deleteMessage(record.chatId,record.messageId);}
    catch{try{await ctx.api.editMessageReplyMarkup(record.chatId,record.messageId,{reply_markup:{inline_keyboard:[]}});}catch{}}
  }
  async function callback(ctx){
    const now=clock();cleanup(now);
    const [,action,token]=ctx.match||[],record=records.get(token),msg=ctx.callbackQuery?.message;
    if(!record||record.expires<=now||record.status!=='pending'||record.userId!==ctx.from?.id||record.chatId!==ctx.chat?.id||record.chatId!==msg?.chat?.id||record.messageId!==msg?.message_id||record.tenant!==tenantKey(ctx)){
      return ctx.answerCallbackQuery({text:'Este borrador no te pertenece, ya terminó o está procesándose.',show_alert:true});
    }
    // Reserve synchronously before any awaited authorization or API operation.
    record.status='checking';
    if(!await authorized(ctx)){record.status='pending';return ctx.answerCallbackQuery({text:'Ya no tienes permisos para publicar aquí.',show_alert:true});}
    if(record.expires<=clock()){release(record);return ctx.answerCallbackQuery({text:'El borrador caducó. Crea uno nuevo.',show_alert:true});}
    if(action==='edit'){
      record.status='pending';
      return ctx.answerCallbackQuery({text:'Responde a este borrador con /anc Título | Texto. La foto se conserva.',show_alert:true});
    }
    if(action==='cancel'){
      release(record);await ctx.answerCallbackQuery({text:'Borrador cancelado. No se publicó.'}).catch(()=>{});await dismiss(ctx,record);return;
    }
    if(action!=='send'){record.status='pending';return ctx.answerCallbackQuery({text:'Acción no disponible.'});}
    if(!publicationGate.reserve({chatId:record.chatId,tenantId:record.tenant,userId:record.userId,now:clock()})){
      record.status='pending';return ctx.answerCallbackQuery({text:'Espera un minuto antes de publicar otro comunicado.',show_alert:true});
    }
    record.status='sending';
    // At-most-once attempt per confirmation, even if Telegram reports an ambiguous failure.
    release(record);
    try{
      const draft=record.draft,options={parse_mode:'HTML'};
      const sent=draft.photo?await ctx.api.sendPhoto(record.chatId,draft.photo,{...options,caption:render(draft,false)}):await ctx.api.sendMessage(record.chatId,render(draft,false),{...options,link_preview_options:{is_disabled:true}});
      if(!sent?.message_id)throw Error('uncertain');
    }catch{
      await ctx.answerCallbackQuery({text:'No se pudo confirmar la publicación. Revisa este grupo antes de crear otro borrador.',show_alert:true}).catch(()=>{});
      try{await ctx.api.editMessageReplyMarkup(record.chatId,record.messageId,{reply_markup:{inline_keyboard:[]}});}catch{}
      return;
    }
    await ctx.answerCallbackQuery({text:'Comunicado publicado en este grupo.'}).catch(()=>{});
    await dismiss(ctx,record);
  }
  function register(bot){
    bot.command(['anuncio','anc'],compose);
    bot.callbackQuery(/^sgan:(send|edit|cancel):([\w-]{12})$/,callback);
  }
  return {register,compose,callback};
}
module.exports={createSingleGroupAnnouncements,parseDraft,parseAnnouncementFields,ordinaryPhoto,containsRestricted,render};
