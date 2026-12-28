// Configurable community greetings. No membership enforcement or moderation sanctions.
const { randomInt, randomBytes } = require('node:crypto');
const { InlineKeyboard } = require('grammy');
const { escapeHtml } = require('../../utils/formatting');
const DEFAULTS = Object.freeze({
  welcomeMode:'verified', farewell:false, welcomeText:'', farewellText:'',
  rulesText:null, challenge:false, autoDelete:0,
});
const TEXT_LIMITS={welcomeText:1200,farewellText:1200,rulesText:2600};
const VALID_MODES=['verified','all','off'];
const DELETE_OPTIONS=[0,30,60,300];
const scope=(tenantId,chatId)=>'community_presentation_v1:'+String(tenantId||'global')+':'+String(chatId);
const plain=value=>String(value??'').replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g,'').trim();
function normalize(raw={}) {
  const out={...DEFAULTS};
  if(VALID_MODES.includes(raw.welcomeMode))out.welcomeMode=raw.welcomeMode;
  if(typeof raw.farewell==='boolean')out.farewell=raw.farewell;
  if(typeof raw.challenge==='boolean')out.challenge=raw.challenge;
  if(DELETE_OPTIONS.includes(raw.autoDelete))out.autoDelete=raw.autoDelete;
  for(const [key,limit] of Object.entries(TEXT_LIMITS))if(typeof raw[key]==='string')out[key]=plain(raw[key]).slice(0,limit);
  return out;
}
function template(value,user,chat) {
  const name=plain(user?.first_name||user?.username||'Miembro').slice(0,100);
  const community=plain(chat?.title||'la comunidad').slice(0,100);
  return escapeHtml(Array.from(value.replace(/\{name\}/g,()=>name).replace(/\{group\}/g,()=>community)).slice(0,1800).join(''));
}
function createCommunityPresentation({db,now=Date.now,setTimer=setTimeout}) {
  const recent=new Map(),challenges=new Map(),active=new Set();
  function remember(map,key,value,cap=1000){map.delete(key);map.set(key,value);while(map.size>cap)map.delete(map.keys().next().value);}
  async function get(chatId,tenantId=null) {
    const saved=await db.getSetting(scope(tenantId,chatId),tenantId);
    if(saved==null||saved==='')return {...DEFAULTS};
    return normalize(typeof saved==='string'?JSON.parse(saved):saved);
  }
  async function registered(ctx,chatId) {
    try {
      if (!['group','supergroup'].includes(ctx.chat?.type) && ctx.chat?.type!=='private')return false;
      if(!Number.isSafeInteger(chatId)||chatId>=0||!ctx.me?.id)return false;
      if(ctx.chat?.type!=='private'&&ctx.chat?.id!==chatId)return false;
      const tenant=ctx.tenant?.id||null;
      const groups=await db.getAllGroups(tenant);
      if(!Array.isArray(groups)||!groups.some(g=>Number(g.chat_id)===chatId&&g.type!=='channel'&&(g.tenant_id==null?tenant==null:String(g.tenant_id)===String(tenant))))return false;
      return ['administrator','creator'].includes((await ctx.api.getChatMember(chatId,ctx.me.id))?.status);
    } catch{return false;}
  }
  async function canAdminister(ctx,chatId=ctx.chat?.id) {
    try {
      return !!ctx.from?.id&&await registered(ctx,chatId)&&['administrator','creator'].includes((await ctx.api.getChatMember(chatId,ctx.from.id))?.status);
    }catch{return false;}
  }
  async function update(ctx,chatId,patch) {
    if(!await canAdminister(ctx,chatId))throw Error('Solo administradores de esta comunidad registrada.');
    const tenant=ctx.tenant?.id||null,key=scope(tenant,chatId),writeLock=String(tenant||'global');
    if(active.has(writeLock))throw Error('Ya se está guardando otro ajuste. Reintenta.');
    active.add(writeLock);
    try {
      for(const [field,value] of Object.entries(patch)){
        if(!(field in DEFAULTS))throw Error('Ajuste desconocido.');
        if(TEXT_LIMITS[field]&&typeof value==='string'&&plain(value).length>TEXT_LIMITS[field])throw Error('Texto demasiado largo.');
        if(TEXT_LIMITS[field]&&typeof value!=='string'&&!(field==='rulesText'&&value===null))throw Error('Texto no válido.');
        if(field==='welcomeMode'&&!VALID_MODES.includes(value))throw Error('Modo no válido.');
        if(field==='autoDelete'&&!DELETE_OPTIONS.includes(value))throw Error('Tiempo no válido.');
        if(['farewell','challenge'].includes(field)&&typeof value!=='boolean')throw Error('Opción no válida.');
      }
      const updated=normalize({...await get(chatId,tenant),...patch});
      // The explicit tenant scope remains in the key even with the legacy settings backend.
      if(tenant&&db.getSubBotById&&!await db.getSubBotById(tenant))throw Error('Comunidad no disponible.');
      await db.setSetting(key,JSON.stringify(updated),tenant);
      return updated;
    }finally{active.delete(writeLock);}
  }
  function render(settings,user,chat,phase='join') {
    const custom=phase==='farewell'?settings.farewellText:settings.welcomeText;
    if(custom)return template(custom,user,chat);
    if(phase==='farewell')return `👋 <b>Hasta pronto, ${escapeHtml(plain(user?.first_name||'miembro').slice(0,100))}.</b> Gracias por haber formado parte de la comunidad.`;
    const intro=phase==='verified'?'Bienvenida completada':'¡Te damos la bienvenida!';
    const name=escapeHtml(plain(user?.first_name||'miembro').slice(0,100));
    const title=escapeHtml(plain(chat?.title||'la comunidad').slice(0,100));
    return [`✦ <b>${intro}</b>`,'━━━━━━━━━━━━━━━━━━',`Hola, <b>${name}</b>.`,`Qué gusto tenerte en <b>${title}</b>.`,phase==='verified'?'Tu membresía fue comprobada.':'Disfruta y participa con respeto.','Consulta /rules para conocer las normas.','¡Que tengas una excelente estancia! ✨'].join('\n');
  }
  async function send(ctx,user,phase) {
    if(!user?.id||user.is_bot||!['join','verified','farewell'].includes(phase))return false;
    const chat=ctx.chat,chatId=chat?.id;
    if(!['group','supergroup'].includes(chat?.type))return false;
    const tenant=ctx.tenant?.id||null;
    const key=scope(tenant,chatId)+':'+user.id+':'+(phase==='farewell'?'leave':'welcome');
    // One in-process reservation prevents duplicate service/member updates from posting twice.
    if((recent.get(key)||0)>now())return false;
    remember(recent,key,now()+30_000);
    try{
      const settings=await get(chatId,tenant);
      if(phase==='farewell'&&!settings.farewell)return false;
      if(phase==='join'&&settings.welcomeMode!=='all'){recent.delete(key);return false;}
      if(phase==='verified'&&settings.welcomeMode==='off')return false;
      if(!await registered(ctx,chatId))return false;
      let text=render(settings,user,chat,phase),keyboard,challenge;
      if(phase!=='farewell'&&settings.challenge){
        const token=randomBytes(9).toString('base64url'),answer=randomInt(1,4);
        text+='\n\n<b>Reto opcional de bienvenida</b>\nPulsa el número '+answer+' si deseas participar. No afecta tus permisos.';
        keyboard=new InlineKeyboard();
        for(let i=1;i<=3;i++)keyboard.text(String(i),'cp_ack:'+token+':'+i);
        challenge={token,answer,owner:user.id,chatId,tenant,expires:now()+Math.min(120,settings.autoDelete||120)*1000};
      }
      const posted=await ctx.api.sendMessage(chatId,text,{parse_mode:'HTML',...(keyboard?{reply_markup:keyboard}:{})});
      if(!posted?.message_id)return false;
      if(challenge)remember(challenges,challenge.token,{...challenge,messageId:posted.message_id});
      if(phase!=='farewell'&&settings.autoDelete){
        const timer=setTimer(()=>ctx.api.deleteMessage(chatId,posted.message_id).catch(()=>{}),settings.autoDelete*1000);
        timer?.unref?.();
      }
      return true;
    }catch{return false;}
  }
  async function acknowledge(ctx) {
    const [,token,selected]=Array.isArray(ctx.match)?ctx.match:[];
    const entry=challenges.get(token);
    const msg=ctx.callbackQuery?.message;
    if(!entry||entry.expires<=now()||entry.owner!==ctx.from?.id||entry.chatId!==ctx.chat?.id||entry.chatId!==msg?.chat?.id||entry.messageId!==msg?.message_id||entry.tenant!==(ctx.tenant?.id||null)){
      return ctx.answerCallbackQuery({text:'Este reto no te pertenece o ya terminó. No afecta tu ingreso.',show_alert:true});
    }
    if(Number(selected)!==entry.answer)return ctx.answerCallbackQuery({text:'Intenta otra opción si deseas. No hay sanción.'});
    challenges.delete(token);
    await ctx.answerCallbackQuery({text:'¡Gracias por participar!'});
    if(ctx.api.editMessageReplyMarkup)await ctx.api.editMessageReplyMarkup(entry.chatId,entry.messageId,{reply_markup:{inline_keyboard:[]}}).catch(()=>{});
  }
  function configSummary(settings){
    const labels={all:'Al ingresar o tras verificar',verified:'Solo ingreso verificado',off:'Desactivada'};
    return ['✦ <b>Bienvenida y despedida</b>','━━━━━━━━━━━━━━━━━━',`Bienvenida: <b>${labels[settings.welcomeMode]}</b>`,`Despedida voluntaria: <b>${settings.farewell?'Activa':'Inactiva'}</b>`,`Reto opcional: <b>${settings.challenge?'Activo':'Inactivo'}</b>`,`Retirar saludo: <b>${settings.autoDelete?settings.autoDelete+' s':'Nunca'}</b>`,'','Textos personalizados: /bienvenida texto … y /despedida texto …','Normas: /rules · Editar: /setrules','El reto no es una prueba de identidad ni restringe permisos.'].join('\n');
  }
  function register(bot){
    bot.command(['bienvenida','welcome'],async ctx=>{
      if(!['group','supergroup'].includes(ctx.chat?.type))return;
      const arg=String(ctx.match||'').trim();const [flag]=arg.split(/\s+/);
      try{const patch={}; if(['on','activar'].includes(flag))patch.welcomeMode='all';else if(['off','desactivar'].includes(flag))patch.welcomeMode='off';else if(['verificada','verified'].includes(flag))patch.welcomeMode='verified';else if(flag==='texto')patch.welcomeText=arg.slice(flag.length).trim();else if(flag==='reto'){const choice=arg.slice(flag.length).trim();if(!['on','off'].includes(choice))return ctx.reply('Uso: /bienvenida reto on/off.');patch.challenge=choice==='on';}else if(flag==='borrar')patch.autoDelete=Number(arg.slice(flag.length).trim());else return ctx.reply('Uso: /bienvenida on | off | verificada | texto TEXTO | reto on/off | borrar 0/30/60/300.');
      const settings=await update(ctx,ctx.chat.id,patch);return ctx.reply(configSummary(settings),{parse_mode:'HTML'});}catch{return ctx.reply('No se pudo guardar. Comprueba tus permisos y usa opciones válidas; los textos admiten hasta 1200 caracteres.');}
    });
    bot.command(['despedida','farewell'],async ctx=>{
      if(!['group','supergroup'].includes(ctx.chat?.type))return;
      const arg=String(ctx.match||'').trim();const [flag]=arg.split(/\s+/);
      try{const patch={};if(['on','activar'].includes(flag))patch.farewell=true;else if(['off','desactivar'].includes(flag))patch.farewell=false;else if(flag==='texto')patch.farewellText=arg.slice(flag.length).trim();else return ctx.reply('Uso: /despedida on | off | texto TEXTO.');
      const settings=await update(ctx,ctx.chat.id,patch);return ctx.reply(configSummary(settings),{parse_mode:'HTML'});}catch{return ctx.reply('No se pudo guardar. Comprueba tus permisos y usa opciones válidas; los textos admiten hasta 1200 caracteres.');}
    });
    bot.callbackQuery(/^cp_ack:([\w-]{12}):([123])$/,acknowledge);
  }
  return {get,update,registered,canAdminister,render,send,acknowledge,configSummary,register};
}
module.exports={DEFAULTS,scope,normalize,createCommunityPresentation};
