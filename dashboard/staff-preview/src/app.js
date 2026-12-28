'use strict';
(() => {
  const icons = {
    home:'<path d="m3 11 9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3a4 4 0 0 1 0 8"/>',
    shield:'<path d="M12 22c5-2.5 8-6 8-11V5l-8-3-8 3v6c0 5 3 8.5 8 11Z"/><path d="m8 12 3 3 5-6"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.1a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 0 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.1a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    file:'<path d="M6 2h8l5 5v15H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z"/><path d="M14 2v6h5M8 12h7M8 16h5"/>',
    user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
    'chevron-down':'<path d="m6 9 6 6 6-6"/>',
    chevron:'<path d="m9 18 6-6-6-6"/>',
    flask:'<path d="M9 3h6M10 3v6L4 19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2L14 9V3M8 15h8"/>',
    lock:'<rect x="5" y="10" width="14" height="12" rx="2"/><path d="M8 10V6a4 4 0 1 1 8 0v4M12 15v3"/>',
    x:'<path d="m6 6 12 12M18 6 6 18"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    tick:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    chart:'<path d="M3 3v18h18M7 15l4-5 4 3 5-7"/>',
    chat:'<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5h-2a8.5 8.5 0 0 1-4-.9L3 20l1-4.4a8.5 8.5 0 0 1-1-4.1A8.5 8.5 0 0 1 11.5 3h1a8.5 8.5 0 0 1 8.5 8.5Z"/><path d="M7 11h10M7 15h6"/>',
    activity:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',
    terminal:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m7 9 4 3-4 3M14 15h3"/>',
    more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    server:'<rect x="3" y="3" width="18" height="8" rx="2"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M7 7h.01M7 17h.01M11 7h6M11 17h6"/>',
    copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    announcement:'<path d="m3 10 13-5v14L3 14v-4Zm3 5 2 6h4l-2-5M20 8v0M20 12h2M20 16v0"/>',
    image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 16-5-5-8 8"/>',
    sparkle:'<path d="m12 2 2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2Z"/><path d="m19 2 .7 2.3L22 5l-2.3.7L19 8l-.7-2.3L16 5l2.3-.7Z"/>',
    review:'<path d="M12 22c5-2.5 8-6 8-11V5l-8-3-8 3v6c0 5 3 8.5 8 11Z"/><path d="M12 7v5M12 16h.01"/>',
    report:'<path d="M6 22V3l13 3-4 4 4 4-13-3"/><path d="M3 22h6"/>',
    mediation:'<path d="M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
    info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7h.01"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(icons[name]||icons.info)+'</svg>';
  }
  const NAMES = {
    home:['Inicio','home'], community:['Comunidad','users'], protection:['Protección','shield'],
    settings:['Ajustes','settings'], status:['Estado','activity'], audit:['Auditoría','file'],
    commands:['Comandos','terminal'], reports:['Reportes','report'], mediation:['Mediaciones','mediation'], moderation:['Moderación','review'], assistant:['Asistente IA','sparkle'], announcements:['Anuncios','announcement'], more:['Más','more']
  };
  const desktopGroups = [
    ['GENERAL',['home','community']],
    ['ADMINISTRACIÓN',['protection','moderation','announcements','assistant','settings']],
    ['CONSULTAS',['reports','mediation','status','audit','commands']]
  ];
  const mobileItems = ['home','community','protection','settings','more'];
  const roleNames = {admin:'Admin demo',moderator:'Moderador demo',viewer:'Lectura demo'};
  const allowedRoutes = {
    admin:new Set(Object.keys(NAMES)),
    moderator:new Set(['home','community','reports','mediation','protection','moderation','announcements','assistant','settings','status','commands','more']),
    viewer:new Set(['home','commands','more'])
  };
  const screen = document.querySelector('#screen');
  const dialog = document.querySelector('#role-dialog');
  const profileDialog = document.querySelector('#profile-dialog');
  const moderationDialog = document.querySelector('#moderation-dialog');
  const announcementDialog = document.querySelector('#announcement-dialog');
  let moderationTrigger=null,announcementTrigger=null,announcementPending=null,imageGeneration=0;
  const announcementDefaults=Object.freeze({mode:'text',title:'Novedades de la comunidad',body:'¡Hola, comunidad! Recordamos revisar las reglas con /rules. Gracias por mantener un espacio respetuoso.',caption:''});
  let announcement={...announcementDefaults},announcementImage=null,announcementResult='Sin simulación registrada',announcementError='';
  const maxImageBytes=5*1024*1024;
  const imageTypes=new Set(['image/png','image/jpeg','image/webp']);
  let profileTrigger = null;
  const roleButton = document.querySelector('#role-button');
  const toast = document.querySelector('#toast');
  let route = 'home', role = 'admin', filter = 'all', auditFilter = 'all', reportFilter = 'all', toastTimer;
  const roles = [
    ['admin','Administrador','Configura los parámetros de demostración.'],
    ['moderator','Moderador','Consulta comunidad, moderación y ajustes de ejemplo; no edita ni ve auditoría.'],
    ['viewer','Solo lectura','Consulta el inicio y la guía de comandos.']
  ];
  const initial = Object.freeze({
    antiSpam:true,flood:true,notice:true,maxMessages:6,windowSeconds:10,verificationEnabled:true,welcomeEnabled:true,aiEnabled:true,aiTone:'cordial',
    welcome:'¡Bienvenido a Ventas Libre Perú, {nombre}! ✨\nRespeta a la comunidad y consulta las normas con /rules. Que tengas una excelente estadía.',
    rules:'1. Trata a los demás con respeto.\n2. Evita el spam y el contenido indebido.\n3. Sigue las indicaciones del equipo de staff.',
    farewell:'Gracias por ser parte de nuestra comunidad. ¡Hasta pronto!',
    quiet:false,quietStart:'22:00',quietEnd:'07:00'
  });
  let saved = {...initial};
  let draft = {...initial};
  let moderationAction='warning',moderationReason='context',moderationResult='Sin simulación registrada',moderationPending=null;
  const moderationActions=Object.freeze({warning:'Advertencia de ejemplo',review:'Revisión humana de ejemplo',restore:'Restablecimiento de ejemplo'});
  const moderationReasons=Object.freeze({context:'Revisar contexto',rules:'Normas de convivencia',frequency:'Frecuencia de mensajes',restoration:'Revisión concluida'});
  const aiTones=Object.freeze({cordial:'Cordial',formal:'Formal',concise:'Conciso'});
  const aiExamples=Object.freeze({
    cordial:'¡Hola! Puedes consultar las reglas con /rules. Si necesitas más orientación, pregunta al equipo de staff. ✨',
    formal:'Las reglas de la comunidad se encuentran en /rules. Para consultas adicionales, dirígete al equipo de staff.',
    concise:'Consulta /rules. Si tienes dudas, contacta al staff.'
  });
  const verification = [
    {key:'p1',initials:'P1',name:'Participante de prueba 01',state:'pending',detail:'Pendiente de completar los requisitos',role:'Miembro demo'},
    {key:'p2',initials:'P2',name:'Participante de prueba 02',state:'complete',detail:'Requisitos completados · Ejemplo',role:'Miembro demo'},
    {key:'p3',initials:'P3',name:'Participante de prueba 03',state:'pending',detail:'Pendiente de confirmación',role:'Miembro demo'},
    {key:'p4',initials:'P4',name:'Participante de prueba 04',state:'complete',detail:'Requisitos completados · Ejemplo',role:'Miembro demo'}
  ];
  const reportCases = Object.freeze([
    {title:'Caso de ejemplo A',category:'Convivencia',state:'pending'},
    {title:'Caso de ejemplo B',category:'Mensajes repetidos',state:'review'},
    {title:'Caso de ejemplo C',category:'Consulta de moderación',state:'resolved'},
    {title:'Caso de ejemplo D',category:'Convivencia',state:'review'},
  ]);
  const reportStates = Object.freeze({pending:'Pendiente',review:'En revisión',resolved:'Resuelto'});
  const audit = [
    {kind:'community',icon:'tick',title:'Verificación de ejemplo completada',desc:'Evento simulado de comunidad',time:'10:42'},
    {kind:'protection',icon:'shield',title:'Evento de protección registrado',desc:'Métrica agregada · Ejemplo',time:'10:15'},
    {kind:'settings',icon:'settings',title:'Plantilla revisada',desc:'Cambio ficticio de configuración',time:'09:58'},
    {kind:'system',icon:'server',title:'Instancia de prueba disponible',desc:'Estado simulado · Sin conexión real',time:'09:30'}
  ];
  const commandCatalog = [
    ['Ayuda y normas',[['/help','Abre la guía de funciones.'],['/rules','Consulta las reglas de la comunidad.'],['/setrules [texto de ejemplo]','Ejemplo de edición de normas, reservado al personal autorizado.']]],
    ['Verificación y convivencia',[['/start','Opciones e instrucciones iniciales del bot.'],['Ya me uní','Comprueba grupos requeridos en el flujo real.'],['/revisar_ingreso [participante ficticio]','Ejemplo de revisión manual autorizada del ingreso.']]],
    ['Plantillas',[['/bienvenida','Guía para la plantilla de bienvenida.'],['/despedida','Guía para la plantilla de despedida.']]],
    ['Anuncios propuestos',[['/anuncio','Propuesta futura: preparar un anuncio de texto o imagen en un único grupo autorizado. No activo hasta probarse en un entorno adecuado.'],['/anc','Alias propuesto para el mismo flujo individual de revisión y confirmación. No activo.']]],
    ['Administración e identidad',[['/paneladmin','Acceso al panel administrativo según los permisos reales.'],['/configuracion','Guía de configuración del bot.'],['/logo','Selector del logo con confirmación.'],['/identidad','Acceso alternativo al selector de identidad.']]]
  ];
  const html = {
    heading:(tag,title,sub)=>'<div class="screen-heading"><p class="eyebrow">'+tag+'</p><h1 tabindex="-1" id="screen-title">'+title+'</h1><p>'+sub+'</p></div>',
    metric:(name,value,note,ic,good=false)=>'<div class="metric card"><div class="metric-top"><span class="metric-icon">'+icon(ic)+'</span><span>'+name+'</span></div><strong>'+value+'</strong><span class="metric-note'+(good?' good':'')+'">'+note+'</span></div>',
    action:(target,title,sub,ic)=>'<button class="action-row" data-route="'+target+'"><span class="action-icon">'+icon(ic)+'</span><span class="action-text"><strong>'+title+'</strong><small>'+sub+'</small></span><span class="row-chevron">'+icon('chevron')+'</span></button>',
    title:(title,chip)=>'<div class="section-label"><h2>'+title+'</h2>'+(chip?'<span class="small-chip">'+chip+'</span>':'')+'</div>',
    readonly:()=>role==='admin'?'':'<div class="readonly-note">'+icon('lock')+'<span>Vista de solo lectura. Simula un rol de administrador para editar ajustes de ejemplo.</span></div>',
    buttons:()=>'<div class="button-row"><button class="secondary-button" data-reset'+(role==='admin'?'':' disabled')+'>Restablecer</button><button class="primary-button" data-save'+(role==='admin'?'':' disabled')+'>Guardar en demo</button></div>',
    switch:(name,title,sub)=>'<label class="row-setting"><span class="setting-copy"><strong>'+title+'</strong><small>'+sub+'</small></span><input type="checkbox" class="switch" role="switch" name="'+name+'" data-setting="'+name+'"'+(draft[name]?' checked':'')+(role==='admin'?'':' disabled')+' aria-label="'+title+'"></label>',
    textarea:(name,title,help)=>'<label class="form-label" for="input-'+name+'">'+title+'<textarea class="input" id="input-'+name+'" data-setting="'+name+'" maxlength="500"'+(role==='admin'?'':' disabled')+'></textarea><small class="form-help">'+help+'</small></label>',
    auditRow:e=>'<article class="audit-row"><span class="audit-icon'+(e.kind==='settings'?' orange':'')+'">'+icon(e.icon)+'</span><div class="audit-body"><strong>'+e.title+'</strong><small>'+e.desc+'</small></div><time>'+e.time+'</time></article>',
  };
  const pages = {
    home() {
      return html.heading('PANEL GENERAL · VISTA DEMO','Hola, equipo de staff','Aquí tienes una vista de la comunidad hoy.')+
      '<section class="hero" aria-label="Resumen de ejemplo"><span class="hero-graphic">'+icon('shield')+'</span><div><div class="hero-label"><i></i> COMUNIDAD EN EJEMPLO</div><h2>Todo bajo control.</h2><p>Revisa verificaciones, ajustes y actividad desde un solo lugar.</p></div><div class="hero-stat"><strong>96%</strong><small>Verificación demo</small></div></section>'+
      '<section class="metrics" aria-label="Indicadores ficticios">'+
      html.metric('Miembros','1.248','Muestra sintética','users')+
      html.metric('Verificados','1.198','96% del total','tick',true)+
      html.metric('Pendientes','50','Por revisar · Demo','clock')+'</section>'+
      '<div class="layout-grid"><section class="card">'+html.title('Verificaciones','Últimos 7 días · Demo')+
      '<div class="chart" aria-label="Datos ficticios de siete días: 27, 39, 31, 51, 42, 58, 70" role="img">'+[27,39,31,51,42,58,70].map((v,i)=>'<div class="bar-wrap"><div class="bar b'+i+(i===6?' current':'')+'" data-value="'+v+'"></div></div>').join('')+'</div>'+
      '<div class="chart-labels" aria-hidden="true">'+['L','M','X','J','V','S','D'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="chart-summary"><span>Total semanal de ejemplo</span><strong>318</strong></div></section>'+
      '<section class="card">'+html.title('Acceso rápido','Simulación')+'<div class="quick-actions">'+
      html.action('community','Verificaciones','50 pendientes · Ejemplo','users')+
      html.action('status','Estado y monitoreo','Servicio, cola y métricas','activity')+
      html.action('moderation','Moderación','Revisar una situación de ejemplo','review')+
      html.action('announcements','Anuncios','Redactar y previsualizar en demo','announcement')+
      html.action('assistant','Asistente IA','Tono y respuesta simulada','sparkle')+
      html.action('commands','Catálogo de comandos','Ayuda, reglas e identidad','terminal')+
      '</div></section></div>'+
      '<section class="card recent-card"><div class="section-label"><h2>Actividad reciente</h2><button data-route="audit" class="link-button">Ver auditoría</button></div><div class="list">'+audit.slice(0,2).map(html.auditRow).join('')+'</div></section>';
    },
    community(){
      return html.heading('GESTIÓN DE COMUNIDAD','Comunidad','Verificaciones y roles de ejemplo. No hay miembros reales.')+
      '<section class="metrics">'+html.metric('Verificados','1.198','Muestra sintética','tick',true)+html.metric('Pendientes','50','Muestra sintética','clock')+html.metric('Roles','3','Perfiles en demo','users')+'</section>'+
      '<div class="layout-grid"><section class="card">'+html.title('Verificación de entrada','Muestra de 4 registros')+'<p class="section-help">Toca un perfil ficticio para ver su ficha de comunidad.</p>'+
      '<div class="filters" aria-label="Filtrar estados">'+[['all','Todos'],['pending','Pendientes'],['complete','Completadas']].map(([id,name])=>'<button class="filter" data-filter="'+id+'" aria-pressed="'+(filter===id)+'">'+name+'</button>').join('')+'</div><div class="community-list" id="community-list">'+communityRows()+'</div></section>'+
      '<section class="card">'+html.title('Accesos del staff','Vista simulada')+'<div class="roles-grid">'+roles.map(([id,name,sub])=>'<div class="role-card'+(role===id?' active':'')+'"><strong>'+name+(role===id?' · Actual':'')+'</strong><small>'+sub+'</small></div>').join('')+'</div><button id="manage-role" class="secondary-button full">Cambiar vista por rol</button></section></div>';
    },
    protection(){
      return html.heading('SEGURIDAD · DISEÑO','Protección','Previsualiza los controles locales sin aplicarlos al grupo.')+html.readonly()+
      '<div class="layout-grid"><section class="card">'+html.title('Controles de ejemplo','No conectados')+
      html.switch('antiSpam','Antispam','Diseño del control para mensajes repetidos.')+
      html.switch('flood','Límite de frecuencia','Vista de un umbral de actividad.')+
      html.switch('notice','Aviso preventivo','Vista de mensajes informativos.')+'</section>'+
      '<section class="card">'+html.title('Parámetros de ejemplo')+'<div class="panel-group"><div class="config-grid">'+
      numberField('maxMessages','Mensajes de ejemplo',1,30)+numberField('windowSeconds','Ventana (seg.)',5,60)+
      '</div><div class="dialog-note">'+icon('info')+'<span>Estos controles cambian solamente la maqueta. No ejecutan restricciones ni afectan a ningún usuario.</span></div></div>'+html.buttons()+'</section></div>';
    },
    settings(){
      return html.heading('PERSONALIZACIÓN','Ajustes','Organiza verificación, bienvenida, reglas, despedida y horario de ejemplo.')+html.readonly()+
      '<section class="card flow-card">'+html.title('Flujos de comunidad','Control manual · Demo')+
      html.switch('verificationEnabled','Verificación de entrada','Configura únicamente el estado visual de ejemplo.')+
      html.switch('welcomeEnabled','Bienvenida tras verificar','Representa si la plantilla está habilitada en la maqueta.')+
      '<div class="flow-summary" aria-live="polite" id="flow-summary"></div></section>'+
      '<div class="layout-grid"><section class="card">'+html.title('Mensajes y normas','Plantillas demo')+
      '<div class="panel-group">'+html.textarea('welcome','Bienvenida tras verificar','{nombre} representa un participante ficticio.')+html.textarea('rules','Reglas · /rules','Solo vista previa: el texto no se publicará.')+html.textarea('farewell','Despedida','Sin envío automático.')+'</div></section>'+
      '<section class="card">'+html.title('Vista previa de bienvenida','Ejemplo')+'<div class="preview-chat"><span class="avatar">'+icon('user')+'</span><div class="bubble"><strong>VLP Bot · Demostración</strong><span id="welcome-preview"></span></div></div><div class="panel-divider"></div>'+html.title('Horario silencioso','Local')+
      html.switch('quiet','Horario de ejemplo','Solo configuración visual de la maqueta.')+
      '<div class="config-grid"><label class="form-label">Desde<input type="time" class="input" data-setting="quietStart"'+(role==='admin'?'':' disabled')+'></label><label class="form-label">Hasta<input type="time" class="input" data-setting="quietEnd"'+(role==='admin'?'':' disabled')+'></label></div>'+html.buttons()+'</section></div>';
    },
    status(){
      return html.heading('OPERACIÓN · SIMULACIÓN','Estado y monitoreo','Todas las métricas son inventadas. No hay servicios consultados.')+
      '<section class="hero status-hero"><span class="hero-graphic">'+icon('activity')+'</span><div><div class="hero-label"><i></i> ESCENARIO DE EJEMPLO</div><h2>Servicio disponible</h2><p>Estado ficticio de despliegue y tareas recientes.</p></div><div class="hero-stat"><strong>99,9%</strong><small>Disponibilidad demo</small></div></section>'+
      '<section class="metrics">'+html.metric('Cola','3','Tareas de ejemplo','clock')+html.metric('Fallos verif.','2,1%','Tasa ficticia','chart')+html.metric('Protección','14','Eventos agregados','shield')+'</section>'+
      '<div class="layout-grid"><section class="card">'+html.title('Servicios representados','Sin conexión real')+
      '<div class="list">'+[['Servidor del bot','Disponible · Ejemplo','server'],['Despliegue','Versión demo','activity'],['Cola de verificación','Muestra de 3 tareas','clock']].map(([n,s,ic])=>'<div class="audit-row"><span class="audit-icon">'+icon(ic)+'</span><div class="audit-body"><strong>'+n+'</strong><small>'+s+'</small></div><span class="state-label complete">Demo</span></div>').join('')+'</div></section>'+
      '<section class="card">'+html.title('Tendencia de protección','Ejemplo')+'<div class="mini-meter"><div><strong>10</strong><small>Mensajes repetidos</small></div><div class="meter"><span class="meter-70"></span></div></div><div class="mini-meter"><div><strong>4</strong><small>Frecuencia elevada</small></div><div class="meter"><span class="meter-29"></span></div></div><div class="dialog-note">'+icon('info')+'<span>No se recopilan contenidos de mensajes, identidades ni datos en tiempo real.</span></div></section></div>';
    },
    audit(){
      return html.heading('TRAZABILIDAD · DEMO','Auditoría','Eventos ficticios sin contenido de mensajes ni datos personales.')+
      '<section class="card">'+html.title('Eventos recientes','Hoy · Ejemplo')+
      '<div class="filters" aria-label="Filtrar eventos">'+[['all','Todos'],['community','Comunidad'],['protection','Protección'],['settings','Ajustes'],['system','Sistema']].map(([id,name])=>'<button class="filter" data-audit-filter="'+id+'" aria-pressed="'+(auditFilter===id)+'">'+name+'</button>').join('')+'</div><div class="list" id="audit-list">'+auditRows()+'</div></section>';
    },
    moderation(){
      const disabled=role==='admin'?'':' disabled';
      return html.heading('MODERACIÓN · TALLER DEMO','Moderación','Prueba la secuencia de revisión, vista previa y confirmación en un caso inventado.')+html.readonly()+
      '<div class="privacy-banner">'+icon('review')+'<div><strong>Simulación individual sin destinatario</strong><p>No envía advertencias, cambia accesos ni ejecuta sanciones. La revisión humana es imprescindible en un sistema real.</p></div></div>'+
      '<div class="layout-grid mod-grid"><section class="card">'+html.title('Situación de ejemplo','Caso ficticio A')+
      '<div class="scenario-card"><span class="audit-icon orange">'+icon('report')+'</span><div><strong>Consulta de convivencia</strong><small>Escenario sin usuarios ni mensajes reales</small></div></div>'+
      '<label class="form-label">Acción conceptual<select class="input" id="moderation-action"'+disabled+'>'+optionMarkup(moderationActions,moderationAction)+'</select></label>'+
      '<label class="form-label mt">Motivo general<select class="input" id="moderation-reason"'+disabled+'>'+optionMarkup(moderationReasons,moderationReason)+'</select><small class="form-help">Solo opciones genéricas; no introduzcas datos ni acusaciones.</small></label>'+
      '<button class="primary-button full" id="moderation-preview"'+disabled+'>'+icon('review')+'<span>Previsualizar simulación</span></button></section>'+
      '<section class="card">'+html.title('Secuencia de revisión','Pasos ficticios')+
      '<ol class="step-list"><li><i>1</i><div><strong>Elegir acción y motivo</strong><small>Contexto general, sin identificar personas.</small></div></li><li><i>2</i><div><strong>Revisar vista previa</strong><small>Comprueba qué representa la simulación.</small></div></li><li><i>3</i><div><strong>Confirmar o cancelar</strong><small>Solo modifica el resultado en esta pantalla.</small></div></li></ol>'+
      '<div class="result-box"><span class="audit-icon">'+icon('tick')+'</span><div><small>Resultado local · No operativo</small><strong id="moderation-result"></strong></div></div></section></div>';
    },
    announcements(){
      const disabled=role==='admin'?'':' disabled';
      return html.heading('COMUNICACIÓN · COMPOSITOR DEMO','Anuncios','Prepara un mensaje de texto o imagen en un solo grupo ficticio. No se envía.')+html.readonly()+
      '<div class="privacy-banner">'+icon('lock')+'<div><strong>Destino único de ejemplo</strong><p>Comunidad de ejemplo · Sin mensajes directos, envíos masivos ni programación. Esta maqueta no publica nada.</p></div></div>'+
      '<div class="layout-grid announcement-grid"><section class="card">'+html.title('Redactar anuncio','Borrador local')+
      '<label class="form-label">Destino<select class="input" disabled><option>Comunidad de ejemplo · Único grupo</option></select></label>'+
      '<fieldset class="announcement-modes"><legend>Formato del anuncio</legend><label class="mode-card"><input type="radio" name="announcementMode" value="text"'+(announcement.mode==='text'?' checked':'')+disabled+'><span>'+icon('chat')+'<strong>Texto</strong><small>Mensaje plano</small></span></label><label class="mode-card"><input type="radio" name="announcementMode" value="image"'+(announcement.mode==='image'?' checked':'')+disabled+'><span>'+icon('image')+'<strong>Imagen</strong><small>Archivo local</small></span></label></fieldset>'+
      '<label class="form-label">Título<input class="input" id="announcement-title" data-announcement="title" maxlength="80"'+disabled+'><small class="form-help"><span id="announcement-title-count"></span>/80 caracteres</small></label>'+
      '<div id="announcement-text-fields"><label class="form-label mt">Cuerpo del mensaje<textarea class="input announcement-body" id="announcement-body" data-announcement="body" maxlength="1000"'+disabled+'></textarea><small class="form-help"><span id="announcement-body-count"></span>/1000 caracteres · Texto plano</small></label></div>'+
      '<div id="announcement-image-fields"><div class="form-label mt"><span id="announcement-file-label">Imagen local</span><div class="file-control"><input class="file-input" type="file" id="announcement-file" aria-labelledby="announcement-file-label" aria-describedby="announcement-file-help announcement-file-status" accept="image/png,image/jpeg,image/webp"'+disabled+'><label class="file-picker" for="announcement-file">Seleccionar imagen</label><span class="file-control-note">Solo local</span></div><small class="form-help" id="announcement-file-help">PNG, JPG o WebP · Máx. 5 MB · Solo en esta página</small></div><div class="selected-file" id="announcement-file-status"></div><button class="secondary-button mt" id="announcement-remove"'+disabled+'>Quitar imagen</button>'+
      '<label class="form-label mt">Pie de imagen<textarea class="input" id="announcement-caption" data-announcement="caption" maxlength="300"'+disabled+'></textarea><small class="form-help"><span id="announcement-caption-count"></span>/300 caracteres · Opcional</small></label></div>'+
      '<p class="announcement-error" id="announcement-error" role="alert" hidden></p>'+
      '<div class="button-row"><button class="secondary-button" id="announcement-reset"'+disabled+'>Restablecer</button><button class="primary-button" id="announcement-review"'+disabled+'>Revisar anuncio</button></div></section>'+
      '<section class="card">'+html.title('Vista previa','Telegram · Demo')+
      '<div class="announcement-preview"><div class="announcement-chat-header"><span class="avatar">'+icon('announcement')+'</span><div><strong>Comunidad de ejemplo</strong><small>Destino ficticio</small></div><span class="small-chip">DEMO</span></div>'+
      '<article class="announcement-bubble"><div class="announcement-sender"><span class="avatar">'+icon('shield')+'</span><div><strong>VLP Staff</strong><small>Composición de ejemplo</small></div></div><img id="announcement-preview-image" class="announcement-image" alt="Vista previa de la imagen local" hidden><h3 id="announcement-preview-title"></h3><p id="announcement-preview-body"></p><div class="announcement-meta"><span>'+icon('lock')+' Solo vista previa</span><span>00:00 · Ejemplo</span></div></article></div>'+
      '<div class="dialog-note command-note">'+icon('info')+'<span>No uses etiquetas masivas ni información de personas. Las imágenes se quedan en tu dispositivo y nunca se cargan a un servidor.</span></div>'+
      '<div class="result-box"><span class="audit-icon">'+icon('tick')+'</span><div><small>Resultado local</small><strong id="announcement-result"></strong></div></div></section></div>';
    },
    assistant(){
      const disabled=role==='admin'?'':' disabled';
      return html.heading('CONFIGURACIÓN · SIMULACIÓN','Asistente IA','Define el tono y revisa una respuesta preescrita. No hay un modelo conectado.')+html.readonly()+
      '<div class="layout-grid"><section class="card">'+html.title('Comportamiento','Preferencias mock')+
      html.switch('aiEnabled','Asistente habilitado','Activa o desactiva la vista previa; no inicia un servicio.')+
      '<label class="form-label mt">Tono de respuesta<select class="input" data-setting="aiTone"'+disabled+'>'+optionMarkup(aiTones,draft.aiTone)+'</select></label>'+
      '<label class="form-label mt">Alcance<select class="input" disabled><option>Solo cuando se invoca</option></select><small class="form-help">El asistente de ejemplo nunca se activa por monitorización automática.</small></label>'+
      '<div class="dialog-note command-note">'+icon('lock')+'<span>Sin claves, llamadas a modelos, conversaciones guardadas, contenido de mensajes ni perfiles de personas.</span></div>'+html.buttons()+'</section>'+
      '<section class="card">'+html.title('Vista previa de tono','Texto preescrito')+
      '<div class="ai-preview-state" id="ai-preview-state"></div><div class="ai-chat"><div class="ai-question"><span>Pregunta ficticia</span><strong>¿Dónde puedo leer las reglas?</strong></div>'+
      '<div class="ai-answer"><span class="action-icon">'+icon('sparkle')+'</span><div><strong>Respuesta de muestra</strong><p id="ai-example"></p></div></div></div>'+
      '<div class="dialog-note command-note">'+icon('info')+'<span>La IA propuesta orientaría únicamente cuando se la invoque. No perfila, evalúa ni sanciona a miembros automáticamente.</span></div></section></div>';
    },
    reports(){
      return html.heading('MODERACIÓN · VISTA PRIVADA DEMO','Reportes','Casos ficticios y limitados a categorías generales. Sin datos de personas.')+
      '<div class="privacy-banner">'+icon('lock')+'<div><strong>Consulta privada de staff simulada</strong><p>La autorización real no está implementada. No se envían reportes ni se aplican sanciones.</p></div></div>'+
      '<section class="metrics">'+html.metric('Pendientes','1','Casos de ejemplo','clock')+html.metric('En revisión','2','Consulta demo','report')+html.metric('Resueltos','1','Muestra ficticia','tick',true)+'</section>'+
      '<section class="card">'+html.title('Casos de moderación','4 casos ficticios')+
      '<div class="filters" aria-label="Filtrar reportes">'+[['all','Todos'],['pending','Pendientes'],['review','En revisión'],['resolved','Resueltos']].map(([id,name])=>'<button class="filter" data-report-filter="'+id+'" aria-pressed="'+(reportFilter===id)+'">'+name+'</button>').join('')+'</div>'+
      '<div class="list" id="report-list" aria-live="polite">'+reportRows()+'</div>'+
      '<div class="dialog-note command-note">'+icon('info')+'<span>Sin nombres, contenido de mensajes, pruebas personales, publicaciones ni acciones sobre miembros. Solo consulta local.</span></div></section>';
    },
    mediation(){
      return html.heading('ORIENTACIÓN · RESUMEN DEMO','Mediaciones','Un resumen agregado de mediaciones lícitas de ejemplo, sin casos individuales.')+
      '<section class="hero status-hero"><span class="hero-graphic">'+icon('mediation')+'</span><div><div class="hero-label"><i></i> VISTA DE SOLO LECTURA</div><h2>Orientación y acuerdos</h2><p>Distribución ficticia por estado, con revisión humana previa a cualquier uso real.</p></div><div class="hero-stat"><strong>12</strong><small>Mediaciones demo</small></div></section>'+
      '<section class="metrics">'+html.metric('Orientación','3','Ejemplo','chat')+html.metric('Revisión','2','Revisión humana','clock')+html.metric('Cerradas','7','Ejemplo','tick',true)+'</section>'+
      '<div class="layout-grid"><section class="card">'+html.title('Distribución por estado','Agregados ficticios')+
      '<div class="mini-meter"><div><strong>3</strong><small>En orientación</small></div><div class="meter"><span class="meter-25"></span></div></div>'+
      '<div class="mini-meter"><div><strong>2</strong><small>En revisión humana</small></div><div class="meter"><span class="meter-17"></span></div></div>'+
      '<div class="mini-meter"><div><strong>7</strong><small>Cerradas</small></div><div class="meter"><span class="meter-58"></span></div></div></section>'+
      '<section class="card">'+html.title('Límites de esta vista','Solo lectura')+'<div class="dialog-note">'+icon('lock')+'<span>Sin personas, importes, monedas, cuentas, transacciones ni manejo de fondos. No crea ni gestiona mediaciones reales.</span></div><p class="section-help">Cualquier aplicación lícita futura requiere revisión humana y permisos apropiados. No hay conexión operativa.</p></section></div>';
    },
    commands(){
      return html.heading('GUÍA Y OPERACIÓN','Comandos','Catálogo organizado de acciones seguras. Aquí solo se muestran instrucciones.')+
      '<div class="command-grid">'+commandCatalog.map(([section,commands])=>'<section class="card">'+html.title(section)+'<div class="command-rows">'+commands.map(([cmd,desc])=>'<article class="command-item"><div><code>'+cmd+'</code><p>'+desc+'</p></div><span class="guide-chip">Guía</span></article>').join('')+'</div></section>').join('')+'</div>'+
      '<div class="dialog-note command-note">'+icon('lock')+'<span>Ningún comando se envía desde este prototipo; no hay token ni sesión de Telegram.</span></div>';
    },
    more(){
      return html.heading('HERRAMIENTAS DEL STAFF','Más','Accede a los módulos administrativos, las consultas y la guía.')+
      '<div class="more-grid"><section class="card quick-actions">'+html.title('Administración','Demo')+
      html.action('moderation','Moderación','Revisión, vista previa y confirmación','review')+
      html.action('announcements','Anuncios','Compositor local de texto e imagen','announcement')+
      html.action('assistant','Asistente IA','Preferencias y respuesta de ejemplo','sparkle')+
      html.action('settings','Configuración','Bienvenida, reglas y horario','settings')+'</section>'+
      '<section class="card quick-actions">'+html.title('Consultas y operación','Solo muestra')+
      html.action('status','Estado y monitoreo','Disponibilidad, tareas y métricas ficticias','activity')+
      html.action('reports','Reportes privados','Casos de moderación ficticios','report')+
      html.action('mediation','Mediaciones','Resumen agregado de ejemplo','mediation')+
      html.action('audit','Auditoría','Historial sintético','file')+
      html.action('commands','Comandos','Catálogo de ayuda, reglas e identidad','terminal')+'</section></div>';
    }
  };
  function clearAnnouncementImage(){
    imageGeneration++;
    if(announcementImage?.url)URL.revokeObjectURL(announcementImage.url);
    announcementImage=null;
    const modalImage=announcementDialog.querySelector('#announcement-dialog-image');
    modalImage.removeAttribute('src');modalImage.hidden=true;
  }
  function imageSignature(bytes,type){
    if(type==='image/png')return bytes.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n);
    if(type==='image/jpeg')return bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
    if(type==='image/webp')return bytes.length>=12&&[82,73,70,70].every((n,i)=>bytes[i]===n)&&[87,69,66,80].every((n,i)=>bytes[i+8]===n);
    return false;
  }
  async function loadAnnouncementImage(file){
    if(role!=='admin'||route!=='announcements')return;
    clearAnnouncementImage();announcementError='';updateAnnouncement();
    const generation=imageGeneration;
    if(!file)return;
    if(!imageTypes.has(file.type)||file.size<1||file.size>maxImageBytes){
      announcementError='Selecciona PNG, JPG o WebP válido de hasta 5 MB.';updateAnnouncement();return;
    }
    let url;
    try{
      const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
      if(!imageSignature(bytes,file.type))throw new Error('invalid image');
      if(generation!==imageGeneration||role!=='admin'||route!=='announcements')return;
      url=URL.createObjectURL(file);
      const probe=new Image();probe.src=url;await probe.decode();
      if(!probe.naturalWidth||!probe.naturalHeight||probe.naturalWidth>4096||probe.naturalHeight>4096)throw new Error('invalid dimensions');
      if(generation!==imageGeneration||role!=='admin'||route!=='announcements'){URL.revokeObjectURL(url);return}
      announcementImage={url,size:file.size,width:probe.naturalWidth,height:probe.naturalHeight};
      updateAnnouncement();
    }catch{
      if(url)URL.revokeObjectURL(url);
      if(generation===imageGeneration&&role==='admin'&&route==='announcements'){
        announcementError='No se pudo leer la imagen local. Usa PNG, JPG o WebP válido de hasta 4096 px por lado.';updateAnnouncement();
      }
    }
  }
  function announcementMessage(){return (announcement.mode==='image'?announcement.caption:announcement.body).trim()}
  function updateAnnouncement(){
    const root=document.querySelector('#announcement-preview-title');if(!root)return;
    const isImage=announcement.mode==='image';
    document.querySelector('#announcement-text-fields').hidden=isImage;
    document.querySelector('#announcement-image-fields').hidden=!isImage;
    root.textContent=announcement.title.trim()||'Título del anuncio';
    document.querySelector('#announcement-preview-body').textContent=announcementMessage()||(isImage?'Pie de imagen opcional.':'Escribe un mensaje de ejemplo.');
    const img=document.querySelector('#announcement-preview-image');
    if(isImage&&announcementImage){img.src=announcementImage.url;img.hidden=false}else{img.hidden=true;img.removeAttribute('src')}
    for(const key of ['title','body','caption'])document.querySelector('#announcement-'+key+'-count').textContent=String(announcement[key].length);
    document.querySelector('#announcement-file-status').textContent=announcementImage?'Imagen local lista · '+announcementImage.width+' × '+announcementImage.height+' px':'Sin imagen seleccionada';
    document.querySelector('#announcement-remove').disabled=role!=='admin'||!announcementImage;
    const error=document.querySelector('#announcement-error');error.textContent=announcementError;error.hidden=!announcementError;
    document.querySelector('#announcement-result').textContent=announcementResult;
  }
  function hydrateAnnouncement(){
    if(route!=='announcements'||!allowedRoutes[role].has('announcements'))return;
    document.querySelectorAll('[data-announcement]').forEach(input=>{
      const key=input.dataset.announcement;input.value=announcement[key];input.addEventListener('input',()=>{
        if(role!=='admin')return;announcement[key]=input.value;announcementError='';updateAnnouncement();
      });
    });
    document.querySelectorAll('[name=announcementMode]').forEach(input=>input.addEventListener('change',()=>{
      if(role!=='admin'||!input.checked||!['text','image'].includes(input.value))return;
      announcement.mode=input.value;announcementError='';
      if(announcement.mode==='text'){clearAnnouncementImage();document.querySelector('#announcement-file').value=''}
      updateAnnouncement();
    }));
    document.querySelector('#announcement-file').addEventListener('change',event=>loadAnnouncementImage(event.target.files?.[0]));
    updateAnnouncement();
  }
  function reviewAnnouncement(trigger){
    if(role!=='admin'||route!=='announcements')return;
    const title=announcement.title.trim(),body=announcementMessage();
    const massTag=/(^|[^\w@])@(all|everyone|here|todos|grupo|canal)\b/i;
    if(!title||title.length>80||announcement.body.length>1000||announcement.caption.length>300||(!body&&announcement.mode==='text')){
      announcementError='Completa el título y el mensaje de texto dentro de los límites.';updateAnnouncement();return;
    }
    if(massTag.test(title)||massTag.test(body)){
      announcementError='Elimina las etiquetas masivas. Usa texto plano dirigido a un solo grupo de ejemplo.';updateAnnouncement();return;
    }
    if(announcement.mode==='image'&&!announcementImage){
      announcementError='Selecciona y valida una imagen local antes de revisar.';updateAnnouncement();return;
    }
    announcementError='';updateAnnouncement();
    announcementTrigger=trigger;
    announcementPending={title,body,mode:announcement.mode,imageUrl:announcement.mode==='image'?announcementImage.url:null};
    announcementDialog.querySelector('#announcement-dialog-title-text').textContent=title;
    announcementDialog.querySelector('#announcement-dialog-body').textContent=body;
    const image=announcementDialog.querySelector('#announcement-dialog-image');
    if(announcementPending.imageUrl){image.src=announcementPending.imageUrl;image.hidden=false}else{image.hidden=true;image.removeAttribute('src')}
    announcementDialog.showModal();
  }
  function confirmAnnouncement(){
    if(role!=='admin'||route!=='announcements'||!announcementPending)return;
    announcementPending=null;
    announcementResult='Anuncio de ejemplo revisado y simulado · No publicado';
    updateAnnouncement();announcementDialog.close();
    notify('Simulación completada. No se envió ni publicó ningún anuncio.');
  }
  function resetAnnouncement(){
    if(role!=='admin'||route!=='announcements')return;
    clearAnnouncementImage();announcement={...announcementDefaults};announcementPending=null;announcementError='';announcementResult='Sin simulación registrada';go(route);
  }
  function optionMarkup(values,selected){
    return Object.entries(values).map(([value,label])=>'<option value="'+value+'"'+(selected===value?' selected':'')+'>'+label+'</option>').join('');
  }
  function updateAiPreview(){
    const state=document.querySelector('#ai-preview-state'),example=document.querySelector('#ai-example');
    if(!state||!example)return;
    state.textContent=(draft.aiEnabled?'Habilitado · ':'Deshabilitado · ')+(aiTones[draft.aiTone]||'Cordial');
    state.className='ai-preview-state state-label'+(draft.aiEnabled?' complete':'');
    example.textContent=draft.aiEnabled?(aiExamples[draft.aiTone]||aiExamples.cordial):'Asistente desactivado en la maqueta. No se genera una respuesta.';
  }
  function updateFlowSummary(){
    const el=document.querySelector('#flow-summary');if(!el)return;
    el.innerHTML=[['Verificación',draft.verificationEnabled],['Bienvenida',draft.welcomeEnabled],['Horario',draft.quiet]].map(([label,on])=>'<span class="state-label'+(on?' complete':'')+'">'+label+' · '+(on?'Activo':'Inactivo')+'</span>').join('');
  }
  function showModerationPreview(trigger){
    if(route!=='moderation'||role!=='admin')return;
    if(!Object.hasOwn(moderationActions,moderationAction)||!Object.hasOwn(moderationReasons,moderationReason))return;
    moderationTrigger=trigger;moderationPending={action:moderationAction,reason:moderationReason};
    moderationDialog.querySelector('#mod-dialog-action').textContent=moderationActions[moderationAction];
    moderationDialog.querySelector('#mod-dialog-reason').textContent=moderationReasons[moderationReason];
    moderationDialog.showModal();
  }
  function confirmModeration(){
    if(route!=='moderation'||role!=='admin'||!moderationPending)return;
    const action=moderationPending.action,reason=moderationPending.reason;
    moderationPending=null;
    moderationResult=moderationActions[action]+' · '+moderationReasons[reason]+' · Registrado solo en demo';
    const result=document.querySelector('#moderation-result');if(result)result.textContent=moderationResult;
    moderationDialog.close();
    notify('Simulación registrada. No hubo ninguna acción en Telegram.');
  }
  function numberField(name,title,min,max){
    return '<label class="form-label">'+title+'<input type="number" inputmode="numeric" class="input" data-setting="'+name+'" min="'+min+'" max="'+max+'" step="1"'+(role==='admin'?'':' disabled')+'></label>';
  }
  function communityRows(){
    const list=verification.filter(v=>filter==='all'||v.state===filter);
    return list.length?list.map(v=>'<article class="audit-row profile-row"><button class="profile-open" data-profile="'+v.key+'" aria-haspopup="dialog" aria-label="Abrir ficha de '+v.name+'"><span class="person-avatar">'+v.initials+'</span><span class="audit-body"><strong>'+v.name+'</strong><small>'+v.detail+'</small></span><span class="state-label'+(v.state==='complete'?' complete':'')+'">'+(v.state==='complete'?'Verificado':'Pendiente')+'</span><span class="row-chevron">'+icon('chevron')+'</span></button></article>').join(''):'<p class="empty">No hay resultados de ejemplo.</p>';
  }
  function reportRows(){
    const list=reportCases.filter(c=>reportFilter==='all'||c.state===reportFilter);
    return list.length?list.map(c=>'<article class="audit-row report-row"><span class="audit-icon'+(c.state==='pending'?' orange':c.state==='review'?' review':'')+'">'+icon(c.state==='resolved'?'tick':c.state==='review'?'report':'clock')+'</span><div class="audit-body"><strong>'+c.title+'</strong><small>'+c.category+' · Ficticio</small></div><span class="state-label'+(c.state==='resolved'?' complete':c.state==='review'?' review':'')+'">'+reportStates[c.state]+'</span></article>').join(''):'<p class="empty">No hay casos de ejemplo.</p>';
  }
  function openProfile(key,trigger){
    if(route!=='community'||!allowedRoutes[role].has('community'))return;
    const person=verification.find(v=>v.key===key);if(!person)return;
    profileTrigger=trigger;
    profileDialog.querySelector('#profile-initials').textContent=person.initials;
    profileDialog.querySelector('#profile-name').textContent=person.name;
    const state=profileDialog.querySelector('#profile-verification');
    state.textContent=person.state==='complete'?'Verificado · Ejemplo':'Pendiente · Ejemplo';
    state.className='state-label'+(person.state==='complete'?' complete':'');
    profileDialog.querySelector('#profile-role').textContent=person.role;
    profileDialog.querySelector('#profile-detail').textContent=person.detail;
    profileDialog.showModal();
  }
  function auditRows(){
    const list=audit.filter(e=>auditFilter==='all'||e.kind===auditFilter);
    return list.length?list.map(html.auditRow).join(''):'<p class="empty">No hay eventos de ejemplo.</p>';
  }
  function nav(id,mobile=false){
    const target=document.getElementById(id);
    const active=mobile&&!mobileItems.includes(route)?'more':route;
    const item=key=>'<button type="button" data-route="'+key+'" class="nav-item" '+(key===active?'aria-current="page"':'')+'><span data-icon="'+NAMES[key][1]+'"></span><span>'+NAMES[key][0]+'</span></button>';
    target.innerHTML=mobile?mobileItems.map(item).join(''):desktopGroups.map(([label,items])=>'<div class="nav-group"><p>'+label+'</p>'+items.map(item).join('')+'</div>').join('');
  }
  function iconsIn(root=document){
    root.querySelectorAll('[data-icon]').forEach(node=>{if (!node.querySelector('svg')) node.innerHTML=icon(node.dataset.icon);});
  }
  function preview(){
    const el=document.querySelector('#welcome-preview');
    if(el) el.textContent=draft.welcome.replaceAll('{nombre}','Participante de prueba');
  }
  function hydrate(){
    screen.querySelectorAll('[data-setting]').forEach(input=>{
      const name=input.dataset.setting;
      if(input.type==='checkbox') input.checked=Boolean(draft[name]);
      else input.value=draft[name];
      input.addEventListener('input',()=>{
        if(role!=='admin')return;
        draft[name]=input.type==='checkbox'?input.checked:input.type==='number'?(input.value===''?'':Number(input.value)):input.value;
        if(name==='welcome')preview();
        if(name==='aiEnabled'||name==='aiTone')updateAiPreview();
        if(['verificationEnabled','welcomeEnabled','quiet'].includes(name))updateFlowSummary();
      });
    });
    preview();updateAiPreview();updateFlowSummary();hydrateAnnouncement();
    const result=document.querySelector('#moderation-result');if(result)result.textContent=moderationResult;
    const action=document.querySelector('#moderation-action'),reason=document.querySelector('#moderation-reason');
    if(action)action.addEventListener('change',()=>{if(role==='admin'&&Object.hasOwn(moderationActions,action.value))moderationAction=action.value});
    if(reason)reason.addEventListener('change',()=>{if(role==='admin'&&Object.hasOwn(moderationReasons,reason.value))moderationReason=reason.value});
  }
  function go(key,focus=false){
    if(!Object.hasOwn(pages,key))key='home';
    route=key;
    document.getElementById('header-section').textContent=NAMES[key][0];
    screen.innerHTML=allowedRoutes[role].has(key)?pages[key]():
      html.heading('ACCESO · ROL SIMULADO',NAMES[key][0],'Esta sección no forma parte del rol seleccionado.')+
      '<section class="card locked-card"><span class="locked-icon">'+icon('lock')+'</span><h2>Vista restringida</h2><p>Simula un rol autorizado para consultar esta sección. Este control es una demostración visual; la autorización de producción debe validarse en el servidor.</p><button class="primary-button" id="manage-role">Cambiar vista por rol</button><button class="secondary-button" data-route="home">Volver a Inicio</button></section>';
    screen.classList.remove('screen-in');
    void screen.offsetWidth;
    screen.classList.add('screen-in');
    nav('desktop-nav');nav('mobile-nav',true);iconsIn();
    hydrate();
    if(focus){
      clearTimeout(toastTimer);toast.hidden=true;
      window.scrollTo({top:0,behavior:'instant'});
      document.getElementById('screen-title')?.focus({preventScroll:true});
    }
  }
  function notify(message){
    clearTimeout(toastTimer);
    toast.textContent=message;
    toast.hidden=false;
    toastTimer=setTimeout(()=>{toast.hidden=true},4200);
  }
  function roleDialog(){
    dialog.querySelectorAll('input[name=role]').forEach(input=>{input.checked=input.value===role});
    dialog.showModal();
  }
  function hasValid(name,min,max){
    return Number.isInteger(draft[name])&&draft[name]>=min&&draft[name]<=max;
  }
  function save(){
    if(role!=='admin')return;
    if(route==='protection'){
      if(!hasValid('maxMessages',1,30)||!hasValid('windowSeconds',5,60)){
        notify('Revisa los parámetros: mensajes 1–30 y ventana 5–60 segundos.');
        return;
      }
      for(const key of ['antiSpam','flood','notice','maxMessages','windowSeconds'])saved[key]=draft[key];
    }else if(route==='settings'){
      if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.quietStart)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.quietEnd)){
        notify('Selecciona horas válidas.');return;
      }
      for(const key of ['verificationEnabled','welcomeEnabled','welcome','rules','farewell','quiet','quietStart','quietEnd'])saved[key]=draft[key];
    }else if(route==='assistant'){
      if(!Object.hasOwn(aiTones,draft.aiTone))return;
      for(const key of ['aiEnabled','aiTone'])saved[key]=draft[key];
    }else return;
    notify('Ajustes guardados solo en esta vista de demostración.');
  }
  function reset(){
    if(role!=='admin')return;
    const keys=route==='protection'?['antiSpam','flood','notice','maxMessages','windowSeconds']:route==='assistant'?['aiEnabled','aiTone']:['verificationEnabled','welcomeEnabled','welcome','rules','farewell','quiet','quietStart','quietEnd'];
    for(const key of keys)draft[key]=saved[key];
    go(route);
    notify('Cambios sin guardar descartados.');
  }
  document.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b)return;
    if(b.dataset.route){go(b.dataset.route,true);return}
    if(b.id==='announcement-review'){reviewAnnouncement(b);return}
    if(b.id==='announcement-confirm'){confirmAnnouncement();return}
    if(b.id==='announcement-reset'){resetAnnouncement();return}
    if(b.id==='announcement-remove'&&route==='announcements'&&role==='admin'){
      clearAnnouncementImage();document.querySelector('#announcement-file').value='';announcementError='';updateAnnouncement();return
    }
    if(Object.hasOwn(b.dataset,'closeAnnouncement')){announcementPending=null;announcementDialog.close();return}
    if(b.id==='moderation-preview'){showModerationPreview(b);return}
    if(b.id==='moderation-confirm'){confirmModeration();return}
    if(Object.hasOwn(b.dataset,'closeModeration')){moderationPending=null;moderationDialog.close();return}
    if(Object.hasOwn(b.dataset,'filter')){
      filter=b.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.filter===filter)));
      document.getElementById('community-list').innerHTML=communityRows();return
    }
    if(Object.hasOwn(b.dataset,'profile')){openProfile(b.dataset.profile,b);return}
    if(Object.hasOwn(b.dataset,'closeProfile')){profileDialog.close();return}
    if(Object.hasOwn(b.dataset,'reportFilter')){
      if(route!=='reports'||!allowedRoutes[role].has('reports'))return;
      reportFilter=b.dataset.reportFilter;
      document.querySelectorAll('[data-report-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.reportFilter===reportFilter)));
      document.getElementById('report-list').innerHTML=reportRows();return
    }
    if(Object.hasOwn(b.dataset,'auditFilter')){
      auditFilter=b.dataset.auditFilter;
      document.querySelectorAll('[data-audit-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.auditFilter===auditFilter)));
      document.getElementById('audit-list').innerHTML=auditRows();return
    }
    if(b.id==='role-button'||b.id==='manage-role'){roleDialog();return}
    if(Object.hasOwn(b.dataset,'close')){dialog.close();roleButton.focus();return}
    if(b.id==='apply-role'){
      const next=dialog.querySelector('input[name=role]:checked')?.value;
      if(Object.hasOwn(roleNames,next)){role=next;draft={...saved};moderationPending=null;clearAnnouncementImage();announcement={...announcementDefaults};announcementPending=null;announcementError='';announcementResult='Sin simulación registrada';document.getElementById('role-label').textContent=roleNames[role];roleButton.setAttribute('aria-label','Cambiar rol simulado. Rol actual: '+roleNames[role]+'. No cambia permisos reales.');go(route)}
      dialog.close();roleButton.focus();notify('Vista por rol simulada actualizada.');return
    }
    if(Object.hasOwn(b.dataset,'save'))save();
    if(Object.hasOwn(b.dataset,'reset'))reset();
  });
  dialog.addEventListener('close',()=>{roleButton.focus()});
  profileDialog.addEventListener('close',()=>{if(profileTrigger?.isConnected)profileTrigger.focus();profileTrigger=null});
  moderationDialog.addEventListener('close',()=>{moderationPending=null;if(moderationTrigger?.isConnected)moderationTrigger.focus();moderationTrigger=null});
  announcementDialog.addEventListener('close',()=>{announcementPending=null;const image=announcementDialog.querySelector('#announcement-dialog-image');image.removeAttribute('src');image.hidden=true;if(announcementTrigger?.isConnected)announcementTrigger.focus();announcementTrigger=null});
  window.addEventListener('pagehide',()=>{clearAnnouncementImage()});
  go('home');
})();
