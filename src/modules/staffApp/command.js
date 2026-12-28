'use strict';
const {InlineKeyboard}=require('grammy');
const {randomBytes}=require('node:crypto');
const {buttonLabel,DECORATION}=require('../../utils/communityStyle');
const label=value=>buttonLabel(value,{decoration:DECORATION.sansBold});
const {hasStaffAuthority,appLocation}=require('./security');
const {resolvePrimaryGroup}=require('./primaryGroup');
const validUsername=value=>typeof value==='string'&&/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(value);
function register(bot,{db,owners,location=appLocation(),excludedGroupIds=[],primaryGroupId=process.env.STAFF_APP_PRIMARY_GROUP_ID,clock=Date.now}){
  const confirmations=new Map(),fallbackIds=new Map(),excluded=new Set(excludedGroupIds.map(Number).filter(Number.isSafeInteger));
  const configuredOwner=userId=>Array.isArray(owners)&&owners.some(id=>Number(id)===userId);
  const primary=()=>resolvePrimaryGroup(db,primaryGroupId);
  async function privateLink(ctx){
    let username=ctx.me?.username;
    if(!validUsername(username))try{username=(await bot.api.getMe()).username;}catch{}
    return validUsername(username)?'https://t.me/'+username+'?start=panelapp':null;
  }
  async function currentGroupRights(ctx,{selfDiagnostic=false}={}){
    const chat=ctx.chat,userId=ctx.from?.id,botId=ctx.me?.id;
    if(ctx.tenant||!['group','supergroup'].includes(chat?.type)||!Number.isSafeInteger(chat.id)||chat.id>=0||!botId||!userId)return 'scope';
    if(excluded.has(chat.id))return 'excluded';
    try{
      // Telegram only guarantees lookups of other users when the bot is an administrator.
      // Verify the bot first; only ever request the actual current caller's membership.
      const botMember=await ctx.api.getChatMember(chat.id,botId);
      if(!['administrator','creator'].includes(botMember?.status))return 'bot-rights';
      const user=await ctx.api.getChatMember(chat.id,userId);
      if(user?.status!=='creator'&&!(user?.status==='administrator'&&user.can_change_info===true)){
        if(!selfDiagnostic)return 'user-rights';
        const statuses={creator:'creador',administrator:'administrador',member:'miembro',restricted:'restringido',left:'fuera del grupo',kicked:'expulsado'};
        const status=Object.hasOwn(statuses,user?.status)?statuses[user.status]:'desconocido';
        const permission=user?.can_change_info===true?'sí':user?.can_change_info===false?'no':'no informado';
        // Deliberately retain only these coarse caller-owned fields, never a raw user object.
        return {code:'user-rights',status,permission};
      }
      return 'ok';
    }catch{return 'unavailable';}
  }
  function diagnostic(result){
    if(result?.code==='user-rights'){
      return `Telegram no confirma tus permisos. Tu estado: ${result.status}. Cambiar información: ${result.permission}. Pide al creador revisar tu permiso.`;
    }
    return {
      'scope':'Usa /registrargrupo dentro del grupo principal con el bot principal.',
      'excluded':'Este grupo está reservado para otra función y no puede ser la comunidad principal.',
      'user-rights':'Telegram no confirma que seas creador o administrador con permiso de cambiar información en este grupo. Pide al creador revisar ese permiso.',
      'bot-rights':'El bot debe ser administrador actual del grupo. Pide al creador revisar sus permisos.',
      'unavailable':'No se pudo comprobar el registro o los permisos del grupo. Reintenta más tarde.',
      'foreign':'Este grupo ya figura en otro ámbito de bot o su pertenencia es ambigua; no se modificará. Solicita revisión de su registro.',
      'legacy':'Este grupo tiene un registro antiguo que requiere revisión manual; no se cambiará automáticamente.',
      'conflict':'La comunidad principal ya está vinculada a otro grupo o hay un conflicto de configuración. No se reemplazará.',
      'invalid':'La configuración de la comunidad principal requiere revisión. No se reemplazará.',
    }[result]||'No se pudo comprobar este grupo.';
  }
  async function registrationStatus(ctx){
    try{
      if(db.getStaffAppGroupRegistrationStatus)return await db.getStaffAppGroupRegistrationStatus(ctx.chat.id);
      if(!db.getStaffAppGroups)return 'unavailable';
      const rows=await db.getStaffAppGroups(ctx.chat.id);
      return Array.isArray(rows)&&rows.some(g=>Number(g.chat_id)===ctx.chat.id&&g.tenant_id===null&&['group','supergroup'].includes(g.type))?'main':'unavailable';
    }catch{return 'unavailable';}
  }
  function reserveConfirmation(ctx){
    const now=clock();
    for(const [token,row] of confirmations)if(row.expiresAt<=now||row.userId===ctx.from.id)confirmations.delete(token);
    if(confirmations.size>=100)return null;
    const token=randomBytes(9).toString('base64url');
    const draft={token,userId:ctx.from.id,chatId:ctx.chat.id,type:ctx.chat.type,expiresAt:now+120_000,messageId:null};
    confirmations.set(token,draft);return draft;
  }
  function rememberPrivateFallback(ctx){
    fallbackIds.set(ctx.from.id,{chatId:ctx.chat.id,expiresAt:clock()+300_000});
    while(fallbackIds.size>100)fallbackIds.delete(fallbackIds.keys().next().value);
  }
  async function openPanel(ctx){
    if(!['private','group','supergroup'].includes(ctx.chat?.type))return;
    if(!await hasStaffAuthority(db,owners,ctx.from?.id))return ctx.reply('El panel está reservado al equipo autorizado de este bot.');
    if(!location)return ctx.reply('El panel todavía no tiene una dirección HTTPS configurada.');
    if(ctx.chat.type==='private'){
      const keyboard=new InlineKeyboard().webApp(label('Abrir panel'),location.url);
      const pending=fallbackIds.get(ctx.from.id);
      if(pending&&pending.expiresAt>clock()&&configuredOwner(ctx.from.id)){
        fallbackIds.delete(ctx.from.id);
        return ctx.reply('No se pudo vincular de forma automática la comunidad confirmada. Su ID para configuración privada del servidor es STAFF_APP_PRIMARY_GROUP_ID='+pending.chatId+'. No compartas este dato fuera del equipo autorizado. El registro de permisos sigue siendo necesario.',{reply_markup:keyboard});
      }
      if(pending)fallbackIds.delete(ctx.from.id);
      return ctx.reply('Abre tu panel privado. Telegram comprobará tus permisos en la única comunidad principal.',{reply_markup:keyboard});
    }
    const url=await privateLink(ctx),keyboard=new InlineKeyboard();
    const hint=url?'Usa el botón y pulsa Iniciar si Telegram lo solicita.':'Abre este bot en privado y escribe /panelapp.';
    if(url)keyboard.url(label('Panel en privado'),url);
    const reply=text=>url?ctx.reply(text+'\n\n'+hint,{reply_markup:keyboard}):ctx.reply(text+'\n\n'+hint);
    const rights=await currentGroupRights(ctx);
    if(rights!=='ok')return reply(diagnostic(rights));
    const linked=await primary();
    if(linked.status==='unset')return reply('Todavía no hay una comunidad principal vinculada. El propietario configurado debe ejecutar /registrargrupo dentro de Ventas Libres y confirmar.');
    if(linked.status!=='set')return reply(diagnostic(linked.status));
    if(linked.id!==ctx.chat.id)return reply('El panel administra exclusivamente otra comunidad principal. No se puede cambiar desde este comando.');
    const status=await registrationStatus(ctx);
    if(status==='main')return reply('Esta es la comunidad principal. Tus permisos actuales fueron comprobados.');
    if(status==='absent')return reply('La comunidad principal aún no figura en el registro. El propietario debe ejecutar /registrargrupo aquí.');
    return reply(diagnostic(status));
  }
  async function registerPrimary(ctx){
    if(!['group','supergroup'].includes(ctx.chat?.type))return ctx.reply('Ejecuta /registrargrupo dentro del grupo principal que quieres vincular.');
    if(!configuredOwner(ctx.from?.id)||!await hasStaffAuthority(db,owners,ctx.from.id))return ctx.reply('Solo un propietario configurado del bot puede vincular su comunidad principal.');
    const rights=await currentGroupRights(ctx,{selfDiagnostic:true});if(rights!=='ok')return ctx.reply(diagnostic(rights));
    const linked=await primary();
    if(['conflict','invalid'].includes(linked.status)||linked.status==='set'&&linked.id!==ctx.chat.id)return ctx.reply(diagnostic('conflict'));
    const status=await registrationStatus(ctx);
    if(['foreign','legacy'].includes(status))return ctx.reply(diagnostic(status));
    if(linked.status==='set'&&status==='main')return ctx.reply('Esta ya es la única comunidad principal. Abre el panel con /panelapp.');
    const draft=reserveConfirmation(ctx);
    if(!draft)return ctx.reply('Espera unos segundos antes de solicitar el alta de este grupo.');
    const keyboard=new InlineKeyboard().text(label('Vincular grupo'),'staffapp_register:'+draft.token);
    try{
      const title=String(ctx.chat.title||'Comunidad').slice(0,100);
      const sent=await ctx.reply('¿Vincular «'+title+'» como la ÚNICA comunidad principal de la Mini App? Debe ser el grupo Ventas Libres que deseas administrar. No se reemplazará ninguna comunidad existente ni se modificarán permisos. Si la base no permite guardar el vínculo, podrás consultar el ID en privado.',{reply_markup:keyboard});
      if(Number.isSafeInteger(sent?.message_id)&&sent.message_id>0)draft.messageId=sent.message_id;else confirmations.delete(draft.token);
      return sent;
    }catch{confirmations.delete(draft.token);}
  }
  async function confirmRegistration(ctx){
    const token=ctx.match?.[1],draft=confirmations.get(token),msg=ctx.callbackQuery?.message;
    if(!draft||draft.expiresAt<=clock()||!draft.messageId||draft.userId!==ctx.from?.id||draft.chatId!==ctx.chat?.id||draft.chatId!==msg?.chat?.id||draft.messageId!==msg?.message_id||draft.type!==ctx.chat?.type)return ctx.answerCallbackQuery({text:'Esta autorización no te pertenece o ya venció.',show_alert:true});
    confirmations.delete(token);
    if(!configuredOwner(ctx.from.id)||!await hasStaffAuthority(db,owners,ctx.from.id))return ctx.answerCallbackQuery({text:'Solo un propietario configurado puede autorizar el alta.',show_alert:true});
    const rights=await currentGroupRights(ctx,{selfDiagnostic:true});
    if(rights!=='ok')return ctx.answerCallbackQuery({text:diagnostic(rights),show_alert:true});
    let linked=await primary(),status=await registrationStatus(ctx);
    if(['conflict','invalid'].includes(linked.status)||linked.status==='set'&&linked.id!==ctx.chat.id)return ctx.answerCallbackQuery({text:diagnostic('conflict'),show_alert:true});
    if(['foreign','legacy'].includes(status))return ctx.answerCallbackQuery({text:diagnostic(status),show_alert:true});
    if(linked.status==='unset'&&['absent','main'].includes(status)){
      try{if(db.bindStaffAppPrimaryGroupIfUnset)await db.bindStaffAppPrimaryGroupIfUnset(ctx.chat.id);}catch{}
      linked=await primary();
    }
    if(['conflict','invalid'].includes(linked.status)||linked.status==='set'&&linked.id!==ctx.chat.id)return ctx.answerCallbackQuery({text:diagnostic('conflict'),show_alert:true});
    // Do not insert a registry row unless the one primary binding is confirmed.
    if(linked.status!=='set'||status==='unavailable'){
      rememberPrivateFallback(ctx);
      return ctx.answerCallbackQuery({text:'No se pudo guardar de forma segura. Abre /panelapp en privado para consultar el ID autorizado y revisar la configuración.',show_alert:true});
    }
    if(status==='absent'){
      try{if(db.insertStaffAppGroupIfAbsent)await db.insertStaffAppGroupIfAbsent(ctx.chat.id,String(ctx.chat.title||'Comunidad'),ctx.chat.type);}catch{}
      status=await registrationStatus(ctx);
    }
    // Binding is atomic; registry insertion is a separate fail-closed step and does not overwrite.
    const confirmed=await primary();
    if(confirmed.status==='set'&&confirmed.id===ctx.chat.id&&status==='main')return ctx.answerCallbackQuery({text:'Grupo principal vinculado. Abre /panelapp en privado y actualiza la lista.',show_alert:true});
    rememberPrivateFallback(ctx);
    return ctx.answerCallbackQuery({text:'No se confirmó el registro de la comunidad. No se reemplazaron otros registros. Abre /panelapp en privado y solicita revisión.',show_alert:true});
  }
  bot.command('staffapp',openPanel);
  bot.command('panelapp',openPanel);
  bot.command('registrargrupo',registerPrimary);
  bot.command('start',async(ctx,next)=>{
    if(String(ctx.match||'').trim()!=='panelapp')return next();
    return openPanel(ctx);
  });
  bot.callbackQuery(/^staffapp_register:([\w-]{12})$/,confirmRegistration);
}
module.exports={register};
