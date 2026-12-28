// Narrow onboarding ownership records. No member enumeration or punitive actions.
const { randomInt } = require('node:crypto');
const { resolveRequiredChats, verifyMembership, acquireVerificationLock } = require('./onboarding');

const blocked = Object.freeze({
  can_send_messages: false, can_send_audios: false, can_send_documents: false,
  can_send_photos: false, can_send_videos: false, can_send_video_notes: false,
  can_send_voice_notes: false, can_send_polls: false, can_send_other_messages: false,
  can_add_web_page_previews: false, can_invite_users: false, can_change_info: false,
  can_pin_messages: false, can_manage_topics: false,
});
const keyFor = (ctx, userId) => [
  'onboarding_restriction_v2', ctx.tenant?.id || 'global', ctx.chat.id, userId,
].join(':');
function isOriginalRestriction(member, record) {
  return record?.state === 'applied' && member?.status === 'restricted'
    && member.is_member === true && Number(member.until_date) === record.untilDate
    && record.untilDate > Math.floor(Date.now()/1000)
    && Object.keys(blocked).every(key => member[key] === false);
}

async function applyOwnedRestriction(ctx, userId, cache) {
  // Only a genuine, newly joining normal member qualifies. Never replace an existing sanction.
  const { api, chat } = ctx;
  if (chat?.type !== 'supergroup' || !ctx.me?.id || !userId) return false;
  const key = keyFor(ctx, userId);
  try {
    const member = await api.getChatMember(chat.id, userId);
    const baseline = await api.getChat(chat.id);
    if (baseline?.permissions?.can_send_messages !== true) return false;
    const botMember = await api.getChatMember(chat.id, ctx.me.id);
    if (member?.status !== 'member'
        || botMember?.status !== 'administrator' || botMember.can_restrict_members !== true) return false;
    // A bounded onboarding-only hold expires by itself if the service or cache is lost.
    const untilDate = Math.floor(Date.now() / 1000) + 600 + randomInt(1, 60);
    await cache.setCache(key, {state:'planned', untilDate}, 1800);
    await api.restrictChatMember(chat.id, userId, blocked, {
      until_date: untilDate, use_independent_chat_permissions: true,
    });
    const confirmed = await api.getChatMember(chat.id,userId);
    if (!isOriginalRestriction(confirmed,{state:'applied',untilDate})) return false;
    await cache.setCache(key, {state:'applied', untilDate}, 1800);
    return true;
  } catch {
    // No automatic release for ambiguous outcomes; Telegram's temporary hold expires.
    return false;
  }
}

async function releaseOwnedRestriction(ctx, userId, cache) {
  if (!ctx.chat?.id || !userId) return { status: 'error' };
  const key = keyFor(ctx, userId);
  try {
    const member = await ctx.api.getChatMember(ctx.chat.id, userId);
    if (['member','administrator','creator'].includes(member?.status)) {
      await cache.clearCache(key);
      return {status:'already_allowed'};
    }
    const record = await cache.getCache(key);
    if (!isOriginalRestriction(member, record)) return {status:'manual_review'};
    const chat = await ctx.api.getChat(ctx.chat.id);
    const botMember = await ctx.api.getChatMember(ctx.chat.id, ctx.me.id);
    if (!chat?.permissions || botMember?.status !== 'administrator' || botMember.can_restrict_members !== true) return {status:'error'};
    // Match again immediately before changing permissions. A different sanction is never restored.
    if (!isOriginalRestriction(await ctx.api.getChatMember(ctx.chat.id, userId), record)) return {status:'manual_review'};
    await ctx.api.restrictChatMember(ctx.chat.id, userId, chat.permissions, {use_independent_chat_permissions:true});
    await cache.clearCache(key);
    return {status:'released'};
  } catch {
    return {status:'error'};
  }
}
const successfulRelease = result => ['released','already_allowed'].includes(result?.status);

// Refresh user-requested checks at limited cadence. Cache status only, never message content.
function createSpeakerReconciler({ isManagedGroup, getChannels, cache, getPending, addPending, removePending, persist, renderPrompt, renderWelcome, sendWelcome }) {
  const checked = new Map(); const perGroup = new Map();
  function remember(map, key, value, max = 1000) {
    map.delete(key); map.set(key,value);
    while(map.size > max) map.delete(map.keys().next().value);
  }
  async function check(ctx) {
    const user = ctx.from, chat=ctx.chat;
    if (!['group','supergroup'].includes(chat?.type) || !user?.id || user.is_bot || !ctx.message || ctx.message.sender_chat || ctx.message.new_chat_members || ctx.message.left_chat_member) return;
    const scoped = [ctx.tenant?.id || 'global',chat.id].join(':');
    const key = scoped+':'+user.id;
    const now = Date.now();
    if ((checked.get(key) || 0) > now) return;
    const rate = perGroup.get(scoped) || { until:0,count:0 };
    if (rate.until <= now) {rate.until=now+60_000; rate.count=0;}
    if (rate.count>=12) return;
    rate.count++; remember(perGroup,scoped,rate,300);
    // Mark before awaiting to prevent parallel duplicate API checks.
    remember(checked,key,now+30_000);
    const releaseLock=acquireVerificationLock(scoped+':'+user.id);
    if (!releaseLock) return;
    try {
      if (!await isManagedGroup(ctx,chat.id)) return;
      const channels=await getChannels(ctx);
      if (!Array.isArray(channels) || channels.length===0) {remember(checked,key,now+300_000); return;}
      const current=await ctx.api.getChatMember(chat.id,user.id);
      if (['administrator','creator'].includes(current?.status)) {remember(checked,key,now+300_000);return;}
      if (!['member','restricted'].includes(current?.status)) return;
      const requirements=await resolveRequiredChats(ctx.api,channels,ctx.me?.id);
      const missing=await verifyMembership(ctx.api,requirements,user.id);
      const pending=await getPending(chat.id,user.id);
      if (missing.length) {
        remember(checked,key,now+300_000);
        // A current speaker receives an informational prompt only; no deletes, mutes or sanctions.
        if (!pending?.welcome_msg_id) {
          const view=renderPrompt(ctx,requirements);
          const prompt=await ctx.api.sendMessage(chat.id,view.text,{parse_mode:'HTML',reply_markup:view.keyboard});
          if (prompt?.message_id) await addPending(chat.id,user.id,null,null,prompt.message_id);
        }
        return;
      }
      remember(checked,key,now+120_000);
      // An already eligible ordinary speaker is simply allowed to continue.
      if (!pending) return;
      const restored=await releaseOwnedRestriction(ctx,user.id,cache);
      if (!successfulRelease(restored)) return;
      await persist(user.id,ctx.tenant?.id || null);
      await removePending(chat.id,user.id);
      if (pending.welcome_msg_id) await ctx.api.deleteMessage(chat.id,Number(pending.welcome_msg_id)).catch(()=>{});
      if(sendWelcome)await sendWelcome(ctx).catch(()=>{});
      else await ctx.api.sendMessage(chat.id,renderWelcome(ctx),{parse_mode:'HTML'}).catch(()=>{});
    } catch {
      // API/configuration failures never become membership approval or a new sanction.
    } finally {
      releaseLock();
    }
  }
  return check;
}

async function repairIndividual(ctx,userId,{isManagedGroup,getChannels,cache,getPending,removePending,persist,renderWelcome,sendWelcome}) {
  if (ctx.chat?.type !== 'supergroup' || !Number.isSafeInteger(userId) || userId<=0) return 'invalid';
  const lock = acquireVerificationLock([ctx.tenant?.id||'global',ctx.chat.id,userId].join(':'));
  if (!lock) return 'busy';
  try {
    if (!await isManagedGroup(ctx,ctx.chat.id) || !['administrator','creator'].includes((await ctx.api.getChatMember(ctx.chat.id,ctx.from.id))?.status)) return 'denied';
    const record=await cache.getCache(keyFor(ctx,userId));
    const pending=await getPending(ctx.chat.id,userId);
    if (!pending || record?.state!=='applied') return 'manual_review';
    const requirements=await resolveRequiredChats(ctx.api,await getChannels(ctx),ctx.me?.id);
    if ((await verifyMembership(ctx.api,requirements,userId)).length) return 'missing';
    const result=await releaseOwnedRestriction(ctx,userId,cache);
    if (!successfulRelease(result)) return result.status;
    await persist(userId,ctx.tenant?.id||null);
    await removePending(ctx.chat.id,userId);
    if (pending.welcome_msg_id) await ctx.api.deleteMessage(ctx.chat.id,Number(pending.welcome_msg_id)).catch(()=>{});
    const target={api:ctx.api,me:ctx.me,tenant:ctx.tenant,chat:ctx.chat,from:{id:userId,first_name:pending.first_name||'miembro'}};
    if(sendWelcome)await sendWelcome(target).catch(()=>{});
    else await ctx.api.sendMessage(ctx.chat.id,renderWelcome(target),{parse_mode:'HTML'}).catch(()=>{});

    return result.status;
  } catch {
    return 'error';
  } finally {
    lock();
  }
}
module.exports={applyOwnedRestriction,releaseOwnedRestriction,successfulRelease,createSpeakerReconciler,repairIndividual,keyFor};
