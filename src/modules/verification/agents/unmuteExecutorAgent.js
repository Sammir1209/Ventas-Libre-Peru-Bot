// ══════
// ⟡ Sub-Agente 4: UnmuteExecutorAgent (Ejecutor de Desmuteo & Persistencia)
//   Desmuteo multi-método (Telegram 6.5+), registro en Postgres y auto-limpieza
// ══════

const db = require('../../../database/postgres');
const redisDb = require('../../../database/redis');

class UnmuteExecutorAgent {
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

