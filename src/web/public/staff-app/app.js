(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const refs = {
    access: $('access'), title: $('access-title'), detail: $('access-detail'), kicker: $('access-kicker'),
    retry: $('retry'), notice: $('notice'), badge: $('auth-badge'), greeting: $('signed-greeting'), workspace: $('workspace'),
    select: $('group-select'), group: $('group-panel'), name: $('group-name'),
    session: $('session-label'), form: $('settings-form'), save: $('save'), discard: $('discard'), saveMessages: $('save-messages'), discardMessages: $('discard-messages'),
    change: $('change-state'), modal: $('switch-dialog'),
    welcomeMode: $('welcome-mode'), farewell: $('farewell'), welcomeText: $('welcome-text'),
    farewellText: $('farewell-text'), rulesText: $('rules-text'),
    annForm: $('announcement-form'), annTitle: $('announcement-title'), annBody: $('announcement-body'),
    annPreview: $('announcement-preview'), annDiscard: $('announcement-discard'), annTarget: $('announcement-target'),
    annStatus: $('announcement-status'), annChecked: $('announcement-checked'), annModal: $('announcement-dialog'),
    annConfirm: $('announcement-confirm'), annCancel: $('announcement-cancel'), annExpiry: $('announcement-expiry'),
    annReviewGroup: $('announcement-review-group'), annReviewTitle: $('announcement-review-text-title'), annReviewBody: $('announcement-review-text-body'),
  };
  const allowedModes = Object.freeze(['verified', 'all', 'off']);
  const allowedAutoDelete = Object.freeze([0, 30, 60, 300]);
  const labels = Object.freeze({ verified: 'Tras verificar', all: 'Todas las entradas', off: 'Desactivada' });
  const fields = Object.freeze(['welcomeMode', 'farewell', 'welcomeText', 'farewellText', 'rulesText']);
  const groupAccessHelp = 'Comprueba que tu cuenta figure como staff y sea administradora actual del grupo con permiso para cambiar su información. El bot también debe ser administrador y el grupo debe estar registrado. Ejecuta /panelapp dentro del grupo objetivo o pide al propietario que revise estos requisitos.';
  const primaryReason = Object.freeze({
    PRIMARY_UNCONFIGURED: 'El grupo principal todavía no está vinculado. El propietario del bot debe abrir el chat Ventas Libres, ejecutar /registrargrupo y confirmar. Luego vuelve a abrir /panelapp.',
    PRIMARY_UNAVAILABLE: 'El grupo principal no pudo comprobarse. Pide al propietario que revise el registro y los permisos del bot en ese grupo. No se añadirá ninguna comunidad diferente.',
    PRIMARY_FORBIDDEN: 'Tu cuenta está identificada, pero no tiene los permisos de administración necesarios en el grupo principal. Pide al propietario revisar tu rol de staff y tus permisos de cambiar información en Telegram.',
  });
  const routes = Object.freeze({
    groups: '/api/staff-app/groups',
    group: '/api/staff-app/group',
    settings: '/api/staff-app/settings',
    announcementPreview: '/api/staff-app/announcement/preview',
    announcementConfirm: '/api/staff-app/announcement/confirm',
    announcementCancel: '/api/staff-app/announcement/cancel',
  });

  // Never store this value in URL, local/sessionStorage, cookie or logs.
  let initData = '';
  let groups = [];
  let groupId = '';
  let baseline = null;
  let nonce = '';
  let expiresAt = 0;
  let expiryTimer = null;
  let busy = false;
  let saving = false;
  let epoch = 0;
  let switchTarget = '';
  let activeRequest = null;
  // Only server-issued preview data is retained, in memory and scoped to the
  // selected group; a confirmation is consumed locally before any request.
  let annBusy = '';
  let annPending = null;
  const annDeniedGroups = new Set();
  const annUncertainGroups = new Set();

  class RequestError extends Error {
    constructor(status, code = '') { super('No se pudo completar la solicitud.'); this.status = status; this.code = code; }
  }

  function setBadge(verified) {
    refs.badge.classList.toggle('authenticated', verified);
    refs.badge.querySelector('span').textContent = verified ? 'ACCESO VALIDADO' : 'SIN VALIDAR';
    if(!verified) refs.greeting.textContent='Tu comunidad, en orden.';
  }

  function flash(text, kind = '') {
    refs.notice.textContent = text;
    refs.notice.className = 'notice' + (kind ? ' ' + kind : '');
    refs.notice.hidden = !text;
  }

  function accessState(title, detail, { retry = false, kicker = 'ACCESO SEGURO' } = {}) {
    refs.access.hidden = false;
    refs.title.textContent = title;
    refs.detail.textContent = detail;
    refs.kicker.textContent = kicker;
    refs.retry.hidden = !retry;
  }

  function setNavigation(enabled) {
    for (const a of document.querySelectorAll('a[data-section]')) {
      a.setAttribute('aria-disabled', String(!enabled));
      if (enabled) {
        if (a.dataset.section === 'overview') a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      } else a.removeAttribute('aria-current');
    }
  }

  function stopExpiry() {
    if (expiryTimer !== null) clearInterval(expiryTimer);
    expiryTimer = null;
    expiresAt = 0;
  }

  function clearGroup() {
    clearAnnouncement();
    groupId = '';
    baseline = null;
    nonce = '';
    refs.group.hidden = true;
    refs.select.value = '';
    refs.name.textContent = '';
    refs.welcomeText.value = '';
    refs.farewellText.value = '';
    refs.rulesText.value = '';
    refs.farewell.checked = false;
    refs.welcomeMode.value = 'off';
    fillAssistantStatus(null);
    setNavigation(false);
    updateDirty();
  }

  function clearWorkspace() {
    groups = [];
    refs.select.replaceChildren(new Option('Elige un grupo', ''));
    refs.workspace.hidden = true;
    clearGroup();
  }

  function failAuth(expired = true) {
    const confirmationInFlight = annBusy === 'confirm';
    annBusy = '';
    epoch++;
    activeRequest?.abort();
    activeRequest = null;
    busy = false;
    saving = false;
    stopExpiry();
    initData = '';
    clearWorkspace();
    setBadge(false);
    flash('');
    accessState(expired ? 'Sesión vencida' : 'Acceso no autorizado',
      expired
        ? 'Cierra esta Mini App y vuelve a abrirla desde Telegram para validar tu acceso.' + (confirmationInFlight ? ' Si estabas publicando un anuncio, comprueba el grupo en Telegram antes de preparar otro.' : '')
        : groupAccessHelp,
      { kicker: 'ACCESO PROTEGIDO' });
  }

  function showExpiry() {
    if (!expiresAt) return;
    const remaining = Math.ceil((expiresAt - Date.now()) / 1000);
    if (remaining <= 0) return failAuth(true);
    const min = Math.floor(remaining / 60), sec = String(remaining % 60).padStart(2, '0');
    refs.session.textContent = 'Sesión · ' + min + ':' + sec;
    updateAnnouncementExpiry();
  }

  function setExpiry(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 300) throw new RequestError(401);
    expiresAt = Date.now() + Math.floor(seconds * 1000);
    if (expiryTimer === null) expiryTimer = setInterval(showExpiry, 1000);
    showExpiry();
  }

  function setControls() {
    refs.select.disabled = busy || saving || !!annBusy || !!annPending;
    const disabled = busy || saving || !!annBusy || !!annPending || !baseline || !nonce;
    for (const field of fields) refs[field].disabled = disabled;
    updateDirty();
    updateAnnouncementControls();
  }

  function values() {
    return {
      welcomeMode: refs.welcomeMode.value,
      farewell: refs.farewell.checked,
      welcomeText: refs.welcomeText.value,
      farewellText: refs.farewellText.value,
      rulesText: refs.rulesText.value === '' ? null : refs.rulesText.value,
    };
  }

  function draftChanges() {
    if (!baseline) return {};
    const current = values();
    return Object.fromEntries(fields.filter(key => current[key] !== baseline[key])
      .map(key => [key, current[key]]));
  }

  function validEdit(value) {
    return allowedModes.includes(value.welcomeMode)
      && typeof value.farewell === 'boolean'
      && typeof value.welcomeText === 'string' && value.welcomeText.length <= 1200
      && typeof value.farewellText === 'string' && value.farewellText.length <= 1200
      && (value.rulesText === null || (typeof value.rulesText === 'string' && value.rulesText.length <= 2600));
  }

  function readSettings(value) {
    if (!value || typeof value !== 'object' || !validEdit(value)
      || typeof value.challenge !== 'boolean' || !allowedAutoDelete.includes(value.autoDelete)) {
      throw new RequestError(502);
    }
    // Copy exactly the defined contract keys. No extraneous backend fields.
    return { ...Object.fromEntries(fields.map(k => [k, value[k]])),
      challenge: value.challenge, autoDelete: value.autoDelete };
  }

  function updateDirty() {
    $('welcome-count').textContent = refs.welcomeText.value.length + ' / 1200';
    $('farewell-count').textContent = refs.farewellText.value.length + ' / 1200';
    $('rules-count').textContent = refs.rulesText.value.length + ' / 2600';
    const changed = Object.keys(draftChanges()).length > 0;
    const enabled = !busy && !saving && !annBusy && !annPending && !!baseline && !!nonce;
    const valid = validEdit(values());
    refs.save.disabled = refs.saveMessages.disabled = !enabled || !changed || !valid;
    refs.discard.disabled = refs.discardMessages.disabled = !enabled || !changed;
    refs.change.textContent = saving ? 'Guardando…'
      : changed ? (valid ? 'Cambios sin guardar' : 'Revisa la longitud de los textos') : 'Sin cambios pendientes';
    $('message-change-state').textContent = refs.change.textContent;
  }

  function fillSettings(settings) {
    baseline = readSettings(settings);
    for (const k of fields) {
      if (k === 'farewell') refs[k].checked = baseline[k];
      else refs[k].value = baseline[k] ?? '';
    }
    $('summary-welcome').textContent = labels[baseline.welcomeMode];
    $('summary-farewell').textContent = baseline.farewell ? 'Activada' : 'Desactivada';
    $('summary-rules').textContent = baseline.rulesText ? 'Definidas' : 'Sin texto';
    const challenge = $('challenge-status');
    challenge.textContent = baseline.challenge ? 'Activado' : 'Desactivado';
    challenge.classList.toggle('enabled', baseline.challenge);
    $('auto-delete-status').textContent = baseline.autoDelete ? baseline.autoDelete + ' s' : 'Desactivado';
    updateDirty();
  }

  function fillAssistantStatus(value) {
    const available = value && value.available === false
      && typeof value.geminiConfigured === 'boolean' && typeof value.groqConfigured === 'boolean';
    for (const [id, key] of [['gemini-status', 'geminiConfigured'], ['groq-status', 'groqConfigured']]) {
      const el = $(id);
      el.textContent = !available ? 'No disponible' : value[key] ? 'Configuración detectada' : 'No configurado';
      el.classList.toggle('enabled', !!(available && value[key]));
    }
  }

  function asGroup(value) {
    if (!value || typeof value.id !== 'string' || !/^-[1-9]\d{0,19}$/.test(value.id)
      || typeof value.title !== 'string' || !value.title.trim() || value.title.length > 255) {
      throw new RequestError(502);
    }
    return { id: value.id, title: value.title };
  }

  function asNonce(value) {
    if (typeof value !== 'string' || !value.length || value.length > 1024) throw new RequestError(502);
    return value;
  }

  async function api(route, body) {
    if (!initData || !Object.values(routes).includes(route)) throw new RequestError(401);
    const controller = new AbortController();
    activeRequest = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(route, {
        method: 'POST',
        headers: { 'Authorization': 'tma ' + initData, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      });
      if (!response.ok) {
        // Read only the one recognized failure code; never display raw errors
        // or propagate response details into the interface.
        let code = '';
        try { if ((await response.json())?.code === 'UNCERTAIN') code = 'UNCERTAIN'; } catch {}
        throw new RequestError(response.status, code);
      }
      const result = await response.json();
      if (!result || result.ok !== true) throw new RequestError(502);
      return result;
    } catch (error) {
      if (error instanceof RequestError) throw error;
      // Do not show raw exception/server response: may contain request details.
      throw new RequestError(0);
    } finally {
      clearTimeout(timeout);
      if (activeRequest === controller) activeRequest = null;
    }
  }

  function errorText(error) {
    if (error.status === 403) return 'Ya no tienes acceso a este grupo.';
    if (error.status === 429) return 'Demasiadas solicitudes. Espera unos segundos antes de volver a intentar.';
    if (error.status === 409) return 'La configuración cambió. Se deben cargar los ajustes actuales.';
    if (error.status === 400) return 'No se aceptaron los ajustes. Revisa el formato y la longitud de los textos.';
    return 'No se pudo conectar de forma segura. Revisa tu conexión e inténtalo de nuevo.';
  }

  function populateGroups(list) {
    if (!Array.isArray(list)) throw new RequestError(502);
    const seen = new Set();
    groups = list.map(asGroup).filter(g => !seen.has(g.id) && seen.add(g.id));
    const options = [new Option('Elige un grupo', ''), ...groups.map(g => new Option(g.title, g.id))];
    refs.select.replaceChildren(...options);
  }

  async function loadGroups() {
    if (!initData || busy || saving || annBusy || annPending) return;
    const job = ++epoch;
    busy = true;
    clearWorkspace();
    flash('');
    accessState('Validando acceso…', 'Comprobando la autorización individual y los grupos disponibles.');
    try {
      const data = await api(routes.groups, {});
      if (job !== epoch) return;
      populateGroups(data.groups);
      setExpiry(data.expiresIn);
      if (job !== epoch) return;
      setBadge(true);
      const name=typeof data.displayName==='string'?data.displayName.trim().slice(0,200):'';
      refs.greeting.textContent = 'Bienvenido, ' + (name || 'administrador') + '.';
      if (!groups.length) {
        accessState('No hay grupos autorizados', primaryReason[data.reason] || groupAccessHelp,
          { retry: true, kicker: 'SIN GRUPOS DISPONIBLES' });
        return;
      }
      refs.access.hidden = true;
      refs.workspace.hidden = false;
      flash('Acceso validado. Selecciona el grupo para consultar sus ajustes.', 'good');
    } catch (error) {
      if (job !== epoch) return;
      if (error.status === 401) return failAuth(true);
      if (error.status === 403) return failAuth(false);
      accessState('No se pudo validar el acceso', errorText(error), { retry: true });
    } finally {
      if (job === epoch) { busy = false; setControls(); }
    }
  }

  async function loadGroup(id, message = '') {
    if (!initData || !groups.some(g => g.id === id) || saving || annBusy || annPending) return;
    const job = ++epoch;
    activeRequest?.abort();
    busy = true;
    clearGroup();
    refs.select.value = id;
    setControls();
    flash('Cargando los ajustes del grupo…');
    try {
      const data = await api(routes.group, { groupId: id });
      if (job !== epoch) return;
      const group = asGroup(data.group);
      if (group.id !== id) throw new RequestError(502);
      nonce = asNonce(data.writeNonce);
      groupId = id;
      fillSettings(data.settings);
      fillAssistantStatus(data.assistant);
      setExpiry(data.expiresIn);
      if (job !== epoch) return;
      refs.name.textContent = group.title;
      refs.annTarget.textContent = group.title;
      if (annDeniedGroups.has(id)) announcementFlash('No tienes permiso vigente para publicar anuncios en este grupo. Vuelve a abrir el panel si cambian tus permisos.', 'bad');
      else if (annUncertainGroups.has(id)) showUncertainAnnouncement();
      refs.group.hidden = false;
      setNavigation(true);
      flash(message, message ? 'bad' : '');
    } catch (error) {
      if (job !== epoch) return;
      if (error.status === 401) return failAuth(true);
      clearGroup();
      if (error.status === 403) {
        groups = groups.filter(g => g.id !== id);
        populateGroups(groups);
      }
      flash(errorText(error) + (groups.length ? ' Selecciona un grupo para intentarlo de nuevo.' : ''), 'bad');
      if (!groups.length) {
        refs.workspace.hidden = true;
        accessState('Acceso del grupo no disponible', groupAccessHelp,
          { retry: true, kicker: 'SIN GRUPOS DISPONIBLES' });
      }
    } finally {
      if (job === epoch) { busy = false; setControls(); }
    }
  }

  async function save(event) {
    event.preventDefault();
    if (busy || saving || annBusy || annPending || !baseline || !nonce || !groupId || !validEdit(values())) return;
    const changes = draftChanges();
    if (!Object.keys(changes).length) return;
    const id = groupId;
    const oneTimeNonce = nonce;
    const job = ++epoch;
    saving = true;
    nonce = ''; // never reuse a nonce once a save has been attempted
    setControls();
    flash('Guardando cambios…');
    let refresh = '';
    try {
      const data = await api(routes.settings, { groupId: id, writeNonce: oneTimeNonce, settings: changes });
      if (job !== epoch) return;
      nonce = asNonce(data.writeNonce);
      fillSettings(data.settings);
      setExpiry(data.expiresIn);
      if (job !== epoch) return;
      flash('Cambios guardados en el grupo.', 'good');
    } catch (error) {
      if (job !== epoch) return;
      if (error.status === 401) return failAuth(true);
      if (error.status === 403) {
        clearGroup();
        groups = groups.filter(g => g.id !== id);
        populateGroups(groups);
        flash(errorText(error), 'bad');
        if (!groups.length) {
          refs.workspace.hidden = true;
          accessState('Acceso del grupo no disponible', groupAccessHelp,
            { retry: true, kicker: 'ACCESO PROTEGIDO' });
        }
      } else if (error.status === 429) {
        // Do not send another request automatically after a rate limit; let the
        // administrator explicitly reselect the group and get a new nonce.
        clearGroup();
        flash(errorText(error) + ' Selecciona de nuevo el grupo para cargar sus ajustes.', 'bad');
      } else {
        refresh = errorText(error) + ' Se cargarán los ajustes actuales; comprueba el resultado antes de editar.';
      }
    } finally {
      if (job === epoch) { saving = false; setControls(); }
    }
    if (refresh && job === epoch && initData) await loadGroup(id, refresh);
  }


  function announcementFlash(text, kind = '') {
    refs.annStatus.textContent = text;
    refs.annStatus.className = 'notice announcement-status' + (kind ? ' ' + kind : '');
    refs.annStatus.hidden = !text;
  }

  function clearAnnouncementDraft() {
    refs.annTitle.value = '';
    refs.annBody.value = '';
  }

  function closeAnnouncementPreview() {
    annPending = null;
    if (refs.annModal.open) refs.annModal.close();
    refs.annReviewGroup.textContent = '';
    refs.annReviewTitle.textContent = '';
    refs.annReviewBody.textContent = '';
    refs.annExpiry.textContent = '';
  }

  function clearAnnouncement() {
    closeAnnouncementPreview();
    clearAnnouncementDraft();
    refs.annTarget.textContent = '';
    refs.annChecked.hidden = true;
    announcementFlash('');
  }

  function hasAnnouncementDraft() {
    return !!(refs.annTitle.value || refs.annBody.value);
  }

  function announcementValues() {
    return { title: refs.annTitle.value.trim(), body: refs.annBody.value.trim() };
  }

  function validAnnouncementText(title, body) {
    if (typeof title !== 'string' || typeof body !== 'string' || !title.trim() || !body.trim()
      || title.length > 70 || body.length > 1800) return false;
    const text = title + '\n' + body;
    // Client guidance only. The server independently validates the text.
    const disallowed = /@|#[\p{L}\p{N}_]|<[^>]*>|(?:https?:|ftp:|mailto:|tg:|www\.|(?:[a-z0-9-]+\.)+[a-z]{2,}\b)|(?:token|api[ _-]?key|password|contrase(?:ña|na)|clave)\s*[:=]/iu;
    return !disallowed.test(text);
  }

  function canComposeAnnouncement() {
    return !!initData && !!groupId && !!baseline && !!nonce && !busy && !saving && !annBusy && !annPending
      && !annDeniedGroups.has(groupId) && !annUncertainGroups.has(groupId) && expiresAt > Date.now();
  }

  function updateAnnouncementControls() {
    $('announcement-title-count').textContent = refs.annTitle.value.length + ' / 70';
    $('announcement-body-count').textContent = refs.annBody.value.length + ' / 1800';
    const enabled = canComposeAnnouncement();
    refs.annTitle.disabled = refs.annBody.disabled = !enabled;
    const value = announcementValues();
    refs.annPreview.disabled = !enabled || !validAnnouncementText(value.title, value.body);
    refs.annPreview.textContent = annBusy === 'preview' ? 'Validando…' : 'Revisar anuncio';
    refs.annDiscard.disabled = !enabled || !hasAnnouncementDraft();
    refs.annConfirm.disabled = !annPending || !!annBusy || annPending.expiresAt <= Date.now();
    refs.annCancel.disabled = !!annBusy || !annPending;
    refs.annConfirm.textContent = annBusy === 'confirm' ? 'Publicando…' : 'Publicar en el grupo';
    refs.annCancel.textContent = annBusy === 'cancel' ? 'Cancelando…' : 'Cancelar';
    refs.annChecked.hidden = !groupId || !annUncertainGroups.has(groupId);
    refs.annChecked.disabled = busy || saving || !!annBusy || !!annPending;
  }

  function updateAnnouncementExpiry() {
    if (!annPending) return;
    const seconds = Math.ceil((annPending.expiresAt - Date.now()) / 1000);
    if (seconds <= 0) {
      closeAnnouncementPreview();
      announcementFlash('La vista previa venció. No se publicó ningún anuncio. Revisa nuevamente el texto antes de continuar.', 'bad');
      setControls();
      return;
    }
    refs.annExpiry.textContent = 'Confirmación válida durante ' + seconds + ' s.';
  }

  function showUncertainAnnouncement() {
    announcementFlash('No se pudo confirmar el resultado de la publicación. Revisa directamente el grupo en Telegram: el anuncio podría haberse publicado. No se reintentará. Solo prepara otro aviso después de comprobarlo.', 'bad');
  }

  function announcementError(error, id, operation) {
    if (error.status === 401) { failAuth(true); return; }
    if (operation === 'confirm' && (error.code === 'UNCERTAIN' || error.status === 0 || error.status >= 500)) {
      // An ambiguous response may follow a successful send; never replay or
      // offer the previous text as a retry.
      annUncertainGroups.add(id);
      clearAnnouncementDraft();
      showUncertainAnnouncement();
      return;
    }
    if (error.status === 403) {
      annDeniedGroups.add(id);
      announcementFlash('No tienes autorización vigente para publicar anuncios en este grupo. No se volverá a solicitar la publicación. Si cambian tus permisos, vuelve a abrir la Mini App.', 'bad');
      return;
    }
    if (operation === 'cancel') {
      announcementFlash(error.status === 409
        ? 'La confirmación ya no está vigente. No se solicitó publicar ningún anuncio.'
        : 'La vista previa local se descartó. No se pudo comprobar la cancelación en el servidor; no se solicitó publicar ningún anuncio.', 'bad');
      return;
    }
    if (error.status === 409) {
      announcementFlash('La vista previa venció, cambió o ya se utilizó. No se repetirá la confirmación; revisa el grupo y prepara una nueva vista previa si corresponde.', 'bad');
    } else if (error.status === 429) {
      announcementFlash('Publicación limitada temporalmente. No se reintentará automáticamente. Espera y comprueba el grupo antes de preparar una nueva vista previa.', 'bad');
    } else if (error.status === 400) {
      announcementFlash('El servidor no aceptó el anuncio. Revisa la longitud y utiliza únicamente texto plano, sin enlaces, menciones ni datos privados.', 'bad');
    } else {
      announcementFlash('No se pudo obtener una vista previa segura del servidor. No se solicitó publicar ningún anuncio.', 'bad');
    }
  }

  async function previewAnnouncement(event) {
    event.preventDefault();
    const value = announcementValues();
    if (!canComposeAnnouncement()) return;
    if (!validAnnouncementText(value.title, value.body)) {
      announcementFlash('Completa título y mensaje en texto plano, sin enlaces, menciones, etiquetas ni credenciales.', 'bad');
      return;
    }
    const id = groupId, job = ++epoch;
    annBusy = 'preview';
    announcementFlash('Validando el texto y los permisos del grupo…');
    setControls();
    try {
      const data = await api(routes.announcementPreview, { groupId: id, title: value.title, body: value.body });
      if (job !== epoch || id !== groupId) return;
      const group = asGroup(data.group);
      const preview = data.preview;
      if (group.id !== id || !preview || !validAnnouncementText(preview.title, preview.body)
        || !Number.isInteger(data.expiresIn) || data.expiresIn <= 0 || data.expiresIn > 120
        || typeof refs.annModal.showModal !== 'function') throw new RequestError(502);
      const confirmNonce = asNonce(data.confirmNonce);
      const deadline = Math.min(expiresAt, Date.now() + Math.floor(data.expiresIn * 1000));
      if (deadline <= Date.now()) throw new RequestError(409);
      annPending = { groupId: id, confirmNonce, expiresAt: deadline };
      refs.annTarget.textContent = group.title;
      refs.annReviewGroup.textContent = group.title;
      $('announcement-review-note').textContent = 'Al confirmar, el anuncio de texto se publicará una vez en este grupo. Todavía no se ha enviado.';
      // These are the server preview values, not a client reconstruction.
      refs.annReviewTitle.textContent = preview.title;
      refs.annReviewBody.textContent = preview.body;
      updateAnnouncementExpiry();
      if (!annPending) return;
      refs.annModal.showModal();
      announcementFlash('Vista previa validada. Todavía no se publicó ningún anuncio.');
    } catch (error) {
      if (job !== epoch) return;
      closeAnnouncementPreview();
      announcementError(error, id, 'preview');
    } finally {
      if (job === epoch) { annBusy = ''; setControls(); }
    }
  }

  async function resolveAnnouncement(operation) {
    if (!annPending || annBusy || busy || saving || !initData || groupId !== annPending.groupId) return;
    if (annPending.expiresAt <= Date.now() || expiresAt <= Date.now()) {
      closeAnnouncementPreview();
      announcementFlash('La confirmación venció. No se solicitó publicar.', 'bad');
      setControls();
      return;
    }
    const pending = annPending;
    const id = pending.groupId, job = ++epoch;
    // Consume locally before network. No repeat/automatic retry is possible,
    // including while the server response is pending.
    annPending = null;
    annBusy = operation;
    refs.annExpiry.textContent = operation === 'confirm' ? 'Solicitud de publicación en curso…' : 'Cancelación en curso…';
    $('announcement-review-note').textContent = operation === 'confirm' ? 'Solicitando la publicación en el grupo indicado. No repitas la operación ni cierres el panel hasta conocer el resultado.' : 'Solicitando cancelar la vista previa. No se solicitó publicar.';
    setControls();
    try {
      const route = operation === 'confirm' ? routes.announcementConfirm : routes.announcementCancel;
      const data = await api(route, { groupId: id, confirmNonce: pending.confirmNonce });
      if (job !== epoch || id !== groupId) return;
      if (data.state !== (operation === 'confirm' ? 'published' : 'cancelled')) throw new RequestError(502);
      closeAnnouncementPreview();
      if (operation === 'confirm') {
        clearAnnouncementDraft();
        announcementFlash('Anuncio publicado en el grupo indicado.', 'good');
      } else {
        announcementFlash('Vista previa cancelada. No se publicó ningún anuncio.');
      }
    } catch (error) {
      if (job !== epoch) return;
      closeAnnouncementPreview();
      announcementError(error, id, operation);
    } finally {
      if (job === epoch) { annBusy = ''; setControls(); }
    }
    if (job === epoch) {
      // The preview button may be disabled after a successful publication.
      (refs.annPreview.disabled ? refs.annTitle : refs.annPreview).focus();
    }
  }

  function discardAnnouncementDraft() {
    if (!canComposeAnnouncement()) return;
    clearAnnouncementDraft();
    announcementFlash('Borrador descartado.');
    updateAnnouncementControls();
  }

  function acknowledgeAnnouncementCheck() {
    if (!initData || !groupId || busy || saving || annBusy || annPending || !annUncertainGroups.has(groupId)) return;
    annUncertainGroups.delete(groupId);
    clearAnnouncementDraft();
    announcementFlash('Comprobación reconocida. Prepara otro anuncio solo si es necesario; el texto previo no se volverá a enviar.');
    setControls();
  }

  function chooseGroup(id) {
    if (busy || saving || annBusy || annPending) return;
    if (!id) { clearGroup(); flash(''); return; }
    if (id !== groupId) loadGroup(id);
  }

  refs.select.addEventListener('change', () => {
    const id = refs.select.value;
    if (Object.keys(draftChanges()).length || hasAnnouncementDraft()) {
      switchTarget = id;
      refs.select.value = groupId;
      if (typeof refs.modal.showModal === 'function') refs.modal.showModal();
      else if (window.confirm('¿Descartar los cambios sin guardar?')) chooseGroup(id);
      return;
    }
    chooseGroup(id);
  });
  $('cancel-switch').addEventListener('click', () => { switchTarget = ''; refs.modal.close(); refs.select.focus(); });
  $('confirm-switch').addEventListener('click', () => {
    const next = switchTarget;
    switchTarget = '';
    refs.modal.close();
    chooseGroup(next);
  });
  refs.modal.addEventListener('cancel', () => { switchTarget = ''; refs.select.focus(); });
  refs.form.addEventListener('input', updateDirty);
  refs.form.addEventListener('change', updateDirty);
  refs.form.addEventListener('submit', save);
  function discardEdits() { if (baseline && !saving && !annBusy && !annPending) { fillSettings(baseline); flash('Cambios descartados.'); } }
  refs.discard.addEventListener('click', discardEdits);
  refs.discardMessages.addEventListener('click', discardEdits);
  refs.retry.addEventListener('click', loadGroups);
  refs.annForm.addEventListener('input', () => {
    if (!canComposeAnnouncement()) return;
    const value = announcementValues();
    if (value.title && value.body && !validAnnouncementText(value.title, value.body)) {
      announcementFlash('Utiliza únicamente texto plano sin enlaces, menciones, etiquetas ni credenciales.', 'bad');
    } else announcementFlash('');
    updateAnnouncementControls();
  });
  refs.annForm.addEventListener('submit', previewAnnouncement);
  refs.annDiscard.addEventListener('click', discardAnnouncementDraft);
  refs.annConfirm.addEventListener('click', () => resolveAnnouncement('confirm'));
  refs.annCancel.addEventListener('click', () => resolveAnnouncement('cancel'));
  refs.annModal.addEventListener('cancel', event => { event.preventDefault(); if (!annBusy) resolveAnnouncement('cancel'); });
  refs.annChecked.addEventListener('click', acknowledgeAnnouncementCheck);


  for (const a of document.querySelectorAll('a[data-section]')) {
    a.addEventListener('click', event => {
      if (a.getAttribute('aria-disabled') === 'true') { event.preventDefault(); return; }
      for (const link of document.querySelectorAll('a[data-section]')) {
        if (link.dataset.section === a.dataset.section) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    });
  }

  setNavigation(false);
  setControls();
  try {
    const app = window.Telegram?.WebApp;
    app?.ready?.();
    app?.expand?.();
    if (typeof app?.initData === 'string' && app.initData.trim()) initData = app.initData;
  } catch { initData = ''; }
  if (!initData) {
    accessState('Abre el panel desde Telegram',
      'La administración real requiere la sesión individual de Telegram. Abre la Mini App desde el bot; este navegador no ofrece acceso directo.',
      { kicker: 'ACCESO PROTEGIDO' });
  } else {
    loadGroups();
  }
})();
