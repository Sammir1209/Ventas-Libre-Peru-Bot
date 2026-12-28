'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { MANUAL_REVIEW_NOTICE, quietHoursStatus, snapshotDefaultPermissions,
  reviewQuietHours } = require('../../src/modules/moderation/quietHours');

const CHAT_ID = -1001234567890;
const BOT_ID = 12345;
const SETTINGS = { night_mode_enabled: true, night_mode_start: '23:00', night_mode_end: '07:00' };
const NOW = new Date('2026-12-28T05:00:00Z'); // 00:00 in Lima
const DEFAULTS = Object.freeze({
  can_send_messages: false, can_send_photos: true,
  can_invite_users: false, can_pin_messages: true, can_edit_tag: false,
  can_future_feature: true,
});

function mock(overrides = {}) {
  const calls = [];
  const api = {
    async getChat(chatId) {
      calls.push(['getChat', chatId]); return { id: CHAT_ID, type: 'supergroup', permissions: DEFAULTS };
    },
    async getMe() { calls.push(['getMe']); return { id: BOT_ID, is_bot: true }; },
    async getChatMember(chatId, userId) {
      calls.push(['getChatMember', chatId, userId]);
      return { status: 'administrator', user: { id: BOT_ID }, can_restrict_members: true };
    },
    // Any attempted mutation fails the test; calls also allow explicit verification.
    async setChatPermissions(...args) { calls.push(['setChatPermissions', ...args]); throw Error('Unexpected write'); },
    async restrictChatMember(...args) { calls.push(['restrictChatMember', ...args]); throw Error('Unexpected write'); },
    ...overrides,
  };
  return { api, calls };
}

const options = api => ({ api, chatId: CHAT_ID, configuredGroupId: CHAT_ID,
  authorized: true, settings: SETTINGS, now: NOW });

test('disabled and invalid schedules never activate, including ambiguous or missing bounds', () => {
  assert.equal(quietHoursStatus({}), 'disabled');
  assert.equal(quietHoursStatus({ night_mode_enabled: 'true' }), 'disabled');
  for (const night_mode_start of [undefined, '25:00', '07:00', '22:60', '2:00']) {
    assert.equal(quietHoursStatus({ ...SETTINGS, night_mode_start }, NOW), 'invalid');
  }
});

test('Lima time boundaries handle midnight and normal daytime hours', () => {
  const at = iso => quietHoursStatus(SETTINGS, new Date(iso));
  assert.equal(at('2026-12-29T04:00:00Z'), 'inside'); // 23:00
  assert.equal(at('2026-12-29T05:00:00Z'), 'inside'); // 00:00
  assert.equal(at('2026-12-29T11:59:00Z'), 'inside'); // 06:59
  assert.equal(at('2026-12-29T12:00:00Z'), 'outside'); // 07:00
  assert.equal(quietHoursStatus({ ...SETTINGS, night_mode_start: '09:00', night_mode_end: '10:00' },
    new Date('2026-12-29T14:00:00Z')), 'inside');
});

test('exact observed permissions preserve false, omissions and future fields; invalid snapshot rejected', () => {
  const copy = snapshotDefaultPermissions(DEFAULTS);
  assert.deepEqual(copy, DEFAULTS);
  assert.notEqual(copy, DEFAULTS);
  assert.equal('can_send_audios' in copy, false);
  assert.equal(Object.isFrozen(copy), true);
  assert.equal(snapshotDefaultPermissions({}), null);
  assert.equal(snapshotDefaultPermissions({ can_send_messages: 'false' }), null);
  assert.equal(snapshotDefaultPermissions(null), null);
});

test('only explicitly opted-in and authorized configured single group may be read', async () => {
  const { api, calls } = mock();
  for (const extra of [{ authorized: false }, { configuredGroupId: -10012 }, { chatId: 12345 },
    { chatId: 'bad' }, { settings: { ...SETTINGS, night_mode_enabled: false } }]) {
    const result = await reviewQuietHours({ ...options(api), ...extra });
    assert.ok(['not_authorized', 'disabled'].includes(result.status));
    assert.equal(result.autoRestore, false);
  }
  assert.deepEqual(calls, []);
});

test('single authorized group inspection returns current defaults, not a claimed historical baseline', async () => {
  const { api, calls } = mock();
  const result = await reviewQuietHours(options(api));
  assert.equal(result.status, 'manual_review');
  assert.equal(result.schedule, 'inside');
  assert.deepEqual(result.observedDefaults, DEFAULTS);
  assert.equal(result.historicalBaseline, null);
  assert.equal(result.autoPermissionChanges, false);
  assert.equal(result.autoRestore, false);
  assert.match(result.notice, /revisa el historial/i);
  assert.equal(result.notice, MANUAL_REVIEW_NOTICE);
  assert.deepEqual(calls, [['getChat', CHAT_ID], ['getMe'], ['getChatMember', CHAT_ID, BOT_ID]]);
});

test('missing provenance, non-group chat, inadequate bot rights or API error fail closed', async () => {
  const cases = [
    [{ getChat: async () => ({ id: CHAT_ID, type: 'channel' }) }, 'not_group'],
    [{ getChat: async () => ({ id: -10012, type: 'supergroup' }) }, 'not_group'],
    [{ getMe: async () => ({ id: 22, is_bot: false }) }, 'missing_bot_identity'],
    [{ getChatMember: async () => ({ status: 'member', user: { id: BOT_ID } }) }, 'missing_bot_permission'],
    [{ getChatMember: async () => ({ status: 'administrator', user: { id: BOT_ID }, can_restrict_members: false }) },
      'missing_bot_permission'],
    [{ getChat: async () => ({ id: CHAT_ID, type: 'supergroup' }) }, 'missing_permissions'],
    [{ getChat: async () => { throw Error('API unavailable'); } }, 'api_error'],
  ];
  for (const [overrides, status] of cases) {
    const { api, calls } = mock(overrides);
    const result = await reviewQuietHours(options(api));
    assert.equal(result.status, status);
    assert.equal(result.autoRestore, false);
    assert.equal(result.historicalBaseline, null);
    assert.equal('observedDefaults' in result, false);
    assert.ok(calls.every(([name]) => ['getChat', 'getMe', 'getChatMember'].includes(name)));
  }
});

test('even a matching snapshot after an administrative edit never authorizes automatic restoration', async () => {
  let current = DEFAULTS;
  const { api, calls } = mock({ getChat: async () =>
    ({ id: CHAT_ID, type: 'supergroup', permissions: current }) });
  const before = await reviewQuietHours(options(api));
  current = { ...DEFAULTS, can_pin_messages: false };
  const edited = await reviewQuietHours(options(api));
  current = DEFAULTS; // an intermediate change cannot be proved absent by equality
  const after = await reviewQuietHours({ ...options(api), now: new Date('2026-12-29T12:00:00Z') });
  assert.notDeepEqual(edited.observedDefaults, before.observedDefaults);
  assert.deepEqual(after.observedDefaults, before.observedDefaults);
  assert.equal(after.autoRestore, false);
  assert.equal(after.historicalBaseline, null);
  assert.ok(calls.every(([name]) => !name.startsWith('set') && !name.startsWith('restrict')));
});

test('scheduler registers only existing notice timer; no quiet-hours permission timer or API calls', () => {
  const path = require.resolve('../../src/modules/moderation/scheduler');
  const realLoad = Module._load;
  const realInterval = global.setInterval;
  const intervals = [];
  const apiCalls = [];
  try {
    Module._load = function(request, parent, ...rest) {
      if (parent?.filename === path && ['../../config/env', '../../database/postgres',
        '../../database/redis', '../../utils/templates'].includes(request)) return {};
      return realLoad.call(this, request, parent, ...rest);
    };
    global.setInterval = (fn, delay) => { intervals.push([fn, delay]); return {}; };
    const scheduler = require(path);
    scheduler.startPeriodicNoticeScheduler({
      on() {},
      api: new Proxy({}, { get(_, key) { apiCalls.push(key); throw Error('Unexpected API call'); } }),
    });
    assert.equal(intervals.length, 1);
    assert.equal(intervals[0][1], 20 * 60 * 1000);
    assert.deepEqual(apiCalls, []);
  } finally {
    Module._load = realLoad;
    global.setInterval = realInterval;
    delete require.cache[path];
  }
});
