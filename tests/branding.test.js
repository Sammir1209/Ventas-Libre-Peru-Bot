'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Bot, InputFile } = require('grammy');
const { register } = require('../src/modules/branding/handler');

const owner = { id: 101, is_bot: false, first_name: 'Ana' };
const other = { id: 102, is_bot: false, first_name: 'Luis' };
const info = { id: 999, is_bot: true, first_name: 'Bot', username: 'example_brand_bot',
  can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false };
const group = { id: -100111, type: 'supergroup', title: 'Pruebas' };
const otherGroup = { id: -100222, type: 'supergroup', title: 'Otra' };
const privateChat = user => ({ id: user.id, type: 'private', first_name: user.first_name });
const admin = { status: 'administrator', can_change_info: true };
const member = { status: 'member' };
const unauthorizedAdmin = { status: 'administrator', can_change_info: false };

function fixture({ tenant = null } = {}) {
  const bot = new Bot('999:synthetic-only', { botInfo: info });
  const calls = [];
  const members = new Map([[info.id, admin], [owner.id, admin], [other.id, member]]);
  let updates = 0, messages = 20, failMembership = false, failPhoto = false;
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload });
    if (method === 'getChatMember') {
      if (failMembership) return { ok: false, error_code: 400, description: 'synthetic lookup failure' };
      return { ok: true, result: members.get(payload.user_id) || member };
    }
    if (['sendMessage', 'sendPhoto'].includes(method)) {
      return { ok: true, result: { message_id: ++messages, date: 1, chat: { id: payload.chat_id }, from: info } };
    }
    if (['setChatPhoto', 'setMyProfilePhoto'].includes(method) && failPhoto) {
      return { ok: false, error_code: 400, description: 'synthetic photo failure' };
    }
    if (['answerCallbackQuery', 'editMessageReplyMarkup', 'setChatPhoto', 'setMyProfilePhoto'].includes(method)) {
      return { ok: true, result: true };
    }
    throw new Error(`Unexpected mock API call: ${method}`);
  });
  if (tenant) bot.use((ctx, next) => { ctx.tenant = tenant; return next(); });
  register(bot);
  const command = async (chat = group, from = owner, command = '/logo') => bot.handleUpdate({
    update_id: ++updates,
    message: { message_id: updates, date: 1, chat, from, text: command,
      entities: [{ type: 'bot_command', offset: 0, length: command.length }] },
  });
  const latest = method => calls.filter(x => x.method === method).at(-1)?.payload;
  const menuId = () => messages;
  const act = (data, messageId = messages, chat = group, from = owner) => bot.handleUpdate({
    update_id: ++updates,
    callback_query: { id: String(updates), from, chat_instance: 'synthetic', data,
      message: { message_id: messageId, date: 1, chat, from: info } },
  });
  const selectData = (index = 0) => latest('sendMessage').reply_markup.inline_keyboard[index][0].callback_data;
  const confirmData = (index = 0) => latest('sendPhoto').reply_markup.inline_keyboard[index][0].callback_data;
  const mutations = () => calls.filter(x => ['setChatPhoto', 'setMyProfilePhoto'].includes(x.method));
  return {
    command, act, latest, menuId, selectData, confirmData, mutations, members, calls,
    failMembership: () => { failMembership = true; },
    failPhoto: () => { failPhoto = true; },
  };
}

test('group /logo previews first; only the initiating admin can confirm once', async () => {
  const f = fixture();
  await f.command();
  const menuId = f.menuId();
  assert.deepEqual(f.latest('sendMessage').reply_markup.inline_keyboard.flat().map(b=>b.text),['🎆 𝗔𝗡̃𝗢 𝗡𝗨𝗘𝗩𝗢 𝟮𝟬𝟮𝟳','🛒 𝗖𝗟𝗔́𝗦𝗜𝗖𝗢','𝗖𝗔𝗡𝗖𝗘𝗟𝗔𝗥']);
  await f.act(f.selectData(), menuId);
  const previewId = f.menuId(), confirm = f.confirmData();
  assert.ok(f.latest('sendPhoto').photo instanceof InputFile);
  assert.deepEqual(f.latest('sendPhoto').reply_markup.inline_keyboard.flat().map(b=>b.text),['✅ 𝗖𝗢𝗡𝗙𝗜𝗥𝗠𝗔𝗥','𝗖𝗔𝗡𝗖𝗘𝗟𝗔𝗥']);
  assert.equal(f.latest('sendPhoto').photo.filename, 'VLP-Ano-Nuevo-2027-Edicion.png');
  assert.equal(f.mutations().length, 0);
  await f.act(confirm, previewId, group, other);
  await f.act(confirm, previewId, otherGroup);
  await f.act(confirm, menuId);
  assert.equal(f.mutations().length, 0);
  await Promise.all([f.act(confirm, previewId), f.act(confirm, previewId)]);
  assert.equal(f.mutations().length, 1);
  const { method, payload } = f.mutations()[0];
  assert.equal(method, 'setChatPhoto');
  assert.equal(payload.chat_id, group.id);
  assert.ok(payload.photo instanceof InputFile);
  assert.equal(payload.photo.filename, 'VLP-Ano-Nuevo-2027-Edicion.png');
  assert.match(f.latest('sendMessage').text, /actualizada/);
});

test('cancellation and replaced menus never mutate a profile', async () => {
  const f = fixture();
  await f.command();
  const oldId = f.menuId(), oldSelect = f.selectData();
  await f.command();
  await f.act(oldSelect, oldId);
  assert.equal(f.calls.filter(x => x.method === 'sendPhoto').length, 0);
  await f.act(f.selectData(1), f.menuId());
  assert.equal(f.latest('sendPhoto').photo.filename, 'VLP-Identidad-2027.png');
  const previewId = f.menuId(), confirm = f.confirmData(), cancel = f.confirmData(1);
  await f.act(cancel, previewId);
  await f.act(confirm, previewId);
  assert.equal(f.mutations().length, 0);
});

test('confirmation fails closed if either group admin loses edit rights', async () => {
  for (const id of [owner.id, info.id]) {
    const f = fixture();
    await f.command();
    await f.act(f.selectData(), f.menuId());
    const confirm = f.confirmData();
    f.members.set(id, unauthorizedAdmin);
    await f.act(confirm, f.menuId());
    assert.equal(f.mutations().length, 0);
  }
});

test('non-admin and membership lookup error fail closed before displaying menu', async () => {
  const f = fixture();
  await f.command(group, other);
  assert.match(f.latest('sendMessage').text, /administradores/);
  assert.equal(f.latest('sendMessage').reply_markup, undefined);
  f.failMembership();
  await f.command();
  assert.equal(f.latest('sendMessage').reply_markup, undefined);
  assert.equal(f.mutations().length, 0);
});

test('a private bot profile change requires explicitly configured owner', async () => {
  const previous = process.env.OWNER_IDS;
  try {
    process.env.OWNER_IDS = JSON.stringify([owner.id]);
    const f = fixture();
    await f.command(privateChat(other), other);
    assert.match(f.latest('sendMessage').text, /propietario/);
    await f.command(privateChat(owner), owner, '/identidad');
    await f.act(f.selectData(1), f.menuId(), privateChat(owner));
    assert.equal(f.mutations().length, 0);
    await f.act(f.confirmData(), f.menuId(), privateChat(owner));
    const { method, payload } = f.mutations()[0];
    assert.equal(method, 'setMyProfilePhoto');
    assert.equal(payload.photo.type, 'static');
    assert.ok(payload.photo.photo instanceof InputFile);

    const tenant = fixture({ tenant: { id: 1, owner_ids: [other.id] } });
    await tenant.command(privateChat(owner), owner);
    assert.equal(tenant.latest('sendMessage').reply_markup, undefined);
    const noTenantOwner = fixture({ tenant: { id: 2, owner_ids: [] } });
    await noTenantOwner.command(privateChat(owner), owner);
    assert.equal(noTenantOwner.latest('sendMessage').reply_markup, undefined);
    delete process.env.OWNER_IDS;
    const missingConfig = fixture();
    await missingConfig.command(privateChat(owner), owner);
    assert.equal(missingConfig.latest('sendMessage').reply_markup, undefined);
  } finally {
    if (previous === undefined) delete process.env.OWNER_IDS;
    else process.env.OWNER_IDS = previous;
  }
});

test('Telegram error is reported accurately without replay or false success', async () => {
  const f = fixture();
  await f.command();
  await f.act(f.selectData(), f.menuId());
  const confirm = f.confirmData(), previewId = f.menuId();
  f.failPhoto();
  await f.act(confirm, previewId);
  assert.match(f.latest('sendMessage').text, /no confirmó/i);
  assert.doesNotMatch(f.latest('sendMessage').text, /synthetic/);
  await f.act(confirm, previewId);
  assert.equal(f.mutations().length, 1);
});

test('expired menu cannot be used for a preview or profile update', async t => {
  const f = fixture();
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  await f.command();
  const id = f.menuId(), data = f.selectData();
  now += 5 * 60 * 1000 + 1;
  await f.act(data, id);
  assert.equal(f.calls.filter(x => x.method === 'sendPhoto').length, 0);
  assert.equal(f.mutations().length, 0);
});

test('new seasonal preset is a compact square PNG; original card asset remains separate', () => {
  const directory=path.join(__dirname,'../src/assets/branding');
  const data=fs.readFileSync(path.join(directory,'VLP-Ano-Nuevo-2027-Edicion.png'));
  assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(data.readUInt32BE(16),1024);
  assert.equal(data.readUInt32BE(20),1024);
  assert.ok(data.length<1500000);
  assert.ok(fs.existsSync(path.join(directory,'VLP-Ano-Nuevo-2027.png')));
  assert.notDeepEqual(data,fs.readFileSync(path.join(directory,'VLP-Ano-Nuevo-2027.png')));
});
