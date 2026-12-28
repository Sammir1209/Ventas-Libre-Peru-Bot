'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { register, renderStaffOrientation } = require('../src/modules/staff/list');

test('staff orientation displays only neutral help and escapes the community name', () => {
  const text = renderStaffOrientation('𝗚𝗿𝘂𝗽𝗼 <equipo> & amigos');
  assert.match(text, /𝗦𝗧𝗔𝗙𝗙 𝗢𝗙𝗜𝗖𝗜𝗔𝗟/);
  assert.match(text, /𝗚𝗿𝘂𝗽𝗼 &lt;equipo&gt; &amp; amigos/);
  assert.match(text, /\/rules/);
  assert.match(text, /información del grupo en Telegram/);
  assert.doesNotMatch(text, /tg:\/\/user\?id=|reputación|compra|venta|100%|tratoadm|guiatrato/i);
  assert.match(renderStaffOrientation(), /Ventas Libres Perú/);
  assert.ok(renderStaffOrientation('a'.repeat(20_000)).length < 1300);
});

test('staff command sends escaped HTML and existing close route without any identity or API lookup', async () => {
  const handlers = {}, callbacks = {}, effects = [];
  register({
    command: (name, fn) => { handlers[name] = fn; },
    callbackQuery: (name, fn) => { callbacks[name] = fn; },
  });
  const ctx = {
    tenant: { community_name: '<Comunidad>' },
    get api() { throw Error('No Telegram API lookup was authorized'); },
    get from() { throw Error('No caller identity is necessary'); },
    reply: async (...args) => { effects.push(args); },
  };
  await handlers.staff(ctx);
  assert.equal(effects.length, 1);
  assert.match(effects[0][0], /&lt;Comunidad&gt;/);
  assert.equal(effects[0][1].parse_mode, 'HTML');
  assert.deepEqual(effects[0][1].reply_markup.inline_keyboard, [[{
    text: '𝗖𝗘𝗥𝗥𝗔𝗥', callback_data: 'staff_close', style: 'danger',
  }]]);
  let answer = 0, deleted = 0;
  await callbacks.staff_close({
    answerCallbackQuery: async () => answer++,
    deleteMessage: async () => deleted++,
  });
  assert.equal(answer, 1);
  assert.equal(deleted, 1);
});
