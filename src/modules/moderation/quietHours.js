'use strict';

/**
 * Manual review only. The Bot API returns current defaults, without a
 * revision/precondition for setting them. Equality now cannot distinguish
 * an administrator's intervening edit followed by a return to prior values.
 * There is intentionally NO automatic permission writer or restoration.
 */
const MANUAL_REVIEW_NOTICE =
  'Horario de silencio: sin cambios automáticos de permisos. Revisa el historial ' +
  'administrativo y los permisos actuales del grupo antes de modificarlos manualmente.';

function normalizeGroupId(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id < 0 ? id : null;
}

function minutesOfDay(value) {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hour, minute] = value.split(':').map(Number);
  return hour < 24 && minute < 60 ? hour * 60 + minute : null;
}

function quietHoursStatus(settings, now = new Date()) {
  if (settings?.night_mode_enabled !== true) return 'disabled';
  const start = minutesOfDay(settings.night_mode_start);
  const end = minutesOfDay(settings.night_mode_end);
  // No fallback to an assumed time; equal bounds are also ambiguous.
  if (start === null || end === null || start === end ||
      !(now instanceof Date) || !Number.isFinite(now.getTime())) return 'invalid';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const hour = Number(parts.find(part => part.type === 'hour')?.value);
  const minute = Number(parts.find(part => part.type === 'minute')?.value);
  const current = hour * 60 + minute;
  if (!Number.isFinite(current)) return 'invalid';
  const inside = start < end
    ? current >= start && current < end
    : current >= start || current < end;
  return inside ? 'inside' : 'outside';
}

/**
 * Copy exactly the returned booleans, including false and future can_* fields.
 * Do not fill omitted optional fields with defaults, or convert values.
 * An observed snapshot is not proof of an historical pre-lock baseline.
 */
function snapshotDefaultPermissions(permissions) {
  if (!permissions || typeof permissions !== 'object' || Array.isArray(permissions)) return null;
  const entries = Object.entries(permissions);
  if (entries.length === 0 ||
      entries.some(([key, value]) => !/^can_[a-z_]+$/.test(key) || typeof value !== 'boolean')) {
    return null;
  }
  return Object.freeze(Object.fromEntries(entries));
}

function manualResult(status, extra = {}) {
  return {
    status,
    autoPermissionChanges: false,
    autoRestore: false,
    historicalBaseline: null,
    ...extra,
  };
}

/**
 * An opt-in, read-only review for ONE group. The calling administrative feature
 * must authorize the real requester and obtain the configured numeric group
 * ID from trusted configuration before passing authorized: true. Do not call
 * from a scheduler, or for every registered group.
 * Checks only the bot's own Telegram rights; reads no other member records.
 */
async function reviewQuietHours({ api, chatId, configuredGroupId, authorized = false,
  settings, now = new Date() } = {}) {
  const target = normalizeGroupId(chatId);
  if (authorized !== true || target === null || target !== normalizeGroupId(configuredGroupId)) {
    return manualResult('not_authorized');
  }
  const schedule = quietHoursStatus(settings, now);
  if (schedule === 'disabled' || schedule === 'invalid') return manualResult(schedule);
  try {
    const chat = await api.getChat(target);
    if (normalizeGroupId(chat?.id) !== target ||
        !['group', 'supergroup'].includes(chat?.type)) {
      return manualResult('not_group');
    }
    const self = await api.getMe();
    if (self?.is_bot !== true || !Number.isSafeInteger(self.id) || self.id <= 0) {
      return manualResult('missing_bot_identity');
    }
    const member = await api.getChatMember(target, self.id);
    if (member?.user?.id !== self.id ||
        member?.status !== 'administrator' ||
        member?.can_restrict_members !== true) {
      return manualResult('missing_bot_permission');
    }
    const observedDefaults = snapshotDefaultPermissions(chat.permissions);
    if (!observedDefaults) return manualResult('missing_permissions');
    return manualResult('manual_review', {
      schedule,
      observedDefaults,
      observedAt: now.toISOString(),
      notice: MANUAL_REVIEW_NOTICE,
    });
  } catch {
    // Never infer permissions from a partial/failed read, or retry writes.
    return manualResult('api_error');
  }
}

module.exports = {
  MANUAL_REVIEW_NOTICE,
  quietHoursStatus,
  snapshotDefaultPermissions,
  reviewQuietHours,
};
