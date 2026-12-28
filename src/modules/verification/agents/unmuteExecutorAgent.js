// ══════
// ⟡ Sub-Agente 4: UnmuteExecutorAgent (Ejecutor de Desmuteo & Persistencia)
//   Desmuteo multi-método (Telegram 6.5+), registro en Postgres y auto-limpieza
// ══════

const db = require('../../../database/postgres');
const redisDb = require('../../../database/redis');

class UnmuteExecutorAgent {
  /**
   * Ejecuta el desmuteo del miembro utilizando permisos independientes y fallback.
   */
  static async executeUnmute(api, chatId, userId) {
    if (!chatId || !userId) return false;

    try {
      const group = await api.getChat(chatId);
      const member = await api.getChatMember(chatId, userId);
      if (member?.status === 'member' || member?.status === 'administrator' || member?.status === 'creator') return true;
      if (member?.status !== 'restricted' || member.is_member !== true || !group?.permissions) return false;
      // Restore the group's baseline; do not grant privileges above the group defaults.
      await api.restrictChatMember(chatId, userId, group.permissions, { use_independent_chat_permissions: true });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Registra y persiste la verificación en Base de Datos y Caché.
   */
  static async persistVerification(userId, tenantId = null) {
    const tenantKey = tenantId || 'global';
    try {
      // Guardar en Redis por 30 días
      await redisDb.setCache(`verified_user:${tenantKey}:${userId}`, true, 86400 * 30);
      if (tenantKey === 'global') {
        await redisDb.setCache(`verified_user:${userId}`, true, 86400 * 30);
      }
      // Marcar en PostgreSQL
      if (tenantKey === 'global') await db.verifyUser(userId);
    } catch (err) {
      console.warn('⟡ [UnmuteExecutorAgent] Error persistiendo verificación:', err.message);
    }
  }

  /**
   * Programa el auto-borrado de un mensaje temporal para mantener limpios los grupos.
   */
  static scheduleMessageDeletion(api, chatId, messageId, delayMs = 15000) {
    if (!api || !chatId || !messageId) return;
    setTimeout(async () => {
      try {
        await api.deleteMessage(chatId, messageId);
      } catch {}
    }, delayMs);
  }
}

module.exports = UnmuteExecutorAgent;

