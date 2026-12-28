const db=require('../../database/postgres');
const presentation=require('../community/runtime');
const {escapeHtml}=require('../../utils/formatting');
const DEFAULT_RULES=[
 '1. Trata a las demás personas con respeto.',
 '2. Evita el spam y la publicidad no autorizada.',
 '3. No compartas datos privados, contenido ilegal ni material engañoso.',
 '4. Consulta al equipo administrador si necesitas ayuda o deseas reportar un problema.',
].join('\n\n');
async function getGroupRules(chatId,tenantId=null){
  const settings=await presentation.get(chatId,tenantId);
  if(typeof settings.rulesText==='string')return settings.rulesText||DEFAULT_RULES;
  // Existing administrator-supplied rules remain readable, as plain text only.
  try{const legacy=await db.getSetting(`rules_${chatId}`,tenantId);if(typeof legacy==='string'&&legacy.trim())return legacy.slice(0,2600);}catch{}
  return DEFAULT_RULES;
}
function register(bot){
  bot.command(['reglas','rules','normas'],async ctx=>{
    try{
      const isGroup=['group','supergroup'].includes(ctx.chat?.type);
      if(isGroup&&!await presentation.registered(ctx,ctx.chat.id))return;
      const title=isGroup?escapeHtml(ctx.chat.title||'Comunidad'):'Comunidad';
      const rules=isGroup?await getGroupRules(ctx.chat.id,ctx.tenant?.id||null):DEFAULT_RULES;
      await ctx.reply(`📖 <b>Normas de ${title}</b>\n━━━━━━━━━━━━━━━━━━\n\n${escapeHtml(rules)}\n\n<i>Participa con respeto y ayuda a cuidar esta comunidad.</i>`,{parse_mode:'HTML'});
    }catch{ await ctx.reply('No se pudieron consultar las normas. Intenta más tarde.'); }
  });
  bot.command(['setreglas','setrules'],async ctx=>{
    if(!['group','supergroup'].includes(ctx.chat?.type))return;
    try{
      if(!await presentation.canAdminister(ctx))return ctx.reply('Solo los administradores de esta comunidad registrada pueden editar sus normas.');
      const replied=ctx.message?.reply_to_message;
      const newRules=String(ctx.match||replied?.text||replied?.caption||'').trim();
      if(!newRules)return ctx.reply('Uso: /setrules TEXTO o responde a un mensaje con /setrules.');
      await presentation.update(ctx,ctx.chat.id,{rulesText:newRules});
      await ctx.reply('Normas guardadas. Los miembros pueden abrirlas con /rules.');
    }catch(err){await ctx.reply('No se pudieron guardar las normas. Usa un texto de hasta 2600 caracteres.');}
  });
  bot.command(['clearreglas','delrules','resetreglas'],async ctx=>{
    if(!['group','supergroup'].includes(ctx.chat?.type))return;
    try{await presentation.update(ctx,ctx.chat.id,{rulesText:''});await ctx.reply('Se restablecieron las normas generales.');}
    catch{await ctx.reply('No se pudieron restablecer las normas. Comprueba tus permisos.');}
  });
}
module.exports={register,getGroupRules};
