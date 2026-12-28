'use strict';

const { InputFile } = require('grammy');
const { renderSelfProfile, textSelfProfile } = require('./card');
const { getOwnAvatar } = require('./avatar');

function validUser(user) {
  return user?.is_bot === false && Number.isSafeInteger(user.id) && user.id > 0;
}

function ownPrivateChat(ctx) {
  return ctx?.chat?.type === 'private' && validUser(ctx?.from) && ctx.chat.id === ctx.from.id;
}

function currentGroup(ctx) {
  return ['group', 'supergroup'].includes(ctx?.chat?.type)
    && Number.isSafeInteger(ctx.chat.id) && ctx.chat.id < 0
    && ctx.message?.chat?.id === ctx.chat.id && !ctx.tenant;
}

function memberRole(member, expectedId) {
  if (!member || member.user?.id !== expectedId) return null;
  if (member.status === 'creator') return 'Propietario';
  if (member.status === 'administrator') return 'Administrador';
  if (member.status === 'member' || (member.status === 'restricted' && member.is_member === true)) return 'Miembro';
  return null;
}

// Resolve exactly the current group, never scan registered groups or user records.
// This registry is main-bot only. Do not use any fallback to a global list.
async function isRegisteredCommunity(chatId) {
  const config = require('../../config/env');
  const db = require('../../database/postgres');
  const excluded = [config.ESCROW_GROUP_ID, config.STAFF_CHAT_ID, config.LOG_CHANNEL_ID,
    config.BURN_CHAT_ID, config.PUBLIC_BURN_CHANNEL_ID].map(Number);
  if (excluded.includes(chatId) || typeof db.getStaffAppGroups !== 'function') return false;
  const rows = await db.getStaffAppGroups(chatId);
  return Array.isArray(rows) && rows.some(row =>
    Number(row.chat_id) === chatId && row.tenant_id === null && ['group', 'supergroup'].includes(row.type));
}

function hasArguments(ctx) {
  return typeof ctx?.match === 'string' && ctx.match.trim().length > 0;
}

async function renderAndSend(ctx, user, options, { render, makeInput }) {
  const group = !!options?.groupRole;
  try {
    const png = await render(user, options);
    await ctx.replyWithPhoto(makeInput(png), {
      caption: group ? '🪪 Ficha de esta comunidad\nSolo datos visibles y rol general del grupo.'
        : '🪪 Tu perfil personal\nVista privada · Sin consultas a otros usuarios.',
      protect_content: true,
    });
  } catch {
    // Plain-text fallback, no raw errors or personal data in logs.
    await ctx.reply(textSelfProfile(user, options), { protect_content: true });
  }
}

const makeFile = buffer => new InputFile(buffer, 'perfil.jpg');
const PRIVATE_ONLY = '🔒 Para ver tu perfil personal, abre un chat privado con el bot y escribe /miperfil.';
const NO_ACCESS = '🔒 No se pudo confirmar el acceso para esta ficha en el grupo. Usa /miperfil en privado para ver tu perfil.';
const REPLY_ONLY = 'Para una ficha de esta comunidad, responde a un mensaje visible del grupo y usa /info. La búsqueda por ID o @usuario no está disponible.';

// No command arguments or reply target can change the data source here.
function createHandler({ render = renderSelfProfile, makeInput = makeFile, ownAvatar = getOwnAvatar } = {}) {
  return async function selfProfileHandler(ctx) {
    if (!ownPrivateChat(ctx)) return ctx.reply(PRIVATE_ONLY);
    let avatar = null;
    try { avatar = await ownAvatar(ctx); } catch {}
    return renderAndSend(ctx, ctx.from, { showOwnId: true, avatar }, { render, makeInput });
  };
}

// Scoped /info: in private, only the requester. In a registered main-bot
// community, the requester or a visible same-chat reply; other profiles
// require actual Telegram administrator rights in that exact group.
// No arbitrary ID/@username lookup, userbot, historical/cross-group records,
// reputation, lists, sanctions, or new member data source.
function createInfoHandler({ render = renderSelfProfile, makeInput = makeFile, ownAvatar = getOwnAvatar,
  registeredGroup = isRegisteredCommunity, allowGroupInfo = true } = {}) {
  return async function infoHandler(ctx) {
    if (hasArguments(ctx)) return ctx.reply(REPLY_ONLY);
    if (ownPrivateChat(ctx)) {
      if (ctx.message?.reply_to_message) return ctx.reply(PRIVATE_ONLY);
      let avatar = null;
      try { avatar = await ownAvatar(ctx); } catch {}
      return renderAndSend(ctx, ctx.from, { showOwnId: true, avatar }, { render, makeInput });
    }
    if (!allowGroupInfo || !currentGroup(ctx) || !validUser(ctx?.from) || ctx.message?.sender_chat) {
      return ctx.reply(NO_ACCESS);
    }
    const chatId = ctx.chat.id;
    const reply = ctx.message.reply_to_message;
    if (ctx.message.external_reply || (reply && (reply.chat?.id !== chatId || reply.sender_chat || !validUser(reply.from)))) {
      return ctx.reply(REPLY_ONLY);
    }
    const target = reply?.from?.id === ctx.from.id || !reply ? ctx.from : reply.from;
    if (!validUser(target)) return ctx.reply(REPLY_ONLY);
    let role;
    try {
      if (!await registeredGroup(chatId)) return ctx.reply(NO_ACCESS);
      const botId = ctx.me?.id;
      if (!Number.isSafeInteger(botId) || botId <= 0 || ctx.me?.is_bot !== true) return ctx.reply(NO_ACCESS);
      const bot = await ctx.api.getChatMember(chatId, botId);
      if (bot?.user?.id !== botId || !['creator', 'administrator'].includes(bot.status)) return ctx.reply(NO_ACCESS);
      const caller = await ctx.api.getChatMember(chatId, ctx.from.id);
      const callerRole = memberRole(caller, ctx.from.id);
      if (!callerRole) return ctx.reply(NO_ACCESS);
      if (target.id !== ctx.from.id) {
        if (!['Propietario', 'Administrador'].includes(callerRole)) return ctx.reply(NO_ACCESS);
        // Check membership of the visible reply sender in this one group.
        // Do not use any other fields of the returned User.
        const member = await ctx.api.getChatMember(chatId, target.id);
        role = memberRole(member, target.id);
      } else role = callerRole;
      if (!role) return ctx.reply(NO_ACCESS);
    } catch {
      return ctx.reply(NO_ACCESS);
    }
    return renderAndSend(ctx, target, { groupRole: role }, { render, makeInput });
  };
}

function register(bot, { allowGroupInfo = true } = {}) {
  bot.command('miperfil', createHandler());
  // Registered before the legacy broader /info module in both bot entry points.
  bot.command(['info', 'ficha'], createInfoHandler({ allowGroupInfo }));
}

module.exports = { createHandler, createInfoHandler, ownPrivateChat, memberRole, register };
