const config = require('../../config/env');
const db = require('../../database/postgres');
const redisDb = require('../../database/redis');
const templates = require('../../utils/templates');
const { CB, SYM } = require('../../config/constants');
const { welcomeKeyboard } = require('./keyboard');
const { escapeHtml, mentionFromData, getSuperscriptDate } = require('../../utils/formatting');
const { toMathBold } = require('../../utils/aesthetic');

// ── Sub-Agentes Especializados de Verificación ──
const SentinelAgent = require('./agents/sentinelAgent');
const UIAgent = require('./agents/uiAgent');
const presentation=require('../community/runtime');
const { resolveRequiredChats, verifyMembership, completeOnboarding, acquireVerificationLock } = require('./onboarding');
const UnmuteExecutorAgent = require('./agents/unmuteExecutorAgent');
const { applyOwnedRestriction, releaseOwnedRestriction, successfulRelease, createSpeakerReconciler, repairIndividual, keyFor } = require('./recovery');

// ══════
// ⟡ Módulo 1: Verificación de Membresía (Estilo Group Help Profesional)
// ══════

/**
 * Obtiene los canales/grupos requeridos para la verificación (desde BD o config).
 * Cachea en memoria por 5 minutos para velocidad.
 */
let _channelsCache = null;
let _channelsCacheTime = 0;
const CHANNELS_CACHE_TTL = 5 * 60 * 1000; // 5 min

function invalidateChannelsCache() {
  _channelsCache = null;
  _channelsCacheTime = 0;
}

function isChannelInaccessibleError(err) {
  const msg = err?.message || '';
  return (
    msg.includes('kicked') ||
    msg.includes('not a member') ||
    msg.includes('chat not found') ||
    msg.includes('Forbidden') ||
    msg.includes('CHAT_ADMIN_REQUIRED') ||
    msg.includes('403') ||
    msg.includes('chat_id is empty')
  );
}

function cleanChannelList(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(ch => String(ch).trim()).filter(Boolean))];
}

async function getChannelsToVerify(ctx = null) {
  if (ctx?.tenant) {
    return Array.isArray(ctx.tenant.channels_to_verify) ? ctx.tenant.channels_to_verify : [];
  }

  // Retornar cache si es reciente
  if (_channelsCache && (Date.now() - _channelsCacheTime) < CHANNELS_CACHE_TTL) {
    return cleanChannelList(_channelsCache);
  }

  try {
    const saved = await db.getSetting('channels_to_verify');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const cleaned = cleanChannelList(parsed);
        _channelsCache = cleaned;
        _channelsCacheTime = Date.now();
        return cleaned;
      }
    }
  } catch {}

  if (Array.isArray(config.CHANNELS_TO_VERIFY) && config.CHANNELS_TO_VERIFY.length > 0) {
    const cleaned = cleanChannelList(config.CHANNELS_TO_VERIFY);
    _channelsCache = cleaned;
    _channelsCacheTime = Date.now();
    return cleaned;
  }

  _channelsCache = [];
  _channelsCacheTime = Date.now();
  return [];
}

/**
 * Responde a un callback query de Telegram garantizando que el texto no supere 195 caracteres
 * y atrapando cualquier excepción para que el botón jamás quede cargando indefinidamente.
 */
async function safeAnswerCallback(ctx, options = {}) {
  try {
    const opts = typeof options === 'string' ? { text: options } : { ...options };
    if (opts.text) {
      opts.text = String(opts.text).slice(0, 195);
    }
    await ctx.answerCallbackQuery(opts);
  } catch (err) {
    console.warn('⟡ [safeAnswerCallback] Warning al responder callback:', err.message);
    try {
      await ctx.answerCallbackQuery({
        text: '⚠️ Comprobación completada. Revisa los canales oficiales.',
        show_alert: true,
      });
    } catch {
      try {
        await ctx.answerCallbackQuery().catch(() => {});
      } catch {}
    }
  }
}

/**
 * Obtiene el nombre real de la comunidad asegurando aislamiento multi-tenant
 * (prioriza el sub-bot activo sobre cualquier valor por defecto).
 */
async function resolveCommunityName(ctx) {
  if (ctx?.tenant?.community_name) {
    return ctx.tenant.community_name;
  }
  if (ctx?.me?.username && ctx.me.username.toLowerCase() !== (config.BOT_USERNAME || 'ventas_libres_peru_bot').toLowerCase()) {
    try {
      const allBots = await db.getAllSubBots();
      const found = allBots.find(b => b.bot_username?.toLowerCase() === ctx.me.username.toLowerCase());
      if (found?.community_name) return found.community_name;
    } catch {}
  }
  return ctx?.chat?.title || 'Ventas Libres Perú';
}

async function isRegisteredGroup(ctx, chatId) {
  try {
    const tenantId = ctx.tenant?.id || null;
    const groups = await db.getAllGroups(tenantId);
    if (!groups.some(g => Number(g.chat_id) === chatId && g.type !== 'channel'
        && (g.tenant_id == null ? tenantId == null : String(g.tenant_id) === String(tenantId)))) return false;
    const bot = await ctx.api.getChatMember(chatId, ctx.me?.id);
    return ['administrator','creator'].includes(bot?.status);
  } catch { return false; }
}
async function isManagedGroup(ctx, chatId) {
  if (chatId === config.ESCROW_GROUP_ID || chatId === config.STAFF_CHAT_ID) return false;
  try {
    const tenantId = ctx.tenant?.id || null;
    const disabled = await redisDb.getCache(`verify_disabled:${chatId}`);
    if (disabled === true) return false;
    if (disabled == null && await db.getSetting(`verify_disabled_${chatId}`,tenantId) === 'true') return false;
    return isRegisteredGroup(ctx, chatId);
  } catch { return false; }
}
const groupFolderLink = ctx => UIAgent.validFolderLink(ctx.tenant ? ctx.tenant.groups_folder_link : config.GROUPS_FOLDER_LINK);
const renderWelcome = ctx => UIAgent.renderSuccessMessage(ctx.from,ctx.tenant?.community_name || ctx.chat?.title || 'Comunidad');
const verifyRecoveryDependencies = {
  getChannels:getChannelsToVerify,
  cache:redisDb,
  getPending:db.getPendingVerification,
  addPending:db.addPendingVerification,
  removePending:db.removePendingVerification,
  persist:UnmuteExecutorAgent.persistVerification.bind(UnmuteExecutorAgent),
  renderWelcome,
  sendWelcome:ctx=>presentation.send(ctx,ctx.from,'verified'),
  renderPrompt:(ctx,chats)=>({
    text:UIAgent.renderWelcomeMessage(ctx.from,ctx.tenant?.community_name || ctx.chat?.title || 'Comunidad',chats),
    keyboard:UIAgent.renderWelcomeKeyboard(ctx.from.id,chats,groupFolderLink(ctx)),
  }),
};
const reconcileSpeaker = createSpeakerReconciler({...verifyRecoveryDependencies,isManagedGroup});
async function restoreOnlyVerification(ctx,userId) {
  return successfulRelease(await releaseOwnedRestriction(ctx,userId,redisDb));
}

function register(bot) {
  // ── Comando /verify (Activar / Desactivar Verificación en el Grupo) ──
  bot.command('verify', async (ctx) => {
    try {
      if (ctx.chat.type !== 'group' && ctx.chat.type !== 'supergroup') {
        return ctx.reply(
          `⟡ ✗ <i>Este comando solo puede ejecutarse dentro de un grupo o supergrupo para activar o suspender el filtro perimetral.</i>`,
          { parse_mode: 'HTML' }
        );
      }

      const userId = ctx.from.id;
      const isOwner = config.OWNER_IDS.includes(userId);
      const staffMember = await db.getStaffMember(userId);

      // Solo Owners o Staff pueden configurar
      if (!isOwner && !staffMember) {
        return ctx.reply(
          `⟡ ✗ <i>Solo miembros autorizados del Staff u Owners pueden modificar la verificación perimetral.</i>`,
          { parse_mode: 'HTML' }
        );
      }

      const chatId = ctx.chat.id;
      const key = `verify_disabled:${chatId}`;
      let isDisabled = await redisDb.getCache(key);
      if (isDisabled === null || isDisabled === undefined) {
        const savedSetting = await db.getSetting(`verify_disabled_${chatId}`);
        isDisabled = savedSetting === 'true';
      }

      if (isDisabled) {
        // Estaba desactivado -> Activar
        await redisDb.clearCache(key);
        await db.setSetting(`verify_disabled_${chatId}`, 'false');
        const dateFormatted = getSuperscriptDate();
        await ctx.reply(
          `<b>⟡ [SISTEMA DE VERIFICACIÓN] FILTRO ACTIVADO</b>\n` +
          `──────\n\n` +
          `〖❖〗 <b>Grupo:</b> <b>${escapeHtml(ctx.chat.title || 'Este grupo')}</b>\n` +
          `〖☾〗 <b>Estado:</b> ⊱ <code>ACTIVO & BLINDADO 🟢</code> ⊰\n` +
          `〖💾〗 <b>Base de Datos:</b> Sincronizado permanentemente en Supabase.\n\n` +
          `──────\n` +
          `<i>Todo nuevo miembro será silenciado preventivamente hasta unirse a los canales oficiales.</i>\n` +
          `${dateFormatted}`,
          { parse_mode: 'HTML' }
        );
      } else {
        // Estaba activado -> Desactivar
        await redisDb.setCache(key, true, 86400 * 365);
        await db.setSetting(`verify_disabled_${chatId}`, 'true');
        const dateFormatted = getSuperscriptDate();
        await ctx.reply(
          `<b>⟡ [SISTEMA DE VERIFICACIÓN] FILTRO SUSPENDIDO</b>\n` +
          `──────\n\n` +
          `〖❖〗 <b>Grupo:</b> <b>${escapeHtml(ctx.chat.title || 'Este grupo')}</b>\n` +
          `〖☾〗 <b>Estado:</b> ⊱ <code>DESACTIVADO 🔴</code> ⊰\n` +
          `〖💾〗 <b>Base de Datos:</b> Sincronizado permanentemente en Supabase.\n\n` +
          `──────\n` +
          `<i>Los nuevos miembros ya no serán silenciados al entrar.</i>\n` +
          `${dateFormatted}`,
          { parse_mode: 'HTML' }
        );
      }
    } catch (err) {
      console.error('⟡ Verificación: Error en /verify:', err.message);
    }
  });

  // ── Comando /set_canales_verificar o /set_canales (Configurar lista de canales requeridos) ──
  bot.command(['set_canales_verificar', 'set_canales', 'set_canales_verify'], async (ctx) => {
    try {
      const userId = ctx.from.id;
      if (!config.OWNER_IDS.includes(userId)) {
        return ctx.reply(`⟡ ✗ <i>Solo los <b>Owners Supremos</b> pueden configurar los canales de verificación obligatoria.</i>`, {
          parse_mode: 'HTML',
        });
      }

      const args = ctx.message.text.split(/\s+/).slice(1);
      const dateFormatted = getSuperscriptDate();
      if (args.length === 0) {
        return ctx.reply(
          `<b>⟡ [CANALES DE VERIFICACIÓN] CONFIGURACIÓN</b>\n` +
          `──────\n\n` +
          `〖❖〗 <b>Sintaxis:</b> <code>/set_canales [canal1] [canal2] [canal3]...</code>\n\n` +
          `〖💡〗 <b>Ejemplo:</b>\n` +
          `  <code>/set_canales @VentasLibresPeru @CanalRespaldo -1001234567890</code>\n\n` +
          `──────\n` +
          `⚠️ <i>El bot debe ser Administrador en todos los canales indicados para consultar membresías.</i>\n` +
          `${dateFormatted}`,
          { parse_mode: 'HTML' }
        );
      }

      // Guardar lista en BD e invalidar cache
      await db.setSetting('channels_to_verify', JSON.stringify(args));
      config.CHANNELS_TO_VERIFY = args;
      _channelsCache = args;
      _channelsCacheTime = Date.now();

      await ctx.reply(
        `<b>⟡ [CANALES REGISTRADOS] ${args.length} CANALES</b>\n` +
        `──────\n\n` +
        args.map((ch, i) => `〖✦〗 <b>${i + 1}.</b> <code>${escapeHtml(ch)}</code>`).join('\n') +
        `\n\n──────\n` +
        `✓ <i>Lista almacenada en base de datos perimetral.</i>\n` +
        `${dateFormatted}`,
        { parse_mode: 'HTML' }
      );
    } catch (err) {
      console.error('⟡ Error en /set_canales:', err.message);
      await ctx.reply(`⟡ ✗ Error guardando canales: ${err.message}`, { parse_mode: 'HTML' });
    }
  });

  // ── Comando /canales_verificar (Ver canales requeridos actuales) ──
  bot.command(['canales_verificar', 'ver_canales', 'canales_verify'], async (ctx) => {
    try {
      const channels = await getChannelsToVerify();
      const dateFormatted = getSuperscriptDate();
      if (channels.length === 0) {
        return ctx.reply(
          `<b>⟡ [CANALES DE VERIFICACIÓN] ESTADO</b>\n` +
          `──────\n\n` +
          `✗ No hay canales obligatorios registrados actualmente.\n` +
          `〖❖〗 Configúralos con: <code>/set_canales [canal1] [canal2]</code>\n\n` +
          `──────\n` +
          `${dateFormatted}`,
          { parse_mode: 'HTML' }
        );
      }

      const statusList = [];
      for (const ch of channels) {
        let lookupTarget = ch;
        let isKnownInvite = false;
        if (typeof ch === 'string' && (ch.includes('3My6QWWVjMw2Mzc8') || ch.includes('MADRE'))) {
          lookupTarget = -1002561445231;
          isKnownInvite = true;
        }

        try {
          const chat = await ctx.api.getChat(lookupTarget);
          const title = chat.title || (isKnownInvite ? 'Madre de las Ventas TV2' : ch);
          statusList.push(`  • <b>${escapeHtml(title)}</b> (${isKnownInvite ? '<code>Canal Madre TV2</code>' : `<code>${ch}</code>`})`);
        } catch (e) {
          if (isKnownInvite) {
            statusList.push(`  • <b>Madre de las Ventas TV2</b> (<code>https://t.me/+3My6QWWVjMw2Mzc8</code>)`);
          } else {
            statusList.push(`  • <code>${escapeHtml(ch)}</code> (<i>${e.message}</i>)`);
          }
        }
      }

      await ctx.reply(
        `⟡ <b>CANALES DE VERIFICACIÓN</b> ⊱ <code>OBLIGATORIOS</code> ⊰\n` +
        `══════\n\n` +
        `▸ <b>Total registrados:</b> <code>${channels.length} canales</code>\n\n` +
        statusList.join('\n') +
        `\n\n──────\n` +
        `▪ <i>Los nuevos miembros deben unirse a cada uno de ellos para desbloquear su chat.</i>`,
        { parse_mode: 'HTML' }
      );
    } catch (err) {
      console.error('⟡ Error en /canales_verificar:', err.message);
    }
  });

  // ── Función Universal para Procesar Nuevo Miembro ──
  async function handleNewMember(ctx, chat, user) {
    if (!chat || !user || user.is_bot) return;

    // Solo grupos y supergrupos
    if (chat.type !== 'group' && chat.type !== 'supergroup') return;

    const chatId = chat.id;
    const userId = user.id;
    const username = user.username || null;
    const firstName = user.first_name || 'Usuario';

    // ── 🛡️ CAPA 1 BLACKLIST DINÁMICO: Baneo inmediato de estafadores al ingresar ──
    try {
      const isBurned = await db.isUserBurned(userId, username);
      if (isBurned) {
        console.warn(`🚨 [BLACKLIST DINÁMICO] Intruso detectado intentando ingresar: ${userId} (@${username}) en chat ${chatId}`);
        try {
          await ctx.api.banChatMember(chatId, userId);
        } catch (banErr) {
          console.error('⟡ Error baneando estafador detectado:', banErr.message);
        }

        // Enviar alerta pública al grupo
        try {
          const userTag = username ? `@${username}` : `<b>${escapeHtml(firstName)}</b>`;
          const alertMsg =
            `${SYM.DIVIDER}\n` +
            `${SYM.ALERT} <b>ESTAFADOR DETECTADO Y EXPULSADO</b> ${SYM.WARNING}\n` +
            `${SYM.DIVIDER}\n\n` +
            `${SYM.CROSS} <b>Usuario:</b> ${userTag}\n` +
            `${SYM.ARROW} <b>ID:</b> <code>${userId}</code>\n` +
            `${SYM.ARROW} <b>Estado:</b> Registrado en la <b>Lista Negra Oficial</b>\n\n` +
            `${SYM.THIN_LINE}\n` +
            `${SYM.SHIELD} <i>Intruso expulsado y bloqueado automáticamente por seguridad.</i>`;

          await ctx.reply(alertMsg, { parse_mode: 'HTML' });
        } catch {}

        return;
      }
    } catch (chkErr) {
      console.error('⟡ Error comprobando blacklist dinámico en join:', chkErr.message);
    }

    // ── 🛡️ CAPA 1.5 ANTI-IMPERSONATOR: Detección y baneo de clones de Staff/Coder/Agar ──
    try {
      const { checkImpersonation, handleImpersonator } = require('../moderation/antiImpersonator');
      const cloneDetection = await checkImpersonation(user, ctx.api);
      if (cloneDetection) {
        await handleImpersonator(ctx, chat, user, cloneDetection);
        return;
      }
    } catch (cloneErr) {
      console.error('⟡ Error comprobando anti-impersonator en join:', cloneErr.message);
    }

    // ── 🛡️ CAPA 0 ESCUDO ANTI-RAID & MODO PÁNICO (DEFCON 1) ──
    try {
      const antiRaid = require('../security/antiRaid');
      const raidResult = await antiRaid.processJoinEvent(ctx.api, chat, user);
      if (raidResult.isRaid || !raidResult.shouldWelcome) {
        console.warn(`🛡️ [ANTI-RAID] Bienvenida y verificación individual suprimidas para ${userId} durante ataque activo.`);
        return; // Detener flujo para salvar al bot de FloodWait de Telegram
      }
    } catch (raidErr) {
      console.error('⟡ Error procesando evento de join en antiRaid:', raidErr.message);
    }

    // Eximir automáticamente supergrupos de Escrow y Staff
    if (chatId === config.ESCROW_GROUP_ID || chatId === config.STAFF_CHAT_ID) {
      return;
    }

    const scoped={api:ctx.api,me:ctx.me,tenant:ctx.tenant,chat};
    const greetJoin=()=>presentation.send(scoped,user,'join');

    // Comprobar si la verificación está desactivada para este grupo
    let isDisabled = await redisDb.getCache(`verify_disabled:${chatId}`);
    if (isDisabled === null || isDisabled === undefined) {
      const saved = await db.getSetting(`verify_disabled_${chatId}`);
      isDisabled = saved === 'true';
      if (isDisabled) await redisDb.setCache(`verify_disabled:${chatId}`, true, 86400 * 365);
    }

    if (isDisabled) return greetJoin();

    if (!await isManagedGroup(scoped,chatId)) return;

    // Si no se han configurado canales obligatorios para este bot o sub-bot, no activar el sistema de mutear
    const channelsRequired = await getChannelsToVerify(ctx);
    if (!channelsRequired || channelsRequired.length === 0) return greetJoin();

    // Comprobar con SentinelAgent si el usuario ya está verificado previamente
    const tenantId = ctx?.tenant?.id || null;
    const isVerified = await SentinelAgent.isUserVerified(userId, tenantId);
    if (isVerified) return greetJoin();

    // Comprobar si el usuario es un estafador fichado en Lista Negra
    const burnedScammer = await SentinelAgent.checkBlacklist(userId, username);
    if (burnedScammer) {
      console.log(`🚨 [SentinelAgent] Estafador detectado intentando ingresar: ${userId} (@${username}). Expulsando...`);
      await SentinelAgent.banScammer(ctx.api, chatId, userId);
      return;
    }

    console.log(`⟡ Verificación: Nuevo miembro por verificar en ${chat.title || chatId} -> @${username || userId}`);

    // ── 🛡️ Concurrency / Debounce Lock para evitar duplicados ──
    const joinLockKey = `join_proc:${chatId}:${userId}`;
    const alreadyProcessing = await redisDb.getCache(joinLockKey);
    if (alreadyProcessing) {
      console.log(`⟡ Verificación: Ignorando evento duplicado de ingreso para ${userId} en ${chatId}`);
      return;
    }
    // Lock de 25 segundos para asegurar que no se disparen múltiples bienvenidas en paralelo
    await redisDb.setCache(joinLockKey, true, 25);


    const releaseLock = acquireVerificationLock([tenantId || 'global',chatId,userId].join(':'));
    if (!releaseLock) return;
    try {
    // 2. Registrar usuario en BD
    try {
      await db.upsertUser(userId, username, firstName);
    } catch {}

    // 3. Eliminar mensaje de verificación previo si existiese alguno colgado
    try {
      const existingPending = await db.getPendingVerification(chatId, userId);
      if (existingPending && existingPending.welcome_msg_id) {
        try {
          await ctx.api.deleteMessage(chatId, existingPending.welcome_msg_id);
        } catch {}
      }
    } catch {}

    // 4. Enviar mensaje de bienvenida HUD ultra-compacto vía UIAgent
    try {
      const communityName = await resolveCommunityName(ctx);
      let requirements = null, missing = null;
      try {
        requirements = await resolveRequiredChats(ctx.api, channelsRequired, ctx.me?.id);
        missing = await verifyMembership(ctx.api, requirements, userId);
      } catch {}
      if (missing && missing.length === 0) {
        await UnmuteExecutorAgent.persistVerification(userId, tenantId);
        await presentation.send({api:ctx.api,me:ctx.me,tenant:ctx.tenant,chat},user,'verified');
        return;
      }

      const welcomeText = UIAgent.renderWelcomeMessage(user, communityName, requirements);
      const welcomeKb = UIAgent.renderWelcomeKeyboard(userId, requirements, groupFolderLink(ctx));

      const welcomeMsg = await ctx.api.sendMessage(chatId, welcomeText, {
        parse_mode: 'HTML',
        reply_markup: welcomeKb,
      });
      const recorded = await db.addPendingVerification(chatId, userId, username, firstName, welcomeMsg?.message_id);
      // Only a new onboarding prompt with confirmed missing membership can apply a temporary hold.
      if (recorded && welcomeMsg?.message_id && missing?.length) {
        await applyOwnedRestriction({api:ctx.api,chat,me:ctx.me,tenant:ctx.tenant},userId,redisDb);
      }
    } catch (sendErr) {
      console.error('⟡ Verificación: No se pudo enviar bienvenida:', sendErr.message);
      await db.addPendingVerification(chatId, userId, username, firstName, null);
    }
    } finally {
      releaseLock();
    }

  }

  // ── Evento 1: Mensaje de servicio nuevo miembro ──
  bot.on('message:new_chat_members', async (ctx) => {
    try {
      const newMembers = ctx.message.new_chat_members || [];
      for (const member of newMembers) {
        await handleNewMember(ctx, ctx.chat, member);
      }
    } catch (err) {
      console.error('⟡ Verificación: Error en message:new_chat_members:', err.message);
    }
  });

  bot.on('message:left_chat_member',async (ctx,next)=>{
    try{
      const member=ctx.message?.left_chat_member;
      if(member&&ctx.from?.id===member.id)await presentation.send(ctx,member,'farewell');
    }catch{}
    return next();
  });

  // ── Evento 2: chat_member (Para supergrupos grandes o con mensajes de servicio ocultos) ──
  bot.on('chat_member', async (ctx) => {
    try {
      const update = ctx.chatMember;
      if (!update) return;

      const changed = update.new_chat_member;
      if (changed?.user?.id && update.from?.id && update.from.id !== ctx.me?.id) {
        const scoped = { tenant:ctx.tenant, chat:update.chat };
        const ownershipKey = keyFor(scoped,changed.user.id);
        if (await redisDb.getCache(ownershipKey)) await redisDb.clearCache(ownershipKey);
      }

      // Si el cambio de estado fue provocado por el propio bot (ej. cuando el bot mutea), no reprocesar
      const botId = ctx.me?.id;
      if (update.from && botId && update.from.id === botId) return;

      const oldStatus = update.old_chat_member?.status;
      const newStatus = update.new_chat_member?.status;
      const user = update.new_chat_member?.user;

      // SOLO procesar si el usuario REALMENTE ingresó de afuera ('left' o 'kicked') hacia 'member'
      if ((oldStatus === 'left' || oldStatus === 'kicked' || !oldStatus) && newStatus === 'member') {
        await handleNewMember(ctx, update.chat, user);
      }
    } catch (err) {
      console.error('⟡ Verificación: Error en chat_member:', err.message);
    }
  });

  // ── Evento 3: chat_join_request (Si el grupo tiene activada la aprobación de miembros) ──
  bot.on('chat_join_request', async (ctx) => {
    try {
      const req = ctx.chatJoinRequest;
      if (!req) return;

      const isBurned = await db.isUserBurned(req.from.id, req.from.username);
      if (isBurned) {
        console.warn(`🚨 [BLACKLIST DINÁMICO] Solicitud rechazada para estafador: ${req.from.id} (@${req.from.username})`);
        try {
          await ctx.api.declineChatJoinRequest(req.chat.id, req.from.id);
        } catch {}
        return;
      }

      await ctx.api.approveChatJoinRequest(req.chat.id, req.from.id);
      await handleNewMember(ctx, req.chat, req.from);
    } catch (err) {
      console.error('⟡ Verificación: Error en chat_join_request:', err.message);
    }
  });

  // ── Callback: Verificar Membresía (Con protección de usuario y Anti-Spam de Clics) ──
  bot.callbackQuery([CB.VERIFY, /^verify:(\d+)$/], ctx => completeOnboarding(ctx, {
    getChannels: getChannelsToVerify,
    getPending: db.getPendingVerification,
    persist: UnmuteExecutorAgent.persistVerification.bind(UnmuteExecutorAgent),
    removePending: db.removePendingVerification,
    sendWelcome:current=>presentation.send(current,current.from,'verified'),
    welcome: current => UIAgent.renderSuccessMessage(current.from, current.tenant?.community_name || current.chat?.title || 'Ventas Libres Perú'),
    refreshPrompt: (current, chats) => current.api.editMessageText(current.chat.id, current.callbackQuery.message.message_id,
      UIAgent.renderWelcomeMessage(current.from, current.tenant?.community_name || current.chat?.title || 'Ventas Libres Perú', chats),
      { parse_mode: 'HTML', reply_markup: UIAgent.renderWelcomeKeyboard(current.from.id, chats, groupFolderLink(current)) }),
    answer: safeAnswerCallback,
    unmute: (_api,_chatId,userId) => restoreOnlyVerification(ctx,userId),
  }));

  // ── Callback: Cancelar Verificación ──
  bot.callbackQuery([/^verify_cancel(?::(\d+))?$/, 'verify_cancel'], async (ctx) => {
    try {
      const match = ctx.match;
      const targetUserId = match && match[1] ? Number(match[1]) : null;
      const clickerId = ctx.from.id;

      if (targetUserId && clickerId !== targetUserId) {
        return ctx.answerCallbackQuery({
          text: '⚠️ Este botón no te pertenece.',
          show_alert: true,
        });
      }

      await ctx.answerCallbackQuery({ text: 'Verificación cancelada.' });
      try {
        await ctx.deleteMessage();
      } catch {}
    } catch (err) {
      console.error('⟡ Verificación: Error en verify_cancel:', err.message);
    }
  });

  // ── Callback: ¿Cómo funciona? ──
  bot.callbackQuery([CB.HOW_IT_WORKS, /^how_it_works:(\d+)$/], async (ctx) => {
    try {
      await ctx.answerCallbackQuery();
      await ctx.reply(templates.howItWorksMessage(), {
        parse_mode: 'HTML',
      });
    } catch (err) {
      console.error('⟡ Verificación: Error en how_it_works:', err.message);
    }
  });

  // ══════════════════════════════════════════════════════════════════
  // ⟡ SISTEMA DE RE-VERIFICACIÓN Y AUDITORÍA DE MIEMBROS ANTIGUOS
  // ══════════════════════════════════════════════════════════════════

  // ── Comando /reverify o /verificar_antiguos ──
  bot.command(['reverify', 'verificar_antiguos', 'forzar_verificacion'], async (ctx) => {
    try {
      if (ctx.chat.type !== 'group' && ctx.chat.type !== 'supergroup') {
        return ctx.reply('✗ Este comando solo puede ejecutarse dentro de un grupo o supergrupo.', { parse_mode: 'HTML' });
      }

      const userId = ctx.from.id;
      const isOwner = config.OWNER_IDS.includes(userId);
      const isTenantOwner = ctx.tenant && (Array.isArray(ctx.tenant.owner_ids) ? ctx.tenant.owner_ids.includes(userId) : false);
      const staffMember = await db.getStaffMember(userId, ctx.tenant?.id || null);

      if (!isOwner && !isTenantOwner && !staffMember) {
        return ctx.reply('✗ Solo miembros del Staff u Owners pueden activar la re-verificación de miembros.', { parse_mode: 'HTML' });
      }

      await executeReverify(ctx.api, ctx.chat.id, ctx.tenant, ctx.from.first_name);
      await ctx.reply(
        `🔒 <b>Filtro de auditoría de miembros activado.</b>\n\n` +
        `▪ Quienes no estén unidos a los canales oficiales serán silenciados al intentar hablar.\n` +
        `▪ <b>Los miembros que ya estén unidos o verificados seguirán hablando normalmente sin ser interrumpidos.</b>`,
        { parse_mode: 'HTML' }
      );
    } catch (err) {
      console.error('⟡ Error en /reverify:', err.message);
      await ctx.reply('La re-verificación masiva fue retirada. Usa /revisar_ingreso para revisar solamente restricciones de ingreso registradas.');
    }
  });

  // ── Comando /unreverify o /cancelar_reverificar ──
  bot.command(['unreverify', 'cancelar_reverificar', 'desactivar_reverificar'], async (ctx) => {
    try {
      if (ctx.chat.type !== 'group' && ctx.chat.type !== 'supergroup') {
        return ctx.reply('✗ Este comando solo puede ejecutarse dentro de un grupo o supergrupo.', { parse_mode: 'HTML' });
      }

      const userId = ctx.from.id;
      const isOwner = config.OWNER_IDS.includes(userId);
      const isTenantOwner = ctx.tenant && (Array.isArray(ctx.tenant.owner_ids) ? ctx.tenant.owner_ids.includes(userId) : false);
      const staffMember = await db.getStaffMember(userId, ctx.tenant?.id || null);

      if (!isOwner && !isTenantOwner && !staffMember) {
        return ctx.reply('✗ Solo miembros del Staff u Owners pueden desactivar la re-verificación.', { parse_mode: 'HTML' });
      }

      await executeUnreverify(ctx.api, ctx.chat.id, ctx.tenant);
      await ctx.reply('🔓 <b>Filtro de auditoría desactivado con éxito.</b>', { parse_mode: 'HTML' });
    } catch (err) {
      console.error('⟡ Error en /unreverify:', err.message);
      await ctx.reply('No se cambiaron los permisos generales del grupo. Revísalos desde la administración de Telegram.');
    }
  });

  // ── Callback: Comprobar Membresía de Re-Verificación ──
  bot.callbackQuery(['reverify_check', /^reverify_check(?::(\d+))?$/], async (ctx) => {
    try {
      const userId = ctx.from.id;
      const chatId = ctx.chat?.id || ctx.callbackQuery?.message?.chat?.id;

      if (ctx.match?.[1] && Number(ctx.match[1]) !== userId) {
        return safeAnswerCallback(ctx, { text: 'Este botón pertenece a otro miembro.', show_alert: true });
      }
      if (!['group', 'supergroup'].includes(ctx.chat?.type)) {
        return safeAnswerCallback(ctx, { text: 'Abre el aviso de verificación en tu grupo.', show_alert: true });
      }
      if (await db.getPendingVerification(chatId, userId)) {
        return safeAnswerCallback(ctx, { text: 'Usa el botón «Ya me uní» de tu aviso de ingreso.', show_alert: true });
      }

      // Debounce lock de 3 segundos para evitar spam de clics
      const lockKey = `reverify_lock:${userId}`;
      const isLocked = await redisDb.getCache(lockKey);
      if (isLocked) {
        return safeAnswerCallback(ctx, {
          text: '⏳ Comprobando membresía, por favor espera un momento...',
          show_alert: false,
        });
      }
      await redisDb.setCache(lockKey, true, 3);

      if (!await isRegisteredGroup(ctx,chatId)) return safeAnswerCallback(ctx,{text:'Este grupo no tiene una verificación configurada.',show_alert:true});
      const requirements = await resolveRequiredChats(ctx.api, await getChannelsToVerify(ctx), ctx.me?.id);
      const missing = await verifyMembership(ctx.api, requirements, userId);
      if (missing.length) return safeAnswerCallback(ctx,{text:`Faltan ${missing.length} comunidades. Revisa tu aviso de ingreso.`,show_alert:true});
      return safeAnswerCallback(ctx,{
        text:'Membresía comprobada. Si tienes una restricción, solicita revisión individual al equipo. No se han cambiado permisos.',
        show_alert:true,
      });
    } catch (err) {
      console.error('⟡ Error en callback reverify_check:', err.message);
      return safeAnswerCallback(ctx, {
        text: '✗ Error al verificar canales. Intenta de nuevo o inicia el bot por privado.',
        show_alert: true,
      });
    }
  });

bot.callbackQuery(['reverify_channels', /^reverify_channels(?::(\d+))?$/], async (ctx) => {
    try {
      if (ctx.chat?.type === 'private') {
        await safeAnswerCallback(ctx, { text: '📢 Obteniendo canales obligatorios...', show_alert: false });
        await sendRequiredChannelsDM(ctx);
        return;
      }

      // En grupos / supergrupos: NUNCA responder dentro del grupo para evitar saturación/spam
      let dmSent = false;
      try {
        await sendRequiredChannelsDM(ctx, ctx.from.id);
        dmSent = true;
      } catch (err) {
        dmSent = false;
      }

      if (dmSent) {
        await safeAnswerCallback(ctx, {
          text: '📬 ¡Te hemos enviado los enlaces a tu chat privado para no saturar el grupo!',
          show_alert: true,
        });
      } else {
        let botUser = ctx.me?.username || ctx.tenant?.bot_username;
        if (!botUser) {
          try {
            const me = await ctx.api.getMe();
            if (me && me.username) botUser = me.username;
          } catch {}
        }
        if (!botUser) botUser = 'ventas_libres_peru_Bot';

        await safeAnswerCallback(ctx, {
          text: `⚠️ Para no saturar el grupo, debes ver los canales por privado.\n\nInicia un chat con @${botUser} o pulsa en Portal Web.`,
          show_alert: true,
        });
      }
    } catch (err) {
      console.error('⟡ Error en reverify_channels:', err.message);
      await safeAnswerCallback(ctx, { text: 'Error al consultar canales.', show_alert: true });
    }
  });

  // Reconciliation is triggered only by the speaking member; never deletes their message or mutes them.
  bot.on('message', async (ctx,next) => {
    try { await reconcileSpeaker(ctx); } catch {}
    return next();
  });
  bot.command('revisar_ingreso', async ctx => {
    if (ctx.chat?.type !== 'supergroup') return;
    const userId=Number(String(ctx.match || '').trim());
    if (!Number.isSafeInteger(userId) || userId <= 0) return ctx.reply('Uso: /revisar_ingreso ID_DE_USUARIO (solo administradores).');
    const result=await repairIndividual(ctx,userId,{...verifyRecoveryDependencies,isManagedGroup:isRegisteredGroup});
    const messages={
      released:'Ingreso revisado: se retiró únicamente la restricción de verificación registrada.',
      already_allowed:'Ingreso revisado: el miembro ya estaba permitido. No se modificaron sus permisos.',
      manual_review:'No existe evidencia suficiente de que la restricción actual sea de verificación. Revisa individualmente los permisos y sanciones en Telegram; no se hizo ningún desmuteo.',
      missing:'La membresía requerida aún no está completa. No se modificaron permisos.',
      error:'Telegram no pudo completar la revisión. Reintenta más tarde; no se aprobaron cambios no comprobados.',
      busy:'Ya se está comprobando este ingreso.',
      denied:'Solo los administradores de esta comunidad registrada pueden usar esta función.',
    };
    return ctx.reply(messages[result] || 'No se realizó ningún cambio.');
  });

}


/**
 * Remueve completamente las restricciones de un usuario (desmuteo estilo Group Help / Bot API estándar).
 */
async function unmuteMember(ctx,userId) {
  return restoreOnlyVerification(ctx,userId);
}

/**
 * Comprueba si un usuario está autorizado a hablar sin ser interrumpido.
 * Exime administradores, staff y usuarios que ya estén verificados o unidos a todos los canales.
 */
async function isUserEligibleToSpeak(ctx,userId) {
  // Compatibility only: current sender and configured group. Never approve a restriction.
  if (!userId || userId !== ctx.from?.id || !await isManagedGroup(ctx,ctx.chat?.id)) return false;
  try {
    const requirements=await resolveRequiredChats(ctx.api,await getChannelsToVerify(ctx),ctx.me?.id);
    return (await verifyMembership(ctx.api,requirements,userId)).length===0;
  } catch { return false; }
}

/**
 * Compatibility with legacy panel routes. Group-wide restrictions cannot safely
 * be attributed to onboarding. Never change the group's baseline from this path.
 */
async function executeReverify() {
  throw new Error('La re-verificación masiva fue retirada. La membresía se comprueba al participar; usa /revisar_ingreso para una revisión individual autorizada.');
}
async function executeUnreverify() {
  throw new Error('No se modificaron los permisos globales: revisa los permisos del grupo y las sanciones individualmente desde Telegram.');
}

module.exports = {
  register,
  executeReverify,
  executeUnreverify,
  isUserEligibleToSpeak,
  unmuteMember,
  getChannelsToVerify,
  invalidateChannelsCache,
  sendRequiredChannelsDM,
};



async function sendRequiredChannelsDM(ctx, targetUserId = null) {
  const userId = targetUserId || ctx.from?.id;
  // A verification prompt belongs to the person who requested it.
  if (!userId || Number(userId) !== Number(ctx.from?.id)) return;
  const channels = await getChannelsToVerify(ctx);
  let required = null;
  try {
    if (Array.isArray(channels) && channels.length) {
      required = await resolveRequiredChats(ctx.api, channels, ctx.me?.id);
    }
  } catch {}
  const { InlineKeyboard } = require('grammy');
  const kb = new InlineKeyboard();
  const folder = groupFolderLink(ctx);
  if (folder) kb.url('📁 𝗖𝗔𝗥𝗣𝗘𝗧𝗔 𝗗𝗘 𝗚𝗥𝗨𝗣𝗢𝗦', folder).row();
  for (const chat of required || []) {
    if (chat.url) kb.url(String(chat.title).slice(0, 55), chat.url).row();
  }
  kb.text('✓ 𝗬𝗔 𝗠𝗘 𝗨𝗡𝗜́', 'reverify_check').success();
  const text = [
    '✦ <b>𝗖𝗢𝗠𝗨𝗡𝗜𝗗𝗔𝗗𝗘𝗦 𝗥𝗘𝗤𝗨𝗘𝗥𝗜𝗗𝗔𝗦</b>',
    '',
    ...(required ? required.map((chat,i) => `${i+1}. ${escapeHtml(chat.title)}`) :
      ['La lista no está disponible ahora. Abre la carpeta oficial si aparece y consulta al equipo del grupo.']),
    '',
    'Vuelve al aviso de ingreso de tu grupo para confirmar la membresía.',
  ].join('\n');
  if (ctx.chat?.type === 'private') return ctx.reply(text,{parse_mode:'HTML',reply_markup:kb});
  return ctx.api.sendMessage(userId,text,{parse_mode:'HTML',reply_markup:kb}).catch(()=>{});
}

  // ── Callback: Ver Canales Requeridos ──
  