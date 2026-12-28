'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Bot } = require('grammy');
const { selfProfile, cleanName, renderSelfProfile, textSelfProfile } = require('../src/modules/selfProfile/card');
const { getOwnAvatar, boundedImage } = require('../src/modules/selfProfile/avatar');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { createHandler, createInfoHandler, ownPrivateChat, memberRole, register } = require('../src/modules/selfProfile/handler');

const SELF = { id: 101, is_bot: false, first_name: 'Lucía', last_name: 'Mendoza', username: 'lucia_demo' };
const OTHER = { id: 203, is_bot: false, first_name: 'Álex', last_name: 'Torres', username: 'alex_demo' };
const CHAT = -100100001;
const BOT = { id: 333, is_bot: true, first_name: 'Fixture', username: 'fixture_bot' };

function privateContext(extra = {}) {
  const replies = [], photos = [];
  return { replies, photos, ctx: {
    from: SELF, chat: { id: SELF.id, type: 'private' }, message: { chat: { id: SELF.id } },
    match: '', async reply(text, options) { replies.push({ text, options }); },
    async replyWithPhoto(photo, options) { photos.push({ photo, options }); },
    ...extra,
  } };
}

function groupContext(extra = {}, states = {}) {
  const replies = [], photos = [], reads = [];
  const member = (id, user, status) => ({ user: { ...user, id }, status });
  const members = {
    [BOT.id]: member(BOT.id, BOT, 'administrator'),
    [SELF.id]: member(SELF.id, SELF, 'administrator'),
    [OTHER.id]: member(OTHER.id, OTHER, 'member'),
    ...states,
  };
  return { replies, photos, reads, ctx: {
    from: SELF, me: BOT, chat: { id: CHAT, type: 'supergroup' },
    message: { chat: { id: CHAT }, reply_to_message: { chat: { id: CHAT }, from: OTHER } },
    match: '',
    api: { async getChatMember(chatId, id) { reads.push([chatId, id]); return members[id]; } },
    async reply(text, options) { replies.push({ text, options }); },
    async replyWithPhoto(photo, options) { photos.push({ photo, options }); },
    ...extra,
  } };
}

function fakeRenderer() {
  const renders = [];
  return {
    renders,
    render(user, options) { renders.push([user, options]); return Buffer.from('mock-png'); },
    makeInput: data => data,
  };
}

test('card includes only sanitized visible name, username, initials and permitted general scope', () => {
  const data = selfProfile({ ...SELF, phone_number: 'secret-phone', personal_id: 'secret-id',
    riskScore: 99, otherChat: 'hidden-group' });
  assert.deepEqual(data, {
    name: 'Lucía Mendoza', username: '@lucia_demo', initials: 'LM',
    groupRole: 'No consultado', scope: 'private', groupVerification: 'No consultada',
  });
  assert.equal(selfProfile({ first_name: '  Álex\u202e\n Torres  ', username: 'https://irrelevant' }).name, 'Álex Torres');
  assert.equal(selfProfile({ first_name: '🙂', username: 'bad space' }).username, null);
  assert.equal(selfProfile({ first_name: '🙂' }).initials, 'U');
  assert.equal(selfProfile(OTHER, { groupRole: 'Miembro' }).groupRole, 'Miembro');
  assert.equal(selfProfile(SELF, { showOwnId: true }).telegramId, String(SELF.id));
  assert.equal('telegramId' in selfProfile(OTHER, { groupRole:'Miembro', showOwnId:true }), false);
  assert.match(textSelfProfile(SELF, {showOwnId:true}), /ID de Telegram: 101/);
  assert.doesNotMatch(textSelfProfile(OTHER, {groupRole:'Miembro',showOwnId:true}), /ID de Telegram:|203/);
  assert.equal(selfProfile(OTHER, { groupRole: 'Bloqueado' }).scope, 'private');
  assert.equal(cleanName('A'.repeat(200)).length, 70);
  const fallback = textSelfProfile({ ...SELF, phone_number: 'secret-phone', private_id: 'secret-id' });
  assert.ok(fallback.includes('Lucía Mendoza'));
  assert.doesNotMatch(fallback, /secret-phone|secret-id|101/);
});

test('local actual canvas generates a lightweight JPEG at 600×580 for both scopes', async () => {
  for (const options of [{showOwnId:true}, { groupRole: 'Miembro' }]) {
    const buffer = await renderSelfProfile({ ...SELF, first_name: 'Ángel'.repeat(25) }, options);
    assert.equal(buffer.subarray(0, 2).toString('hex'), 'ffd8');
    const image=await loadImage(buffer);
    assert.equal(image.width,600);assert.equal(image.height,580);
    assert.ok(buffer.length>5000 && buffer.length<=120*1024);
  }
});

test('/miperfil private command uses only invoking account, not arguments or reply target', async () => {
  const renderer = fakeRenderer();
  const { ctx, photos, replies } = privateContext({
    match: '@otra_persona', message: { chat: { id: SELF.id }, reply_to_message: { from: OTHER } },
  });
  await createHandler(renderer)(ctx);
  assert.deepEqual(renderer.renders, [[SELF, {showOwnId:true, avatar:null}]]);
  assert.equal(photos.length, 1); assert.equal(replies.length, 0);
  assert.equal(photos[0].options.protect_content, true);
  assert.match(photos[0].options.caption, /personal/);
});

test('/miperfil rejects group, mismatched private chat, missing sender and bot', async () => {
  const renderer = fakeRenderer();
  const handler = createHandler(renderer);
  for (const extra of [
    { chat: { id: CHAT, type: 'supergroup' } },
    { chat: { id: OTHER.id, type: 'private' } },
    { from: undefined }, { from: { ...SELF, is_bot: true } },
  ]) {
    const { ctx, photos, replies } = privateContext(extra);
    assert.equal(ownPrivateChat(ctx), false);
    await handler(ctx);
    assert.equal(photos.length, 0);
    assert.match(replies[0].text, /chat privado/);
  }
  assert.equal(renderer.renders.length, 0);
});

test('private /info self card is received without DB or Telegram membership calls', async () => {
  const renderer = fakeRenderer();
  const { ctx, photos } = privateContext({ api: new Proxy({}, { get() { throw Error('No group probe'); } }) });
  await createInfoHandler({ ...renderer, registeredGroup: async () => { throw Error('No DB probe'); } })(ctx);
  assert.deepEqual(renderer.renders, [[SELF, {showOwnId:true, avatar:null}]]);
  assert.equal(photos.length, 1);
});

test('/info rejects all supplied ID/@username and external/anonymous reply targets without lookup', async () => {
  const renderer = fakeRenderer();
  let checked = 0;
  const info = createInfoHandler({ ...renderer, registeredGroup: async () => { checked++; return true; } });
  for (const extra of [
    { match: '203' }, { match: '@alex_demo' },
    { message: { chat: { id: CHAT }, reply_to_message: { chat: { id: -888 }, from: OTHER } } },
    { message: { chat: { id: CHAT }, reply_to_message: { chat: { id: CHAT }, from: OTHER, sender_chat: {} } } },
    { message: { chat: { id: CHAT }, external_reply: { origin: {} } } },
    { message: { chat: { id: CHAT }, sender_chat: {} } },
  ]) {
    const { ctx, replies, photos, reads } = groupContext(extra);
    await info(ctx);
    assert.equal(photos.length, 0);
    assert.equal(reads.length, 0);
    assert.equal(replies.length, 1);
  }
  assert.equal(checked, 0);
  assert.equal(renderer.renders.length, 0);
});

test('registered group reply: admin, bot and target memberships checked in exact current chat, visible data only', async () => {
  const renderer = fakeRenderer(), ids = [];
  const { ctx, reads, photos } = groupContext({}, {
    [OTHER.id]: { user: { ...OTHER, first_name: 'Different name ignored', phone_number: 'private', id: OTHER.id }, status: 'restricted', is_member: true },
  });
  await createInfoHandler({ ...renderer, registeredGroup: async id => { ids.push(id); return true; } })(ctx);
  assert.deepEqual(ids, [CHAT]);
  assert.deepEqual(reads, [[CHAT, BOT.id], [CHAT, SELF.id], [CHAT, OTHER.id]]);
  assert.deepEqual(renderer.renders, [[OTHER, { groupRole: 'Miembro' }]]);
  assert.match(photos[0].options.caption, /esta comunidad/);
  assert.equal(photos[0].options.protect_content, true);
});

test('non-admin cannot request another card, but may see own card as current member', async () => {
  const renderer = fakeRenderer();
  const info = createInfoHandler({ ...renderer, registeredGroup: async () => true });
  const state = { [SELF.id]: { user: SELF, status: 'member' } };
  const others = groupContext({}, state);
  await info(others.ctx);
  assert.deepEqual(others.reads, [[CHAT, BOT.id], [CHAT, SELF.id]]);
  assert.equal(others.photos.length, 0);
  const self = groupContext({ message: { chat: { id: CHAT } } }, state);
  await info(self.ctx);
  assert.deepEqual(renderer.renders, [[SELF, { groupRole: 'Miembro' }]]);
  assert.equal(self.photos.length, 1);
});

test('unregistered group, subbot, missing bot rights, departed target or API failure fail closed', async () => {
  const renderer = fakeRenderer();
  let g = groupContext();
  await createInfoHandler({ ...renderer, registeredGroup: async () => false })(g.ctx);
  assert.equal(g.photos.length, 0); assert.equal(g.reads.length, 0);
  for (const extra of [{ tenant: { id: 'sub-fixture' } }, { me: {} }]) {
    g = groupContext(extra);
    await createInfoHandler({ ...renderer, registeredGroup: async () => true })(g.ctx);
    assert.equal(g.photos.length, 0); assert.equal(g.reads.length, 0);
  }
  g = groupContext();
  await createInfoHandler({ ...renderer, allowGroupInfo: false, registeredGroup: async () => { throw Error('unexpected'); } })(g.ctx);
  assert.equal(g.photos.length, 0); assert.equal(g.reads.length, 0);
  g = groupContext({}, { [BOT.id]: { user: BOT, status: 'member' } });
  await createInfoHandler({ ...renderer, registeredGroup: async () => true })(g.ctx);
  assert.equal(g.photos.length, 0); assert.deepEqual(g.reads, [[CHAT, BOT.id]]);
  for (const status of ['left', 'kicked', 'restricted']) {
    g = groupContext({}, { [OTHER.id]: { user: OTHER, status, is_member: false } });
    await createInfoHandler({ ...renderer, registeredGroup: async () => true })(g.ctx);
    assert.equal(g.photos.length, 0);
  }
  g = groupContext({ api: { async getChatMember() { throw Error('unavailable'); } } });
  await createInfoHandler({ ...renderer, registeredGroup: async () => true })(g.ctx);
  assert.equal(g.photos.length, 0);
  assert.equal(renderer.renders.length, 0);
});

test('member role omits sanctions and fails on mismatched identity', () => {
  assert.equal(memberRole({ user: OTHER, status: 'restricted', is_member: true }, OTHER.id), 'Miembro');
  assert.equal(memberRole({ user: OTHER, status: 'left' }, OTHER.id), null);
  assert.equal(memberRole({ user: SELF, status: 'member' }, OTHER.id), null);
});

test('if rendering or delivery fails, only a protected plain-text profile is returned', async () => {
  const handler = createHandler({ render() { throw Error('no image'); } });
  const { ctx, replies } = privateContext();
  await handler(ctx);
  assert.match(replies[0].text, /Lucía Mendoza/);
  assert.equal(replies[0].options.protect_content, true);
});

test('real grammY dispatch intercepts /info before legacy registration, mock API only', async () => {
  const bot = new Bot('333:fixture', { botInfo: { ...BOT, can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false } });
  const calls = [];
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push(method);
    assert.equal(method, 'sendPhoto');
    assert.equal(payload.chat_id, SELF.id);
    return { ok: true, result: { message_id: 1, date: 0, chat: { id: SELF.id, type: 'private' } } };
  });
  let legacy = 0;
  register(bot);
  bot.command('info', () => { legacy++; });
  await bot.handleUpdate({
    update_id: 1,
    message: { message_id: 2, date: 0, chat: { id: SELF.id, type: 'private', first_name: SELF.first_name },
      from: SELF, text: '/info', entities: [{ type: 'bot_command', offset: 0, length: 5 }] },
  });
  assert.equal(legacy, 0);
  assert.deepEqual(calls, ['sendPhoto']);
  for (const file of ['../src/index.js', '../src/core/botManager.js']) {
    const source = fs.readFileSync(path.join(__dirname, file), 'utf8');
    assert.ok(source.indexOf('selfProfileHandler.register(bot') < source.indexOf('infoHandler.register(bot'));
  }
});


function mockAvatarImage() {
  const c=createCanvas(180,180), ctx=c.getContext('2d');
  ctx.fillStyle='#c376ff'; ctx.fillRect(0,0,180,180);
  ctx.fillStyle='#222222'; ctx.fillRect(10,10,80,80);
  return c.toBuffer('image/png');
}

test('private own avatar request has exactly one target, one current photo, bounded Telegram HTTPS only', async () => {
  const calls=[], png=mockAvatarImage();
  const mockToken='333:'+'x'.repeat(35);
  const {ctx}=privateContext({api:{
    token:mockToken,
    async getUserProfilePhotos(id,options){calls.push(['profile',id,options]);return {photos:[[
      {file_id:'small',width:160,height:160,file_size:png.length},
      {file_id:'huge',width:1280,height:1280},
    ],[{file_id:'older',width:160,height:160}]]};},
    async getFile(id){calls.push(['file',id]);return {file_path:'photos/file_1.png',file_size:png.length};},
  }});
  const result=await getOwnAvatar(ctx,{fetchImpl:async (url,opts)=>{
    calls.push(['https',url.origin,url.pathname.endsWith('/photos/file_1.png'),opts.redirect,opts.cache]);
    assert.equal(url.origin,'https://api.telegram.org');
    assert.equal(opts.credentials,'omit');
    return new Response(png,{headers:{'content-length':String(png.length),'content-type':'image/png'}});
  }});
  assert.deepEqual(result,png);
  assert.deepEqual(calls,[['profile',SELF.id,{limit:1}],['file','small'],['https','https://api.telegram.org',true,'error','no-store']]);
});

test('unsafe paths, non-image or oversized data, absent photos and group never cause avatar leakage', async () => {
  const mockToken='333:'+'x'.repeat(35);
  const png=mockAvatarImage(), large=createCanvas(641,10).toBuffer('image/png');
  let fetches=0;
  const api={token:mockToken,
    getUserProfilePhotos:async()=>({photos:[[{file_id:'x',width:180,height:180}]]}),
    getFile:async()=>({file_path:'https://other.invalid/photo.png'})};
  const {ctx}=privateContext({api});
  assert.equal(await getOwnAvatar(ctx,{fetchImpl:async()=>{fetches++;throw Error('must not reach');}}),null);
  assert.equal(fetches,0);
  api.getFile=async()=>({file_path:'../private.txt'});
  assert.equal(await getOwnAvatar(ctx,{fetchImpl:async()=>{fetches++;}}),null);
  api.getFile=async()=>({file_path:'photos/file_1.png'});
  for (const body of [Buffer.from('invalid image bytes'),large,Buffer.alloc(1024*1024+1)]) {
    assert.equal(await getOwnAvatar(ctx,{fetchImpl:async()=>new Response(body)}),null);
  }
  api.getUserProfilePhotos=async()=>({photos:[]});
  assert.equal(await getOwnAvatar(ctx,{fetchImpl:async()=>{fetches++;}}),null);
  const group=groupContext();
  group.ctx.api=new Proxy({},{get(){throw Error('group avatar access');}});
  assert.equal(await getOwnAvatar(group.ctx),null);
  assert.equal(fetches,0);
  assert.equal(boundedImage(png),true);
  assert.equal(boundedImage(large),false);
});

test('private commands pass only own avatar and ID to rendering; public group is unchanged', async () => {
  const png=mockAvatarImage(), renderer=fakeRenderer();
  let avatarCalls=0;
  const ownAvatar=async ctx=>{assert.equal(ctx.chat.id,SELF.id);avatarCalls++;return png;};
  const options={...renderer,ownAvatar,registeredGroup:async()=>true};
  const priv=privateContext();
  await createHandler(options)(priv.ctx);
  await createInfoHandler(options)(priv.ctx);
  const group=groupContext();
  await createInfoHandler(options)(group.ctx);
  assert.equal(avatarCalls,2);
  assert.deepEqual(renderer.renders,[[SELF,{showOwnId:true,avatar:png}],
    [SELF,{showOwnId:true,avatar:png}],[OTHER,{groupRole:'Miembro'}]]);
  assert.doesNotMatch(priv.photos[0].options.caption,/101|ID de Telegram/);
  assert.doesNotMatch(group.photos[0].options.caption,/203|ID de Telegram/);
  // Even accidental additional options cannot affect a group card.
  const a=await renderSelfProfile(OTHER,{groupRole:'Miembro'});
  const b=await renderSelfProfile(OTHER,{groupRole:'Miembro',showOwnId:true,avatar:png});
  assert.deepEqual(a,b);
  const privateAvatar=await renderSelfProfile(SELF,{showOwnId:true,avatar:png});
  const privateInitials=await renderSelfProfile(SELF,{showOwnId:true});
  assert.notDeepEqual(privateAvatar,privateInitials);
});
