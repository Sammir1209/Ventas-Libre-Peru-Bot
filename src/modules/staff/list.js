'use strict';

const { InlineKeyboard } = require('grammy');
const { communityCard, buttonLabel, DECORATION } = require('../../utils/communityStyle');

/**
 * Community orientation only. No directory queries, personal identifiers,
 * reputation scores, external profile lookups or transactional claims.
 */
function renderStaffOrientation(communityName = 'Ventas Libres Perú') {
  const community = typeof communityName === 'string'
    ? Array.from(communityName).slice(0, 100).join('').trim()
    : '';
  return communityCard({
    title: '✦ Staff oficial',
    titleDecoration: DECORATION.sansBold,
    intro: community || 'Ventas Libres Perú',
    sections: [
      {
        title: 'ADMINISTRACIÓN',
        decoration: DECORATION.smallCaps,
        body: 'Para consultar quién administra este grupo, abre la información del grupo en Telegram y revisa sus administradores.',
      },
      {
        title: 'ORIENTACIÓN COMUNITARIA',
        decoration: DECORATION.smallCaps,
        items: [
          'Consulta las normas con /rules.',
          'Si necesitas ayuda sobre convivencia o funcionamiento del grupo, contacta con su administración desde Telegram.',
        ],
      },
      {
        title: 'RECOMENDACIÓN',
        decoration: DECORATION.smallCaps,
        body: 'No compartas contraseñas, códigos de acceso ni información privada.',
      },
    ],
    footer: 'Comprueba los permisos visibles en Telegram antes de confiar en una cuenta que dice representar al equipo.',
  });
}

function register(bot) {
  bot.command('staff', async (ctx) => {
    try {
      const keyboard = new InlineKeyboard()
        .text(buttonLabel('Cerrar', { decoration: DECORATION.sansBold }), 'staff_close').danger();
      await ctx.reply(renderStaffOrientation(ctx.tenant?.community_name), {
        parse_mode: 'HTML',
        reply_markup: keyboard,
        link_preview_options: { is_disabled: true },
      });
    } catch {
      await ctx.reply('No se pudo mostrar la orientación del staff. Reintenta más tarde.');
    }
  });

  // Keep the existing close callback and its routing unchanged.
  bot.callbackQuery('staff_close', async (ctx) => {
    try {
      await ctx.answerCallbackQuery();
      await ctx.deleteMessage().catch(() => {});
    } catch {}
  });
}

module.exports = { register, renderStaffOrientation };
