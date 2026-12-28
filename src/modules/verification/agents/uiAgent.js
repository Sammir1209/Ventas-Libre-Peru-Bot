const { InlineKeyboard } = require('grammy');
const { escapeHtml } = require('../../../utils/formatting');
const { heading, sectionTitle, buttonLabel, DECORATION } = require('../../../utils/communityStyle');

function displayName(user) {
  return escapeHtml(user?.first_name || user?.username || 'nuevo miembro');
}
function validFolderLink(url) {
  return typeof url === 'string' && /^https:\/\/t\.me\/addlist\/[A-Za-z0-9_-]+\/?$/.test(url) ? url : null;
}
class UIAgent {
  static validFolderLink(url) { return validFolderLink(url); }
  static renderWelcomeMessage(user, communityName = 'Ventas Libres Perú', chats = null) {
    const list = Array.isArray(chats) ? chats : null;
    return [
      '✦ ' + heading('Te damos la bienvenida', { decoration: DECORATION.sansBoldItalic }),
      '━━━━━━━━━━━━━━━━━━',
      `Hola, <b>${displayName(user)}</b>.`,
      `Estás entrando a <b>${escapeHtml(communityName)}</b>.`,
      '',
      '1 · ' + sectionTitle('Completa tu ingreso', { decoration: DECORATION.smallCaps }),
      ...(list === null ? ['No pudimos mostrar la lista en este momento. Reintenta o pide ayuda a un administrador.'] : list.length ? list.map((chat, i) => `${i + 1}. ${escapeHtml(chat.title)}`) : ['No hay comunidades adicionales requeridas.']),
      '',
      '2 · ' + sectionTitle('Confirma la membresía', { decoration: DECORATION.smallCaps }),
      'Cuando hayas terminado, pulsa «Ya me uní».',
      '',
      '<i>La comprobación se hará únicamente sobre las comunidades configuradas por la administración.</i>',
    ].join('\n');
  }
  static renderWelcomeKeyboard(userId, chats = null, folderLink = null) {
    const kb = new InlineKeyboard();
    const folder = validFolderLink(folderLink);
    if (folder) kb.url(buttonLabel('📁 Carpeta de grupos', { decoration: DECORATION.sansBold }), folder).row();
    for (const chat of Array.isArray(chats) ? chats : []) {
      if (chat.url) kb.url(String(chat.title).slice(0, 55), chat.url).row();
    }
    return kb.text(buttonLabel('✓ Ya me uní', { decoration: DECORATION.sansBold }), `verify:${userId}`).success();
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
