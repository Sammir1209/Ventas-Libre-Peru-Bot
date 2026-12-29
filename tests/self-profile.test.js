'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Bot } = require('grammy');
const { selfProfile, cleanName, renderSelfProfile, textSelfProfile } = require('../src/modules/selfProfile/card');
const {profilePresentation,profileTextEntities,STATUS_HEADING}=require('../src/modules/selfProfile/profileText');
const { getOwnAvatar, boundedImage } = require('../src/modules/selfProfile/avatar');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { prepareIdentity }=require('../src/modules/selfProfile/identityText');
const { createProfileActions }=require('../src/modules/selfProfile/actions');
const { createHandler, createInfoHandler, ownPrivateChat, memberRole, authorizeCurrentGroup, register } = require('../src/modules/selfProfile/handler');

const SELF = { id: 101, is_bot: false, first_name: 'Lucía', last_name: 'Mendoza', username: 'lucia_demo' };
const OTHER = { id: 203, is_bot: false, first_name: 'Álex', last_name: 'Torres', username: 'alex_demo' };
const CHAT = -100100001;
const BOT = { id: 333, is_bot: true, first_name: 'Fixture', username: 'fixture_bot' };

function privateContext(extra = {}) {
  const replies = [], photos = [];
  return { replies, photos, ctx: {
    from: SELF, me: BOT, chat: { id: SELF.id, type: 'private' }, message: { chat: { id: SELF.id } },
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

test('/mi private command uses only invoking account, not arguments or reply target', async () => {
  const renderer = fakeRenderer();
  const { ctx, photos, replies } = privateContext({
    match: '@otra_persona', message: { chat: { id: SELF.id }, reply_to_message: { from: OTHER } },
  });
  await createHandler(renderer)(ctx);
  assert.deepEqual(renderer.renders, [[SELF, {showOwnId:true, avatar:null}]]);
  assert.equal(photos.length, 1); assert.equal(replies.length, 0);
  assert.equal(photos[0].options.protect_content, true);
  assert.match(photos[0].options.caption, /personal/i);
  assert.match(photos[0].options.caption, /Nombre: Lucía Mendoza/);
  assert.deepEqual(photos[0].options.reply_markup.inline_keyboard[0].map(x=>x.text),['𝗩𝗘𝗥𝗜𝗙𝗜𝗖𝗔𝗥','𝗣𝗘𝗥𝗙𝗜𝗟']);
});

test('/mi rejects group, mismatched private chat, missing sender and bot', async () => {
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

test('private /info starts with native text and no avatar, render, DB or membership call', async () => {
  const renderer = fakeRenderer();
  const { ctx, photos, replies } = privateContext({ api: new Proxy({}, { get() { throw Error('No group probe'); } }) });
  await createInfoHandler({ ...renderer, ownAvatar:async()=>{throw Error('No avatar on text');},
    registeredGroup: async () => { throw Error('No DB probe'); } })(ctx);
  assert.deepEqual(renderer.renders, []);
  assert.equal(photos.length, 0);
  assert.equal(replies[0].text,profilePresentation(SELF,{showOwnId:true}).text);
  assert.deepEqual(replies[0].options.entities,profilePresentation(SELF,{showOwnId:true}).entities);
  assert.deepEqual(replies[0].options.reply_markup.inline_keyboard[0].map(x=>x.text),['𝗧𝗔𝗥𝗝𝗘𝗧𝗔','𝗩𝗘𝗥𝗜𝗙𝗜𝗖𝗔𝗥']);
  assert.deepEqual(replies[0].options.reply_markup.inline_keyboard[0].map(x=>x.style),['primary','success']);
  assert.equal(replies[0].options.protect_content,true);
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
  const { ctx, reads, photos, replies } = groupContext({}, {
    [OTHER.id]: { user: { ...OTHER, first_name: 'Different name ignored', phone_number: 'private', id: OTHER.id }, status: 'restricted', is_member: true },
  });
  await createInfoHandler({ ...renderer, registeredGroup: async id => { ids.push(id); return true; } })(ctx);
  assert.deepEqual(ids, [CHAT]);
  assert.deepEqual(reads, [[CHAT, BOT.id], [CHAT, SELF.id], [CHAT, OTHER.id]]);
  assert.deepEqual(renderer.renders, []);
  assert.equal(photos.length,0);
  assert.match(replies[0].text, /esta comunidad/i);
  assert.match(replies[0].text,/Usuario: @alex_demo/);
  assert.doesNotMatch(replies[0].text,/ID de Telegram:|203/);
  assert.equal(replies[0].options.protect_content,true);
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
  assert.deepEqual(renderer.renders, []);
  assert.equal(self.photos.length, 0);
  assert.match(self.replies[0].text,/Rol en grupo: Miembro/);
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
    assert.equal(method, 'sendMessage');
    assert.equal(payload.chat_id, SELF.id);
    assert.match(payload.text,/Nombre: Lucía Mendoza/);
    assert.deepEqual(payload.reply_markup.inline_keyboard[0].map(x=>x.text),['𝗧𝗔𝗥𝗝𝗘𝗧𝗔','𝗩𝗘𝗥𝗜𝗙𝗜𝗖𝗔𝗥']);
    assert.deepEqual(payload.reply_markup.inline_keyboard[0].map(x=>x.style),['primary','success']);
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
  assert.deepEqual(calls, ['sendMessage']);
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
  assert.equal(avatarCalls,1); // Only /mi image-first; /info defers.
  assert.deepEqual(renderer.renders,[[SELF,{showOwnId:true,avatar:png}]]);
  assert.match(priv.photos[0].options.caption,/ID de Telegram: 101/);
  assert.match(priv.replies[0].text,/ID de Telegram: 101/);
  assert.doesNotMatch(group.replies[0].text,/203|ID de Telegram/);
  assert.equal(group.photos.length,0);
  // Even accidental additional options cannot affect a group card.
  const a=await renderSelfProfile(OTHER,{groupRole:'Miembro'});
  const b=await renderSelfProfile(OTHER,{groupRole:'Miembro',showOwnId:true,avatar:png});
  assert.deepEqual(a,b);
  const privateAvatar=await renderSelfProfile(SELF,{showOwnId:true,avatar:png});
  const privateInitials=await renderSelfProfile(SELF,{showOwnId:true});
  assert.notDeepEqual(privateAvatar,privateInitials);
});


test('styled Unicode, accents and emoji use registered families; unsupported script is explicitly referred to native text',async()=>{
  const styled='𝗟𝘂𝗰𝗶́𝗮 🦅';
  const prepared=prepareIdentity(styled);
  assert.equal(prepared.complete,true);
  assert.ok(prepared.runs.some(r=>r.family.alias==='VLPSymbol'));
  assert.ok(prepared.runs.some(r=>r.family.alias==='VLPEmoji'));
  assert.equal(prepareIdentity('Ángel Ω Ж').complete,true);
  assert.equal(prepareIdentity('山田太郎').complete,false);
  assert.equal(prepareIdentity('山田太郎').text,'Nombre en el texto');
  const user={...SELF,first_name:styled,last_name:'Álex <literal>  山田',username:'lucia_demo'};
  const txt=profilePresentation(user,{showOwnId:true}).text;
  assert.ok(txt.includes('Nombre: '+styled+' Álex <literal>  山田'));
  const image=await loadImage(await renderSelfProfile(user,{showOwnId:true}));
  assert.equal(image.width,600);
  const renderer=fakeRenderer(), {ctx,photos}=privateContext({from:user});
  await createHandler(renderer)(ctx);
  assert.equal(photos[0].options.caption,txt);
  assert.equal(photos[0].options.parse_mode,undefined);
});

test('decorative Unicode and modern emoji render exact graphemes using bundled open fallback faces',async()=>{
  const names=[
    '꧁𓆩 𝓛𝓾𝓷𝓪 🥷 🪽 𓆪꧂',
    '亗 𝗔𝗹𝗲𝘅 ✨ ꒰꒱',
    '𝕄𝕒𝕣 𖤐 𒆜 🔥',
    '༺ 𝔇𝔢𝔪𝔬 🩵 ༻',
  ];
  for(const [i,name] of names.entries()){
    const prepared=prepareIdentity(name);
    assert.equal(prepared.complete,true,name);
    assert.equal(prepared.text,name);
    assert.ok(prepared.runs.some(run=>/^VLPOrn/.test(run.family.alias)));
    assert.ok(!prepared.runs.some(run=>run.text.includes('Nombre en el texto')));
    const user={id:101,is_bot:false,first_name:name,username:'perfil_ejemplo'};
    assert.equal(textSelfProfile(user,{showOwnId:true}).split('\n')[1],'Nombre: '+name);
    const buffer=await renderSelfProfile(user,{showOwnId:true});
    const image=await loadImage(buffer);
    assert.equal(image.width,600);assert.equal(image.height,580);
    assert.equal(buffer.subarray(0,2).toString('hex'),'ffd8');
    assert.ok(buffer.length>5000&&buffer.length<=120*1024);
    if(process.env.PROFILE_SAMPLE_DIR)fs.writeFileSync(path.join(process.env.PROFILE_SAMPLE_DIR,'unicode-fixture-'+i+'.jpg'),buffer);
  }
  assert.equal(selfProfile({first_name:names[0]}).initials,'L');
  assert.equal(selfProfile({first_name:names[1]}).initials,'A');
  assert.ok(prepareIdentity(names[0]).runs.some(run=>run.family.alias==='VLPOpenEmoji'));
});

test('missing clusters preserve surrounding name and caption; entirely unsupported names stay explicit',async()=>{
  const mixed='Álex 山田 ✨';
  const prepared=prepareIdentity(mixed);
  assert.equal(prepared.complete,false);
  assert.equal(prepared.text,'Álex … ✨');
  assert.equal(prepareIdentity('山田太郎').text,'Nombre en el texto');
  const user={...SELF,first_name:mixed,last_name:'',username:'perfil_ejemplo'};
  assert.equal(textSelfProfile(user,{showOwnId:true}).split('\n')[1],'Nombre: '+mixed);
  const renderer=fakeRenderer(),{ctx,photos}=privateContext({from:user});
  await createHandler(renderer)(ctx);
  assert.equal(photos[0].options.caption,profilePresentation(user,{showOwnId:true}).text);
  assert.deepEqual(photos[0].options.caption_entities,profilePresentation(user,{showOwnId:true}).entities);
  const buffer=await renderSelfProfile(user,{showOwnId:true});
  const image=await loadImage(buffer);
  assert.equal(image.width,600);assert.equal(image.height,580);assert.ok(buffer.length<=120*1024);
  if(process.env.PROFILE_SAMPLE_DIR)fs.writeFileSync(path.join(process.env.PROFILE_SAMPLE_DIR,'unicode-fixture-mixed.jpg'),buffer);
});

const GROUP_CAPTION=profilePresentation(OTHER,{groupRole:'Miembro'}).text;
const PRIVATE_TEXT=profilePresentation(SELF,{showOwnId:true}).text;


function callbackContext({chatId=CHAT,scope='group',actor=SELF,messageId=77,
  bot=BOT,author=BOT,token,action='verify',api={},kind='caption',text=GROUP_CAPTION,...rest}={}){
  const alerts=[];
  const ctx={
    from:actor,me:bot,chat:{id:chatId,type:scope==='private'?'private':'supergroup'},
    callbackQuery:{data:'vlp-profile:'+action+':'+token,from:actor,message:{
      message_id:messageId,from:author,chat:{id:chatId,type:scope==='private'?'private':'supergroup'},[kind]:text}},
    api,async answerCallbackQuery(value){alerts.push(value);},...rest,
  };
  return {ctx,alerts};
}
function bindGroup(actions,ticket,text=GROUP_CAPTION){
  actions.bind(ticket,{message_id:77,chat:{id:CHAT},from:BOT,caption:text},{kind:'caption',text});
}

test('initial two colored buttons; verify expands and hide collapses exact same caption with permitted link preserved',async()=>{
  let checks=0;const edits=[];
  const actions=createProfileActions({authorizeGroup:async(ctx,chat,target)=>{
    checks++;
    assert.deepEqual([ctx.from.id,chat,target],[SELF.id,CHAT,OTHER.id]);
    return 'Miembro';
  }});
  const ticket=actions.prepare(groupContext().ctx,OTHER,{groupRole:'Miembro'});
  const row=ticket.markup.inline_keyboard[0];
  assert.deepEqual(row.map(x=>x.text),['𝗩𝗘𝗥𝗜𝗙𝗜𝗖𝗔𝗥','𝗣𝗘𝗥𝗙𝗜𝗟']);
  assert.deepEqual(row.map(x=>x.style),['success','primary']);
  assert.equal(row[1].url,'https://t.me/alex_demo');
  assert.doesNotMatch(JSON.stringify(row),/203/);
  bindGroup(actions,ticket);
  const api={
    async editMessageCaption(chat,id,options){
      edits.push([chat,id,options]);return {chat:{id:chat},message_id:id};
    },
    async deleteMessage(){throw Error('must never delete');}
  };
  const valid=callbackContext({token:ticket.token,api});
  await actions.handle(valid.ctx);
  assert.equal(checks,1);assert.equal(edits.length,1);
  assert.deepEqual(edits[0].slice(0,2),[CHAT,77]);
  const expanded=edits[0][2];
  assert.ok(expanded.caption.startsWith(GROUP_CAPTION));
  assert.match(expanded.caption,/MEMBRESÍA ACTUAL\nEstado: Confirmada en este grupo.\nRol general: Miembro\./);
  assert.doesNotMatch(expanded.caption,/203|reputación/);
  assert.deepEqual(expanded.reply_markup.inline_keyboard[0].map(x=>x.text),['𝗢𝗖𝗨𝗟𝗧𝗔𝗥','𝗣𝗘𝗥𝗙𝗜𝗟']);
  assert.equal(expanded.reply_markup.inline_keyboard[0][1].url,row[1].url);
  assert.equal(expanded.reply_markup.inline_keyboard[0][1].style,'primary');
  assert.equal(valid.alerts[0].show_alert,false);
  const hide=callbackContext({token:ticket.token,action:'hide',text:expanded.caption,api});
  await actions.handle(hide.ctx);
  assert.equal(checks,2);assert.equal(edits.length,2);
  assert.deepEqual(edits[1].slice(0,2),[CHAT,77]);
  assert.equal(edits[1][2].caption,GROUP_CAPTION);
  assert.deepEqual(edits[1][2].reply_markup,ticket.markup);
  assert.equal(hide.alerts[0].show_alert,false);
});

test('public no-username profile has no hidden numeric link; self private may link to itself',()=>{
  const actions=createProfileActions();
  const {ctx}=groupContext();
  assert.deepEqual(actions.prepare(ctx,{...OTHER,username:undefined},{groupRole:'Miembro'}).markup.inline_keyboard[0]
    .map(x=>x.text),['𝗩𝗘𝗥𝗜𝗙𝗜𝗖𝗔𝗥']);
  const priv=privateContext({from:{...SELF,username:undefined}}).ctx;
  const row=actions.prepare(priv,{...SELF,username:undefined},{showOwnId:true}).markup.inline_keyboard[0];
  assert.equal(row[1].url,'tg://user?id=101');
});

test('callback cannot cross actor, chat, message, bot, original text or expiry; unexpanded hide rejected',async()=>{
  let check=0,clock=0;const edited=[];
  const actions=createProfileActions({now:()=>clock,authorizeGroup:async()=>{check++;return 'Miembro';}});
  const ticket=actions.prepare(groupContext().ctx,OTHER,{groupRole:'Miembro'});
  bindGroup(actions,ticket);
  const api={async editMessageCaption(...args){edited.push(args);return true;},async deleteMessage(){throw Error('unexpected delete');}};
  for(const bad of [{actor:OTHER},{chatId:-999},{messageId:88},{author:SELF},{bot:{...BOT,id:999}}]){
    const x=callbackContext({token:ticket.token,api,...bad});
    await actions.handle(x.ctx);assert.match(x.alerts[0].text,/no te corresponde/);
  }
  const tampered=callbackContext({token:ticket.token,text:GROUP_CAPTION+'\nUnexpected change',api});
  await actions.handle(tampered.ctx);assert.match(tampered.alerts[0].text,/cambió/);
  const hide=callbackContext({token:ticket.token,action:'hide',api});
  await actions.handle(hide.ctx);assert.match(hide.alerts[0].text,/ya cambió/);
  assert.equal(check,0);assert.equal(edited.length,0);
  clock=3*60*1000+1;
  const late=callbackContext({token:ticket.token,api});
  await actions.handle(late.ctx);assert.match(late.alerts[0].text,/expiró/);
  assert.equal(check,0);
});

test('actual authorization helper rechecks admin and target on expansion and collapse; revoked access prevents edit',async()=>{
  let authority=true,reads=[],edits=[];
  const actions=createProfileActions({authorizeGroup:(ctx,chat,target)=>authorizeCurrentGroup(ctx,chat,target,async()=>true)});
  const ticket=actions.prepare(groupContext().ctx,OTHER,{groupRole:'Miembro'});
  bindGroup(actions,ticket);
  const api={
    async getChatMember(chat,id){
      reads.push([chat,id]);
      if(id===BOT.id)return {user:BOT,status:'administrator'};
      if(id===SELF.id)return {user:SELF,status:authority?'administrator':'member'};
      return {user:OTHER,status:'member'};
    },
    async editMessageCaption(_chat,_id,options){edits.push(options);return true;},
    async deleteMessage(){throw Error('unexpected delete');}
  };
  const x=callbackContext({token:ticket.token,action:'verify',api});
  await actions.handle(x.ctx);assert.match(x.alerts[0].text,/ampliada/);
  assert.deepEqual(reads,[[CHAT,BOT.id],[CHAT,SELF.id],[CHAT,OTHER.id]]);
  assert.equal(edits.length,1);
  authority=false;reads=[];
  const y=callbackContext({token:ticket.token,action:'hide',text:edits[0].caption,api});
  await actions.handle(y.ctx);assert.match(y.alerts[0].text,/No se pudo confirmar/);
  assert.deepEqual(reads,[[CHAT,BOT.id],[CHAT,SELF.id]]);
  assert.equal(edits.length,1);
});

test('private fallback text retains two buttons and toggles same message without querying group membership',async()=>{
  let checks=0;const edits=[];
  const actions=createProfileActions({authorizeGroup:async()=>{checks++;throw Error('must not query');}});
  const {ctx,replies}=privateContext({reply:async function(text,options){replies.push({text,options});return {message_id:77,chat:{id:SELF.id},from:BOT,text};}});
  await createHandler({actions,render(){throw Error('image failed');}})(ctx);
  const row=replies[0].options.reply_markup.inline_keyboard[0];
  assert.deepEqual(row.map(x=>x.text),['𝗧𝗔𝗥𝗝𝗘𝗧𝗔','𝗩𝗘𝗥𝗜𝗙𝗜𝗖𝗔𝗥']);
  const token=row[1].callback_data.split(':')[2];
  const api={async editMessageText(chat,id,text,options){edits.push([chat,id,text,options]);return true;}};
  const x=callbackContext({token,chatId:SELF.id,scope:'private',kind:'text',text:replies[0].text,api});
  await actions.handle(x.ctx);
  assert.equal(checks,0);assert.match(edits[0][2],/No se consultó un grupo/);
  assert.match(replies[0].text,/ID de Telegram: 101/);
  const y=callbackContext({token,action:'hide',chatId:SELF.id,scope:'private',kind:'text',text:edits[0][2],api});
  await actions.handle(y.ctx);
  assert.equal(edits[1][2],replies[0].text);
  assert.deepEqual(edits[1][3].reply_markup,replies[0].options.reply_markup);
  assert.equal(checks,0);
});

test('failed edit cannot change action state or delete the message',async()=>{
  const actions=createProfileActions({authorizeGroup:async()=> 'Miembro'});
  const ticket=actions.prepare(groupContext().ctx,OTHER,{groupRole:'Miembro'});bindGroup(actions,ticket);
  const bad=callbackContext({token:ticket.token,api:{async editMessageCaption(){throw Error('failed');},async deleteMessage(){throw Error('forbidden');}}});
  await actions.handle(bad.ctx);
  assert.match(bad.alerts[0].text,/No se pudo actualizar/);
  let applied=0;
  const good=callbackContext({token:ticket.token,api:{async editMessageCaption(){applied++;return true;}}});
  await actions.handle(good.ctx);assert.equal(applied,1);
});


test('real grammY mock transport starts text, converts same message to image, then expands and collapses',async()=>{
  const bot=new Bot('333:fixture',{botInfo:{...BOT,can_join_groups:true,can_read_all_group_messages:false,supports_inline_queries:false}});
  const calls=[];let card;
  bot.api.config.use(async(_prev,method,payload)=>{
    calls.push(method);
    if(method==='sendMessage'){
      assert.deepEqual(payload.reply_markup.inline_keyboard[0].map(x=>x.style),['primary','success']);
      assert.equal(payload.protect_content,true);
      assert.deepEqual(payload.entities,profileTextEntities(payload.text));
      assert.equal(payload.parse_mode,undefined);
      card={message_id:77,date:1,chat:{id:SELF.id,type:'private',first_name:SELF.first_name},from:BOT,
        text:payload.text,entities:payload.entities,reply_markup:payload.reply_markup};
      return {ok:true,result:card};
    }
    if(method==='editMessageMedia'){
      assert.equal(payload.chat_id,SELF.id);assert.equal(payload.message_id,77);
      assert.equal(payload.media.type,'photo');assert.equal(payload.media.caption,card.text);
      assert.deepEqual(payload.media.caption_entities,card.entities);
      assert.equal(payload.media.parse_mode,undefined);
      assert.deepEqual(payload.reply_markup.inline_keyboard[0].map(x=>x.style),['success','primary']);
      const {text,entities,...rest}=card;
      card={...rest,caption:payload.media.caption,caption_entities:payload.media.caption_entities,reply_markup:payload.reply_markup,
        photo:[{file_id:'fixture',file_unique_id:'fixture',width:600,height:580}]};
      return {ok:true,result:card};
    }
    if(method==='editMessageCaption'){
      assert.equal(payload.chat_id,SELF.id);assert.equal(payload.message_id,77);
      assert.deepEqual(payload.caption_entities,profileTextEntities(payload.caption));
      assert.equal(payload.parse_mode,undefined);
      card={...card,caption:payload.caption,caption_entities:payload.caption_entities,reply_markup:payload.reply_markup};
      return {ok:true,result:card};
    }
    if(method==='answerCallbackQuery')return {ok:true,result:true};
    throw Error('Unexpected API method '+method);
  });
  register(bot);
  await bot.handleUpdate({update_id:11,message:{message_id:2,date:1,chat:{id:SELF.id,type:'private',first_name:SELF.first_name},
    from:SELF,text:'/info',entities:[{type:'bot_command',offset:0,length:5}]}});
  const base=card.text,baseEntities=card.entities;
  assert.deepEqual(card.reply_markup.inline_keyboard[0].map(x=>x.text),['𝗧𝗔𝗥𝗝𝗘𝗧𝗔','𝗩𝗘𝗥𝗜𝗙𝗜𝗖𝗔𝗥']);
  async function tap(i,index=0){
    await bot.handleUpdate({update_id:i,callback_query:{id:'fixture-'+i,from:SELF,chat_instance:'fixture-chat',
      message:card,data:card.reply_markup.inline_keyboard[0][index].callback_data}});
  }
  await tap(12);
  assert.equal(card.caption,base);
  const imageInitial=card.reply_markup;
  assert.deepEqual(imageInitial.inline_keyboard[0].map(x=>x.text),['𝗩𝗘𝗥𝗜𝗙𝗜𝗖𝗔𝗥','𝗣𝗘𝗥𝗙𝗜𝗟']);
  await tap(13);
  assert.match(card.caption,/VERIFICACIÓN DE COMUNIDAD/);
  assert.equal(card.reply_markup.inline_keyboard[0][0].text,'𝗢𝗖𝗨𝗟𝗧𝗔𝗥');
  assert.equal(card.reply_markup.inline_keyboard[0][1].style,'primary');
  await tap(14);
  assert.equal(card.caption,base);
  assert.deepEqual(card.caption_entities,baseEntities);
  assert.deepEqual(card.reply_markup,imageInitial);
  assert.deepEqual(calls,['sendMessage','editMessageMedia','answerCallbackQuery','editMessageCaption','answerCallbackQuery','editMessageCaption','answerCallbackQuery']);
});

function bindText(actions,ticket,text=GROUP_CAPTION){
  actions.bind(ticket,{message_id:77,chat:{id:ticket.record.chatId},from:BOT,text},{kind:'text',text});
}
test('on-demand group card uses only already visible native name and username, no target ID/avatar, and fresh group role',async()=>{
  let checks=0;const renders=[],edits=[];
  const actions=createProfileActions({
    authorizeGroup:async(ctx,chat,target)=>{checks++;assert.deepEqual([ctx.from.id,chat,target],[SELF.id,CHAT,OTHER.id]);return 'Miembro';},
    renderCard:async(user,options)=>{renders.push([user,options]);return Buffer.from([255,216,255]);},
    makeInput:buffer=>buffer,ownAvatar:async()=>{throw Error('No group avatar');},
  });
  const ticket=actions.prepare(groupContext().ctx,OTHER,{groupRole:'Miembro',kind:'text'});
  bindText(actions,ticket);
  const api={async editMessageMedia(chat,id,media,options){edits.push([chat,id,media,options]);return {message_id:id,chat:{id:chat}};}};
  const x=callbackContext({token:ticket.token,action:'card',kind:'text',text:GROUP_CAPTION,api});
  await actions.handle(x.ctx);
  assert.equal(checks,1);
  assert.deepEqual(renders,[[{first_name:'Álex Torres',username:'alex_demo'},{groupRole:'Miembro'}]]);
  assert.deepEqual(edits[0].slice(0,2),[CHAT,77]);
  assert.equal(edits[0][2].caption,GROUP_CAPTION);
  assert.deepEqual(edits[0][3].reply_markup.inline_keyboard[0].map(x=>x.text),['𝗩𝗘𝗥𝗜𝗙𝗜𝗖𝗔𝗥','𝗣𝗘𝗥𝗙𝗜𝗟']);
  assert.equal(edits[0][3].reply_markup.inline_keyboard[0][1].url,'https://t.me/alex_demo');
  assert.doesNotMatch(edits[0][2].caption,/ID de Telegram:|203/);
});

test('private text first fetches own avatar on TARJETA only and retains exact caption even after prior verify',async()=>{
  let avatars=0,rendered=[],media=[];
  const actions=createProfileActions({
    authorizeGroup:async()=>{throw Error('No group query');},
    ownAvatar:async(ctx)=>{avatars++;assert.equal(ctx.from.id,SELF.id);return Buffer.from('fixture');},
    renderCard:async(user,options)=>{rendered.push([user,options]);return Buffer.from([255,216,255]);},
    makeInput:v=>v
  });
  const ticket=actions.prepare(privateContext().ctx,SELF,{showOwnId:true,kind:'text'});
  bindText(actions,ticket,PRIVATE_TEXT);
  let expanded;
  const api={
    async editMessageText(chat,id,text,options){expanded=text;assert.equal(options.reply_markup.inline_keyboard[0][0].text,'𝗧𝗔𝗥𝗝𝗘𝗧𝗔');return true;},
    async editMessageMedia(chat,id,data,options){media.push([chat,id,data,options]);return true;},
    async editMessageCaption(){return true;}
  };
  const v=callbackContext({token:ticket.token,action:'verify',chatId:SELF.id,scope:'private',kind:'text',text:PRIVATE_TEXT,api});
  await actions.handle(v.ctx);assert.equal(avatars,0);assert.equal(rendered.length,0);
  const x=callbackContext({token:ticket.token,action:'card',chatId:SELF.id,scope:'private',kind:'text',text:expanded,api});
  await actions.handle(x.ctx);assert.equal(avatars,1);
  assert.deepEqual(rendered,[[{first_name:'Lucía Mendoza',username:'lucia_demo',id:SELF.id},{showOwnId:true,avatar:Buffer.from('fixture')}]]);
  assert.equal(media[0][2].caption,expanded);
  assert.deepEqual(media[0][3].reply_markup.inline_keyboard[0].map(x=>x.text),['𝗢𝗖𝗨𝗟𝗧𝗔𝗥','𝗣𝗘𝗥𝗙𝗜𝗟']);
});

test('unauthorized, expired, changed or failed card request never publishes new media or loses text',async()=>{
  let clock=0,allow=true,renders=0,media=0;
  const actions=createProfileActions({now:()=>clock,authorizeGroup:async()=>allow?'Miembro':null,
    renderCard:async()=>{renders++;return Buffer.from([255,216,255]);},makeInput:v=>v});
  const ticket=actions.prepare(groupContext().ctx,OTHER,{groupRole:'Miembro',kind:'text'});bindText(actions,ticket);
  const api={async editMessageMedia(){media++;throw Error('unsupported');}};
  for(const bad of [{actor:OTHER},{chatId:-999},{messageId:88},{author:SELF},{text:GROUP_CAPTION+' altered'}]){
    const x=callbackContext({token:ticket.token,action:'card',kind:'text',text:GROUP_CAPTION,api,...bad});
    await actions.handle(x.ctx);
  }
  assert.equal(renders,0);assert.equal(media,0);
  allow=false;
  const denied=callbackContext({token:ticket.token,action:'card',kind:'text',text:GROUP_CAPTION,api});
  await actions.handle(denied.ctx);assert.equal(renders,0);assert.equal(media,0);
  allow=true;
  const failed=callbackContext({token:ticket.token,action:'card',kind:'text',text:GROUP_CAPTION,api});
  await actions.handle(failed.ctx);assert.equal(renders,1);assert.equal(media,1);
  assert.match(failed.alerts[0].text,/No se pudo mostrar/);
  let verified=false;
  const retry=callbackContext({token:ticket.token,action:'verify',kind:'text',text:GROUP_CAPTION,
    api:{async editMessageText(){verified=true;return true;}}});
  await actions.handle(retry.ctx);assert.equal(verified,true);
  clock=3*60*1000+1;
  const late=callbackContext({token:ticket.token,action:'card',kind:'text',text:GROUP_CAPTION,api});
  await actions.handle(late.ctx);assert.equal(renders,1);assert.equal(media,1);
});


test('native text presentation preserves styled Unicode and emoji with exact UTF-16 entity spans',()=>{
  const user={...SELF,first_name:'꧁𝗟𝘂𝗰𝗶́𝗮 🪽👩‍💻 <b>&_',last_name:'Álex  𝕋𝕠𝕣𝕣𝕖𝕤',username:'lucia_demo'};
  const view=profilePresentation(user,{showOwnId:true});
  assert.equal(view.text.split('\n')[1],'Nombre: '+user.first_name+' '+user.last_name);
  const slices=view.entities.map(e=>[e.type,view.text.slice(e.offset,e.offset+e.length)]);
  assert.deepEqual(slices,[
    ['bold','MI PERFIL PERSONAL'],['bold','Nombre:'],['bold','Usuario:'],['code','@lucia_demo'],
    ['bold','ID de Telegram:'],['code','101'],['bold',STATUS_HEADING],
    ['bold','Rol en grupo:'],['italic','No consultado'],['bold','Verificación:'],
    ['italic','No consultada'],['italic','Vista privada · Solo datos de tu cuenta de Telegram.'],
  ]);
  const username=view.entities.find(e=>e.type==='code');
  assert.equal(username.offset,view.text.indexOf('@lucia_demo'));
  assert.ok(username.offset>Array.from(view.text.slice(0,username.offset)).length);
  for(const [index,e] of view.entities.entries()){
    assert.ok(e.offset>=0&&e.length>0&&e.offset+e.length<=view.text.length);
    if(index)assert.ok(view.entities[index-1].offset+view.entities[index-1].length<=e.offset);
  }
  const group=profilePresentation({...user,id:9876543210},{groupRole:'Miembro'});
  assert.doesNotMatch(group.text,/9876543210|ID de Telegram/);
  assert.deepEqual(group.entities.filter(e=>e.type==='code').map(e=>group.text.slice(e.offset,e.offset+e.length)),['@lucia_demo']);
  const expanded=group.text+'\n\nMEMBRESÍA ACTUAL\nEstado: Confirmada en este grupo.\nRol general: Miembro.';
  const expandedEntities=profileTextEntities(expanded);
  assert.deepEqual(expandedEntities.slice(0,group.entities.length),group.entities);
  assert.deepEqual(expandedEntities.slice(group.entities.length).map(e=>[e.type,expanded.slice(e.offset,e.offset+e.length)]),
    [['bold','MEMBRESÍA ACTUAL'],['bold','Estado:'],['italic','Confirmada en este grupo.'],['bold','Rol general:'],['italic','Miembro.']]);
});

test('special name text to on-demand card keeps original text/entities and no HTML parsing',async()=>{
  const user={...SELF,first_name:'𝗦𝘁𝗮𝗿 🦅 <a>',last_name:'Álex'};
  const view=profilePresentation(user,{showOwnId:true});
  let edited;
  const actions=createProfileActions({ownAvatar:async()=>null,renderCard:async u=>{
    assert.equal(u.first_name,user.first_name+' '+user.last_name);
    return Buffer.from([255,216,255]);
  },makeInput:v=>v});
  const {ctx}=privateContext({from:user});
  const ticket=actions.prepare(ctx,user,{showOwnId:true,kind:'text'});
  actions.bind(ticket,{message_id:77,chat:{id:user.id},from:BOT,text:view.text},{kind:'text',text:view.text});
  const callback=callbackContext({token:ticket.token,action:'card',chatId:user.id,scope:'private',actor:user,
    kind:'text',text:view.text,api:{async editMessageMedia(chat,id,media){edited=media;return true;}}});
  await actions.handle(callback.ctx);
  assert.equal(edited.caption,view.text);
  assert.deepEqual(edited.caption_entities,view.entities);
  assert.equal(edited.parse_mode,undefined);
});


test('/mi is the sole registered dedicated own-profile command', () => {
  const {register}=require('../src/modules/selfProfile/handler');
  const commands=[];
  register({command:(name)=>commands.push(name),callbackQuery:()=>{}});
  assert.deepEqual(commands,['mi',['info','ficha']]);
});
