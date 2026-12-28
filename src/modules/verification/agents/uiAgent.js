const { InlineKeyboard } = require('grammy');
const { escapeHtml } = require('../../../utils/formatting');
const { heading, sectionTitle, buttonLabel, DECORATION } = require('../../../utils/communityStyle');

function displayName(user) {
  return escapeHtml(user?.first_name || user?.username || 'nuevo miembro');
}
function validFolderLink(url) {
  return typeof url === 'string' && /^https:\/\/t\.me\/addlist\/[A-Za-z0-9_-]+\/?$/.test(url) ? url : null;
}
function validJoinLink(url) {
  return typeof url==='string'&&/^https:\/\/t\.me\/(?:\+[\w-]+|joinchat\/[\w-]+|[a-zA-Z][a-zA-Z0-9_]{3,31})\/?$/.test(url)?url:null;
}
const label=value=>buttonLabel(value,{decoration:DECORATION.sansBold});
function requirementsText(chats,folderLink) {
  const list=Array.isArray(chats)?chats:null;
  if(validFolderLink(folderLink)){
    if(list===null)return ['Abre la carpeta oficial. Si no se puede comprobar la membresía, consulta al equipo.'];
    if(!list.length)return ['No hay comunidades adicionales requeridas.'];
    return [`Completa el ingreso mediante la carpeta oficial. Comunidades por comprobar: <b>${list.length}</b>.`];
  }
  if(list===null)return ['La lista no está disponible en este momento. Reintenta o consulta al equipo.'];
  if(!list.length)return ['No hay comunidades adicionales requeridas.'];
  return list.map((chat,i)=>`${i+1}. ${escapeHtml(chat.title)}`);
}
async function answerVerificationInfo(ctx,answer=(current,opts)=>current.answerCallbackQuery(opts)){
  const userId=Number(ctx?.match?.[1]);
  if(!Number.isSafeInteger(userId)||userId<=0||userId!==ctx.from?.id){
    return answer(ctx,{text:'Este botón pertenece a otro miembro.',show_alert:true});
  }
  // Neutral, private callback alert only; no database, permissions or membership changes.
  return answer(ctx,{text:'Abre los enlaces oficiales y vuelve al aviso de tu grupo. Al pulsar VERIFICAR, el bot comprueba la membresía configurada; la carpeta por sí sola no confirma el acceso.',show_alert:true});
}
class UIAgent {
  static validFolderLink(url) { return validFolderLink(url); }
  static answerVerificationInfo(ctx,answer) { return answerVerificationInfo(ctx,answer); }
  static renderWelcomeMessage(user, communityName = 'Ventas Libres Perú', chats = null, folderLink = null) {
    return [
      '✦ ' + heading('Verificación de ingreso', { decoration: DECORATION.sansBoldItalic }),
      '━━━━━━━━━━━━━━━━━━',
      `Hola, <b>${displayName(user)}</b>.`,
      `Completa tu ingreso a <b>${escapeHtml(communityName)}</b>.`,
      '',
      ...requirementsText(chats,folderLink),
      '',
      'Cuando termines, pulsa <b>VERIFICAR</b>.',
      '<i>La comprobación se realiza únicamente sobre las comunidades configuradas por la administración.</i>',
    ].join('\n');
  }
  static renderRequiredChannelsMessage(chats=null,folderLink=null) {
    return [
      '✦ ' + heading('Verificación de membresía',{decoration:DECORATION.sansBoldItalic}),
      '━━━━━━━━━━━━━━━━━━',
      '',
      ...requirementsText(chats,folderLink),
      '',
      'Vuelve al aviso de ingreso de tu grupo para confirmar la membresía.',
    ].join('\n');
  }
  static renderWelcomeKeyboard(userId, chats = null, folderLink = null, {verifyCallback=`verify:${userId}`}={}) {
    const kb = new InlineKeyboard();
    const folder = validFolderLink(folderLink), infoData=`verify_info:${userId}`;
    if (folder) {
      // A valid configured folder is the only join shortcut. Actual membership
      // checks still use the full configured chat list, never this button.
      kb.url(label('UNIRSE'), folder).text(label('INFO'), infoData).row();
    } else {
      for (const chat of Array.isArray(chats) ? chats : []) {
        const url=validJoinLink(chat.url);
        if (url) kb.url(String(chat.title||'Comunidad').slice(0,55),url).row();
      }
      kb.text(label('INFO'),infoData).row();
    }
    return kb.text(label('VERIFICAR'),verifyCallback).success();
  }
  static renderSuccessMessage(user, communityName = 'Ventas Libres Perú') {
    const name = displayName(user);
    const mention = user?.id ? `<a href="tg://user?id=${Number(user.id)}">${name}</a>` : name;
    return [
      '✦ ' + heading('Bienvenida completada', { decoration: DECORATION.sansBoldItalic }),
      '━━━━━━━━━━━━━━━━━━',
      `¡Qué gusto tenerte aquí, ${mention}!`,
      `Tu membresía en <b>${escapeHtml(communityName)}</b> fue verificada.`,
      '',
      sectionTitle('Tu comunidad', { decoration: DECORATION.smallCaps }),
      'Participa con respeto y trata bien a los demás.',
      'Consulta las normas con /rules antes de empezar.',
      '',
      '¡Que tengas una excelente estancia! ✨',
    ].join('\n');
  }
}
module.exports = UIAgent;
