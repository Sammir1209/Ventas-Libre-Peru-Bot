'use strict';

const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { InputFile } = require('grammy');
const { heading, buttonLabel, DECORATION } = require('../../utils/communityStyle');

const THEMES = Object.freeze({
  year: Object.freeze({ title: 'Año Nuevo 2027', file: 'VLP-Ano-Nuevo-2027.png' }),
  classic: Object.freeze({ title: 'Identidad clásica 2027', file: 'VLP-Identidad-2027.png' }),
});
const ASSETS = path.join(__dirname, '..', '..', 'assets', 'branding');
const TTL_MS = 5 * 60 * 1000;
const MAX_PENDING = 200;

function explicitOwnerIds(ctx) {
  // A tenant must never inherit the global bot's owners. For the main bot,
  // require explicitly configured OWNER_IDS, not fallback/developer identities.
  if (ctx.tenant) return Array.isArray(ctx.tenant.owner_ids) ? ctx.tenant.owner_ids : [];
  try {
    const ids = JSON.parse(process.env.OWNER_IDS || '[]');
    return Array.isArray(ids) ? ids : [];
  } catch { return []; }
}

function canChangeInfo(member) {
  return member?.status === 'creator' ||
    (member?.status === 'administrator' && member.can_change_info === true);
}

async function authorize(ctx, target) {
  if (!ctx.from?.id || ctx.from.is_bot || !ctx.chat?.id) return false;
  if (target === 'bot') {
    return ctx.chat.type === 'private' && ctx.chat.id === ctx.from.id &&
      explicitOwnerIds(ctx).some(id => String(id) === String(ctx.from.id));
  }
  if (target !== 'group' || !['group', 'supergroup'].includes(ctx.chat.type) || !ctx.me?.id) return false;
  try {
    // getChatMember is guaranteed for other users only when the bot is admin.
    const bot = await ctx.api.getChatMember(ctx.chat.id, ctx.me.id);
    if (!canChangeInfo(bot)) return false;
    const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id);
    return canChangeInfo(member);
  } catch {
    // Missing rights, timeout, or unavailable membership must fail closed.
    return false;
  }
}

const keyboard = (...rows) => ({ inline_keyboard: rows });
const button = (text, nonce, action) => ({ text: buttonLabel(text, { decoration: DECORATION.sansBold }), callback_data: `vlpbrand:${nonce}:${action}` });
const inputFile = theme => new InputFile(path.join(ASSETS, THEMES[theme].file));

function register(bot) {
  // Per-bot state (main and tenant bots do not share callbacks).
  // State is deliberately ephemeral: restart/timeout requires a new /logo.
  const sessions = new Map();
  const scopes = new Map();
  const scopeFor = ctx => `${ctx.chat?.id}:${ctx.from?.id}`;

  function forget(nonce) {
    const session = sessions.get(nonce);
    if (!session) return;
    sessions.delete(nonce);
    if (scopes.get(session.scope) === nonce) scopes.delete(session.scope);
  }

  function prune() {
    const now = Date.now();
    for (const [nonce, session] of sessions) if (session.expires <= now) forget(nonce);
  }

  async function answer(ctx, text, alert = false) {
    try { await ctx.answerCallbackQuery({ text, show_alert: alert }); } catch {}
  }

  async function removeButtons(ctx) {
    // Edit only the exact menu/preview bound to this verified session.
    try { await ctx.editMessageReplyMarkup({ reply_markup: keyboard() }); } catch {}
  }

  bot.command(['logo', 'identidad'], async ctx => {
    const target = ctx.chat?.type === 'private' ? 'bot' : 'group';
    if (!await authorize(ctx, target)) {
      return ctx.reply(target === 'bot'
        ? '🔒 La foto del bot solo se cambia desde su chat privado por un propietario autorizado.'
        : '🔒 Para cambiar la foto del grupo, tanto tú como el bot deben ser administradores con permiso para cambiar la información del grupo.');
    }
    if (target === 'bot' && typeof ctx.api.setMyProfilePhoto !== 'function') {
      return ctx.reply('La versión de Telegram/grammY no permite cambiar la foto del bot aquí. Usa BotFather → /setuserpic.');
    }
    prune();
    const scope = scopeFor(ctx);
    const previous = scopes.get(scope);
    if (previous) forget(previous);
    // Bound memory use even if menus are abandoned.
    while (sessions.size >= MAX_PENDING) forget(sessions.keys().next().value);
    const nonce = randomBytes(12).toString('base64url');
    const session = {
      scope, target, userId: ctx.from.id, chatId: ctx.chat.id,
      stage: 'opening', expires: Date.now() + TTL_MS, messageId: null,
    };
    sessions.set(nonce, session);
    scopes.set(scope, nonce);
    try {
      const msg = await ctx.reply(
        '🎨 ' + heading('Identidad visual', { decoration: DECORATION.sansBoldItalic }) + '\n<i>Ventas Libre Perú</i>\n\n' +
        (target === 'group' ? 'Destino: foto de este grupo.' : 'Destino: foto de perfil de este bot.') +
        '\nElige un diseño para ver la vista previa. Nada cambiará hasta que confirmes.',
        { parse_mode: 'HTML', reply_markup: keyboard(
          [button('🎆  Año Nuevo 2027', nonce, 'year')],
          [button('🛒  Identidad clásica', nonce, 'classic')],
          [button('Cancelar', nonce, 'cancel')],
        ) },
      );
      if (sessions.get(nonce) !== session) return;
      session.messageId = msg.message_id;
      session.stage = 'select';
    } catch {
      forget(nonce);
      await ctx.reply('No pude abrir el selector de logos. Intenta /logo de nuevo.').catch(() => {});
    }
  });

  bot.callbackQuery(/^vlpbrand:([A-Za-z0-9_-]{16}):(year|classic|confirm|cancel)$/, async ctx => {
    prune();
    const [, nonce, action] = ctx.match;
    const session = sessions.get(nonce);
    if (!session || session.userId !== ctx.from?.id || session.chatId !== ctx.chat?.id ||
        session.messageId !== ctx.callbackQuery.message?.message_id ||
        scopes.get(session.scope) !== nonce || !['select', 'preview'].includes(session.stage)) {
      return answer(ctx, 'Esta opción no te pertenece o caducó. Usa /logo.', true);
    }
    if (action === 'cancel') {
      forget(nonce);
      await answer(ctx, 'Cambio cancelado.');
      await removeButtons(ctx);
      return;
    }
    if (session.stage === 'select' && Object.hasOwn(THEMES, action)) {
      // Lock synchronously before any network await; repeated taps cannot create
      // extra previews or race with confirmation.
      session.stage = 'checking';
      if (!await authorize(ctx, session.target) || sessions.get(nonce) !== session) {
        forget(nonce);
        return answer(ctx, 'Ya no se puede verificar tu permiso. Usa /logo.', true);
      }
      await answer(ctx, 'Abriendo vista previa…');
      await removeButtons(ctx);
      try {
        const preview = await ctx.replyWithPhoto(inputFile(action), {
          caption: `<b>${THEMES[action].title}</b>\n\nDestino: ${session.target === 'group' ? 'este grupo' : 'este bot'}.\nEsta imagen se aplicará solo al confirmar.\nLa autorización vence en 5 minutos.`,
          parse_mode: 'HTML',
          reply_markup: keyboard(
            [button('✅ Confirmar cambio', nonce, 'confirm')],
            [button('Cancelar', nonce, 'cancel')],
          ),
        });
        if (sessions.get(nonce) !== session) return;
        session.theme = action;
        session.messageId = preview.message_id;
        session.stage = 'preview';
        session.expires = Date.now() + TTL_MS;
      } catch {
        forget(nonce);
        await ctx.reply('No pude mostrar la vista previa. No se cambió ninguna foto; intenta /logo.').catch(() => {});
      }
      return;
    }
    if (session.stage !== 'preview' || action !== 'confirm') {
      return answer(ctx, 'Elige un diseño antes de confirmar.', true);
    }
    // Consume the exact confirmation before awaiting any remote operations:
    // replayed callbacks and concurrent duplicate taps cannot perform updates.
    forget(nonce);
    if (!await authorize(ctx, session.target)) {
      await answer(ctx, 'No pude verificar tus permisos actuales.', true);
      await removeButtons(ctx);
      return;
    }
    if (session.target === 'bot' && typeof ctx.api.setMyProfilePhoto !== 'function') {
      await answer(ctx, 'Esta versión no admite el cambio de foto.', true);
      await removeButtons(ctx);
      return ctx.reply('Para actualizar la foto del bot, usa BotFather → /setuserpic.');
    }
    await answer(ctx, 'Aplicando el diseño elegido…');
    await removeButtons(ctx);
    try {
      let changed;
      if (session.target === 'group') {
        changed = await ctx.api.setChatPhoto(session.chatId, inputFile(session.theme));
      } else {
        changed = await ctx.api.setMyProfilePhoto({ type: 'static', photo: inputFile(session.theme) });
      }
      if (changed !== true) throw new Error('Telegram did not confirm');
    } catch {
      // Do not report false success nor echo potentially sensitive API errors.
      await ctx.reply('⚠️ Telegram no confirmó el cambio de foto. Revisa el perfil antes de intentarlo nuevamente con /logo.').catch(() => {});
      return;
    }
    await ctx.reply(`✅ Foto ${session.target === 'group' ? 'del grupo' : 'del bot'} actualizada: ${THEMES[session.theme].title}.`).catch(() => {});
  });
}

module.exports = { register };
