// New-member onboarding only; no background membership scanning.
const active = new Set();
function acquireVerificationLock(key) {
  if (active.has(key)) return null;
  active.add(key);
  return () => active.delete(key);
}
function validMember(member) {
  return ['creator', 'administrator', 'member'].includes(member?.status)
    || (member?.status === 'restricted' && member.is_member === true);
}
function normalizeChat(entry) {
  const text = String(entry).trim();
  if (/^-\d+$/.test(text) && Number.isSafeInteger(Number(text))) return Number(text);
  const publicMatch = text.match(/^(?:@|https:\/\/t\.me\/)([a-zA-Z][a-zA-Z0-9_]{3,31})\/?$/);
  if (publicMatch) return '@' + publicMatch[1];
  throw new Error('Invalid configured chat');
}
function safeInvite(url) {
  if (typeof url !== 'string') return null;
  return /^https:\/\/t\.me\/(?:\+[\w-]+|joinchat\/[\w-]+|[a-zA-Z][a-zA-Z0-9_]{3,31})\/?$/.test(url) ? url : null;
}
async function resolveRequiredChats(api, entries, botId) {
  if (!Array.isArray(entries) || !botId) throw new Error('Configuration unavailable');
  const seen = new Set();
  const chats = [];
  for (const entry of entries) {
    const id = normalizeChat(entry);
    const chat = await api.getChat(id);
    if (!chat || !['group', 'supergroup', 'channel'].includes(chat.type)) throw new Error('Invalid configured chat');
    if (seen.has(String(chat.id))) continue;
    // Telegram only guarantees membership lookup for other users when bot is administrator.
    const botMember = await api.getChatMember(chat.id, botId);
    if (!['creator', 'administrator'].includes(botMember?.status)) throw new Error('Configured chat is not administered by bot');
    seen.add(String(chat.id));
    const url = safeInvite(chat.username ? 'https://t.me/' + chat.username : chat.invite_link);
    chats.push({ id: chat.id, title: String(chat.title || 'Comunidad oficial'), url });
  }
  return chats;
}
async function verifyMembership(api, chats, userId) {
  const missing = [];
  for (const chat of chats) {
    if (!validMember(await api.getChatMember(chat.id, userId))) missing.push(chat);
  }
  return missing;
}
async function completeOnboarding(ctx, { getChannels, getPending, persist, removePending, welcome, sendWelcome, refreshPrompt, answer, unmute }) {
  const clickerId = ctx.from?.id;
  const targetUserId = ctx.match?.[1] ? Number(ctx.match[1]) : null;
  const chatId = ctx.chat?.id;
  const msg = ctx.callbackQuery?.message;
  if (!clickerId || (targetUserId && clickerId !== targetUserId)) {
    return answer(ctx, { text: 'Este botón pertenece a otro miembro.', show_alert: true });
  }
  if (!['group', 'supergroup'].includes(ctx.chat?.type) || chatId !== msg?.chat?.id || !msg?.message_id) {
    return answer(ctx, { text: 'Usa el aviso de verificación de tu grupo.', show_alert: true });
  }
  const lockKey = [ctx.tenant?.id || 'global', chatId, clickerId].join(':');
  const releaseLock = acquireVerificationLock(lockKey);
  if (!releaseLock) return answer(ctx, { text: 'Estamos comprobando tu ingreso. Espera un momento.' });
  try {
    const pending = await getPending(chatId, clickerId);
    if (!pending || Number(pending.welcome_msg_id) !== Number(msg.message_id)) {
      return answer(ctx, { text: 'Este aviso ya no está activo. Solicita ayuda al equipo del grupo.', show_alert: true });
    }
    const requirements = await resolveRequiredChats(ctx.api, await getChannels(ctx), ctx.me?.id);
    const missing = await verifyMembership(ctx.api, requirements, clickerId);
    if (missing.length) {
      if (refreshPrompt) await refreshPrompt(ctx, requirements).catch(() => {});
      return answer(ctx, { text: 'Todavía faltan ' + missing.length + ' comunidades. Revisa los enlaces del aviso y vuelve a intentarlo.', show_alert: true });
    }
    if (!await unmute(ctx.api, chatId, clickerId)) {
      return answer(ctx, { text: 'No pudimos completar tu ingreso. Reintenta o contacta a un administrador.', show_alert: true });
    }
    await persist(clickerId, ctx.tenant?.id || null);
    await removePending(chatId, clickerId);
    // Only the exact persisted verification prompt is removed. No unrelated messages.
    await ctx.api.deleteMessage(chatId, msg.message_id).catch(() => {});
    if (sendWelcome) await sendWelcome(ctx).catch(()=>{});
    else await ctx.api.sendMessage(chatId, welcome(ctx), { parse_mode: 'HTML' }).catch(() => {});
    return answer(ctx, { text: '¡Listo! Tu membresía fue verificada.' });
  } catch {
    return answer(ctx, { text: 'Telegram no pudo comprobar tu membresía ahora. Vuelve a intentarlo o avisa al equipo.', show_alert: true });
  } finally {
    releaseLock();
  }
}
module.exports = { resolveRequiredChats, verifyMembership, completeOnboarding, acquireVerificationLock };
