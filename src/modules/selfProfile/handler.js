'use strict';

const { InputFile } = require('grammy');
const { renderSelfProfile } = require('./card');
const {profilePresentation}=require('./profileText');
const { getOwnAvatar } = require('./avatar');
const { CALLBACK, createProfileActions } = require('./actions');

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

// Commands and callback actions repeat the same exact group checks.
async function authorizeCurrentGroup(ctx,chatId,targetId,registeredGroup){
  if(!validUser(ctx?.from)||!Number.isSafeInteger(chatId)||chatId>=0||ctx?.chat?.id!==chatId
    ||!['group','supergroup'].includes(ctx.chat.type)||ctx.tenant||!Number.isSafeInteger(targetId)||targetId<=0)return null;
  if(!await registeredGroup(chatId))return null;
  const botId=ctx.me?.id;
  if(!Number.isSafeInteger(botId)||botId<=0||ctx.me?.is_bot!==true)return null;
  const bot=await ctx.api.getChatMember(chatId,botId);
  if(bot?.user?.id!==botId||!['creator','administrator'].includes(bot.status))return null;
  const caller=await ctx.api.getChatMember(chatId,ctx.from.id);
  const callerRole=memberRole(caller,ctx.from.id);
  if(!callerRole)return null;
  if(targetId===ctx.from.id)return callerRole;
  if(!['Propietario','Administrador'].includes(callerRole))return null;
  const target=await ctx.api.getChatMember(chatId,targetId);
  return memberRole(target,targetId);
}

async function renderAndSend(ctx,user,options,{render,makeInput,actions}){
  // Native Telegram text is the authoritative visible name. No font
  // substitutions, HTML interpolation or stylized identity in the caption.
  const {text,entities}=profilePresentation(user,options);
  let ticket=actions?.prepare(ctx,user,{...options,kind:'caption'});
  try{
    const image=await render(user,options);
    const sent=await ctx.replyWithPhoto(makeInput(image),{
      caption:text,caption_entities:entities,protect_content:true,...(ticket?{reply_markup:ticket.markup}:{})
    });
    actions?.bind(ticket,sent,{kind:'caption',text});
  }catch{
    // A failed image delivery/render falls back to the same native text and
    // freshly bound actions, never a raw error or a lost identity.
    ticket=actions?.prepare(ctx,user,{...options,kind:'text'});
    const sent=await ctx.reply(text,{entities,protect_content:true,...(ticket?{reply_markup:ticket.markup}:{})});
    actions?.bind(ticket,sent,{kind:'text',text});
  }
}

// /info starts with native text; the bounded callback renders media only
// after an explicit request and a fresh authorization check.
async function sendTextCard(ctx,user,options,actions){
  const {text,entities}=profilePresentation(user,options);
  const ticket=actions?.prepare(ctx,user,{...options,kind:'text'});
  const sent=await ctx.reply(text,{entities,protect_content:true,...(ticket?{reply_markup:ticket.markup}:{})});
  actions?.bind(ticket,sent,{kind:'text',text});
}

const makeFile = buffer => new InputFile(buffer, 'perfil.jpg');
const PRIVATE_ONLY = '🔒 Para ver tu perfil personal, abre un chat privado con el bot y escribe /miperfil.';
const NO_ACCESS = '🔒 No se pudo confirmar el acceso para esta ficha en el grupo. Usa /miperfil en privado para ver tu perfil.';
const REPLY_ONLY = 'Para una ficha de esta comunidad, responde a un mensaje visible del grupo y usa /info. La búsqueda por ID o @usuario no está disponible.';

// No command arguments or reply target can change the data source here.
function createHandler({ render = renderSelfProfile, makeInput = makeFile, ownAvatar = getOwnAvatar, actions = createProfileActions() } = {}) {
  return async function selfProfileHandler(ctx) {
    if (!ownPrivateChat(ctx)) return ctx.reply(PRIVATE_ONLY);
    let avatar = null;
    try { avatar = await ownAvatar(ctx); } catch {}
    return renderAndSend(ctx, ctx.from, { showOwnId: true, avatar }, { render, makeInput, actions });
  };
}

// Scoped /info: in private, only the requester. In a registered main-bot
// community, the requester or a visible same-chat reply; other profiles
// require actual Telegram administrator rights in that exact group.
// No arbitrary ID/@username lookup, userbot, historical/cross-group records,
// reputation, lists, sanctions, or new member data source.
function createInfoHandler({ render = renderSelfProfile, makeInput = makeFile, ownAvatar = getOwnAvatar,
  registeredGroup = isRegisteredCommunity, allowGroupInfo = true,
  actions = createProfileActions({authorizeGroup:(ctx,chatId,targetId)=>allowGroupInfo?authorizeCurrentGroup(ctx,chatId,targetId,registeredGroup):null,renderCard:render,makeInput,ownAvatar}) } = {}) {
  return async function infoHandler(ctx) {
    if (hasArguments(ctx)) return ctx.reply(REPLY_ONLY);
    if (ownPrivateChat(ctx)) {
      if (ctx.message?.reply_to_message) return ctx.reply(PRIVATE_ONLY);
      return sendTextCard(ctx,ctx.from,{showOwnId:true},actions);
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
    try { role=await authorizeCurrentGroup(ctx,chatId,target.id,registeredGroup); }
    catch { return ctx.reply(NO_ACCESS); }
    if(!role)return ctx.reply(NO_ACCESS);
    return sendTextCard(ctx,target,{groupRole:role},actions);
  };
}

function register(bot, { allowGroupInfo = true } = {}) {
  const actions=createProfileActions({authorizeGroup:(ctx,chatId,targetId)=>allowGroupInfo?authorizeCurrentGroup(ctx,chatId,targetId,isRegisteredCommunity):null});
  bot.command('miperfil', createHandler({actions}));
  // Registered before the legacy broader /info module in both bot entry points.
  bot.command(['info', 'ficha'], createInfoHandler({ allowGroupInfo, actions }));
  bot.callbackQuery(CALLBACK,ctx=>actions.handle(ctx));
}

module.exports = { createHandler, createInfoHandler, ownPrivateChat, memberRole, authorizeCurrentGroup, register };
