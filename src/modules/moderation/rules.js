const db=require('../../database/postgres');
const presentation=require('../community/runtime');
const {escapeHtml}=require('../../utils/formatting');
const {heading,sectionTitle,DECORATION}=require('../../utils/communityStyle');
const RULE_SECTIONS=[
  ['01 · Convivencia','Participa con respeto. Evita insultos, acoso, discriminación y provocaciones.'],
  ['02 · Publicaciones','Mantén los mensajes relacionados con el grupo. No envíes spam, publicidad no autorizada ni enlaces engañosos.'],
  ['03 · Compraventa responsable','Ofrece únicamente productos y servicios permitidos que estés autorizado a vender. No compartas ni comercialices contraseñas, credenciales o sesiones de terceros.'],
  ['04 · Seguridad y privacidad','Protege tus datos personales. No publiques información privada de otras personas ni envíes dinero ante una oferta sospechosa.'],
  ['05 · Reportes y ayuda','Comunica las incidencias al equipo administrador por los canales autorizados. Aporta información pertinente sin difundir datos privados ni señalar públicamente a otros.'],
  ['06 · Moderación','Respeta las indicaciones del staff. Las incidencias se revisan según su gravedad; puedes solicitar una revisión si consideras injusta una medida.'],
];
const DEFAULT_RULES=RULE_SECTIONS.map(([label,body])=>label+'\n'+body).join('\n\n');
function renderRules(title,rules){
  const body=rules===DEFAULT_RULES
    ? RULE_SECTIONS.map(([label,content])=>sectionTitle(label,{decoration:DECORATION.sansBold})+'\n'+escapeHtml(content)).join('\n\n')
    : escapeHtml(rules);
  return ['📖 '+heading('Reglamento de la comunidad',{decoration:DECORATION.sansBoldItalic}),
    '<b>'+title+'</b>', '━━━━━━━━━━━━━━━━━━',
    'Lee estas normas antes de participar. Así cuidamos una convivencia segura y ordenada.',
    '',body,'','<i>Gracias por formar parte de nuestra comunidad.</i>'].join('\n');
}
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
      await ctx.reply(renderRules(title,rules),{parse_mode:'HTML'});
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
