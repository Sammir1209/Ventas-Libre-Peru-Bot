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
    info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7h.01"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(icons[name]||icons.info)+'</svg>';
  }
  const NAMES = {
    home:['Inicio','home'], community:['Comunidad','users'], protection:['Protección','shield'],
    settings:['Ajustes','settings'], status:['Estado','activity'], audit:['Auditoría','file'],
    commands:['Comandos','terminal'], more:['Más','more']
  };
  const desktopItems = ['home','community','protection','settings','status','audit','commands'];
  const mobileItems = ['home','community','protection','settings','more'];
  const roleNames = {admin:'Admin demo',moderator:'Moderador demo',viewer:'Lectura demo'};
  const allowedRoutes = {
    admin:new Set(Object.keys(NAMES)),
    moderator:new Set(['home','community','protection','settings','status','commands','more']),
    viewer:new Set(['home','commands','more'])
  };
  const screen = document.querySelector('#screen');
  const dialog = document.querySelector('#role-dialog');
  const roleButton = document.querySelector('#role-button');
  const toast = document.querySelector('#toast');
  let route = 'home', role = 'admin', filter = 'all', auditFilter = 'all', toastTimer;
  const roles = [
    ['admin','Administrador','Configura los parámetros de demostración.'],
    ['moderator','Moderador','Consulta comunidad, parámetros y estado; no ve la auditoría.'],
    ['viewer','Solo lectura','Consulta el inicio y la guía de comandos.']
  ];
  const initial = Object.freeze({
    antiSpam:true,flood:true,notice:true,maxMessages:6,windowSeconds:10,
    welcome:'¡Bienvenido a Ventas Libre Perú, {nombre}! ✨\nRespeta a la comunidad y consulta las normas con /rules. Que tengas una excelente estadía.',
    rules:'1. Trata a los demás con respeto.\n2. Evita el spam y el contenido indebido.\n3. Sigue las indicaciones del equipo de staff.',
    farewell:'Gracias por ser parte de nuestra comunidad. ¡Hasta pronto!',
    quiet:false,quietStart:'22:00',quietEnd:'07:00'
  });
  let saved = {...initial};
  let draft = {...initial};
  const verification = [
    {name:'Participante de prueba 01',state:'pending',detail:'Pendiente de completar los requisitos'},
    {name:'Participante de prueba 02',state:'complete',detail:'Requisitos completados · Ejemplo'},
    {name:'Participante de prueba 03',state:'pending',detail:'Pendiente de confirmación'},
    {name:'Participante de prueba 04',state:'complete',detail:'Requisitos completados · Ejemplo'}
  ];
  const audit = [
    {kind:'community',icon:'tick',title:'Verificación de ejemplo completada',desc:'Evento simulado de comunidad',time:'10:42'},
    {kind:'protection',icon:'shield',title:'Evento de protección registrado',desc:'Métrica agregada · Ejemplo',time:'10:15'},
    {kind:'settings',icon:'settings',title:'Plantilla revisada',desc:'Cambio ficticio de configuración',time:'09:58'},
    {kind:'system',icon:'server',title:'Instancia de prueba disponible',desc:'Estado simulado · Sin conexión real',time:'09:30'}
  ];
  const commandCatalog = [
    ['Ayuda y orientación',[['/help','Abre la guía de funciones.'],['/rules','Consulta las reglas de la comunidad.']]],
    ['Verificación',[['/start','Opciones e instrucciones iniciales del bot.'],['Ya me uní','El botón del mensaje de bienvenida comprueba grupos requeridos en el flujo real.']]],
    ['Configuración e identidad',[['/configuracion','Guía de configuración del bot.'],['/logo','Selector de logo con confirmación.'],['/identidad','Acceso alternativo al selector de identidad.']]]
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
      html.action('commands','Catálogo de comandos','Ayuda, reglas e identidad','terminal')+
      '</div></section></div>'+
      '<section class="card recent-card"><div class="section-label"><h2>Actividad reciente</h2><button data-route="audit" class="link-button">Ver auditoría</button></div><div class="list">'+audit.slice(0,2).map(html.auditRow).join('')+'</div></section>';
    },
    community(){
      return html.heading('GESTIÓN DE COMUNIDAD','Comunidad','Verificaciones y roles de ejemplo. No hay miembros reales.')+
      '<section class="metrics">'+html.metric('Verificados','1.198','Muestra sintética','tick',true)+html.metric('Pendientes','50','Muestra sintética','clock')+html.metric('Roles','3','Perfiles en demo','users')+'</section>'+
      '<div class="layout-grid"><section class="card">'+html.title('Verificación de entrada','Muestra de 4 registros')+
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
      return html.heading('PERSONALIZACIÓN','Ajustes','Organiza bienvenida, reglas, despedida y horario de ejemplo.')+html.readonly()+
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
    commands(){
      return html.heading('GUÍA Y OPERACIÓN','Comandos','Catálogo organizado de acciones seguras. Aquí solo se muestran instrucciones.')+
      '<div class="command-grid">'+commandCatalog.map(([section,commands])=>'<section class="card">'+html.title(section)+'<div class="command-rows">'+commands.map(([cmd,desc])=>'<article class="command-item"><div><code>'+cmd+'</code><p>'+desc+'</p></div><span class="guide-chip">Guía</span></article>').join('')+'</div></section>').join('')+'</div>'+
      '<div class="dialog-note command-note">'+icon('lock')+'<span>Ningún comando se envía desde este prototipo; no hay token ni sesión de Telegram.</span></div>';
    },
    more(){
      return html.heading('HERRAMIENTAS DEL STAFF','Más','Consulta las secciones de operación y documentación.')+
      '<div class="card quick-actions">'+html.action('status','Estado y monitoreo','Disponibilidad, tareas y métricas ficticias','activity')+html.action('audit','Auditoría','Historial sintético','file')+html.action('commands','Comandos','Catálogo de ayuda, reglas e identidad','terminal')+'</div>';
    }
  };
  function numberField(name,title,min,max){
    return '<label class="form-label">'+title+'<input type="number" inputmode="numeric" class="input" data-setting="'+name+'" min="'+min+'" max="'+max+'" step="1"'+(role==='admin'?'':' disabled')+'></label>';
  }
  function communityRows(){
    const list=verification.filter(v=>filter==='all'||v.state===filter);
    return list.length?list.map(v=>'<article class="audit-row"><span class="audit-icon'+(v.state==='pending'?' orange':'')+'">'+icon(v.state==='pending'?'clock':'tick')+'</span><div class="audit-body"><strong>'+v.name+'</strong><small>'+v.detail+'</small></div><span class="state-label'+(v.state==='complete'?' complete':'')+'">'+(v.state==='complete'?'Verificado':'Pendiente')+'</span></article>').join(''):'<p class="empty">No hay resultados de ejemplo.</p>';
  }
  function auditRows(){
    const list=audit.filter(e=>auditFilter==='all'||e.kind===auditFilter);
    return list.length?list.map(html.auditRow).join(''):'<p class="empty">No hay eventos de ejemplo.</p>';
  }
  function nav(id,mobile=false){
    const target=document.getElementById(id);
    const active=mobile&&!mobileItems.includes(route)?'more':route;
    const items=mobile?mobileItems:desktopItems;
    target.innerHTML=items.map(key=>'<button type="button" data-route="'+key+'" class="nav-item" '+(key===active?'aria-current="page"':'')+'><span data-icon="'+NAMES[key][1]+'"></span><span>'+NAMES[key][0]+'</span></button>').join('');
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
      });
    });
    preview();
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
      for(const key of ['welcome','rules','farewell','quiet','quietStart','quietEnd'])saved[key]=draft[key];
    }else return;
    notify('Ajustes guardados solo en esta vista de demostración.');
  }
  function reset(){
    if(role!=='admin')return;
    const keys=route==='protection'?['antiSpam','flood','notice','maxMessages','windowSeconds']:['welcome','rules','farewell','quiet','quietStart','quietEnd'];
    for(const key of keys)draft[key]=saved[key];
    go(route);
    notify('Cambios sin guardar descartados.');
  }
  document.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b)return;
    if(b.dataset.route){go(b.dataset.route,true);return}
    if(Object.hasOwn(b.dataset,'filter')){
      filter=b.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.filter===filter)));
      document.getElementById('community-list').innerHTML=communityRows();return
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
      if(Object.hasOwn(roleNames,next)){role=next;draft={...saved};document.getElementById('role-label').textContent=roleNames[role];roleButton.setAttribute('aria-label','Cambiar rol simulado. Rol actual: '+roleNames[role]+'. No cambia permisos reales.');go(route)}
      dialog.close();roleButton.focus();notify('Vista por rol simulada actualizada.');return
    }
    if(Object.hasOwn(b.dataset,'save'))save();
    if(Object.hasOwn(b.dataset,'reset'))reset();
  });
  dialog.addEventListener('close',()=>{roleButton.focus()});
  go('home');
})();
