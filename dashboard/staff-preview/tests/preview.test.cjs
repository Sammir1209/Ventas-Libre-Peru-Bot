'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const { chromium } = require('playwright');

async function main(){
  const dist = path.join(__dirname,'..','dist');
  const screenshots = path.join(__dirname,'..','screenshots');
  fs.mkdirSync(screenshots,{recursive:true});
  const types = { '/':'text/html', '/index.html':'text/html', '/styles.css':'text/css', '/app.js':'application/javascript' };
  const server = http.createServer((req,res)=>{
    if(req.method!=='GET' || !Object.hasOwn(types,req.url)){
      res.writeHead(req.url==='/favicon.ico'?204:404);res.end();return;
    }
    res.writeHead(200,{ 'Content-Type':types[req.url]+';charset=utf-8' });
    res.end(fs.readFileSync(path.join(dist,req.url==='/'?'index.html':req.url.slice(1))));
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  const base='http://127.0.0.1:'+server.address().port;
  let browser;
  try { browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_EXECUTABLE||'/usr/bin/chromium',
    headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']
  }); } catch(error) { await new Promise(resolve=>server.close(resolve)); throw error; }
  const requests=[],external=[],errors=[],violations=[];
  let count=0,syntheticImage=null;
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const page=await context.newPage();
  page.on('request',r=>requests.push(r.url()));
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/Content Security Policy/.test(m.text()))violations.push(m.text())});
  await page.route('**/*',route=>{
    if(!route.request().url().startsWith(base+'/')){external.push(route.request().url());return route.abort()}
    return route.continue();
  });
  async function check(title,fn){await fn();count++;console.log('✓ '+title)}
  async function wideEnough(target=page){
    const state=await target.evaluate(()=>({vw:document.documentElement.clientWidth,sw:document.documentElement.scrollWidth,
      hidden:[...document.querySelectorAll('.mobile-nav .nav-item')].filter(n=>{
        const r=n.getBoundingClientRect();return r.width&&n.scrollWidth>n.clientWidth+1;
      }).length}));
    assert.ok(state.sw<=state.vw+1,'horizontal overflow '+JSON.stringify(state));
    assert.equal(state.hidden,0,'mobile navigation labels clip');
  }
  const go=async(name)=>page.locator('#mobile-nav').getByRole('button',{name,exact:true}).click();
  const more=async(name)=>{await go('Más');await page.locator('#screen').getByRole('button',{name:new RegExp(name)}).click()};
  const screenshot=async(target,file,full=false)=>{
    await target.evaluate(()=>window.scrollTo(0,0));
    // Full-page design export moves controls to the document edge only for the
    // screenshot, so they do not obscure cards. Viewport tests use real layout.
    await target.evaluate(full=>{ document.getElementById('toast').hidden=true; document.documentElement.classList.toggle('preview-export',full) },full);
    try { return await target.screenshot({path:path.join(screenshots,file),fullPage:full}); }
    finally { await target.evaluate(()=>document.documentElement.classList.remove('preview-export')); }
  };
  try{
    await page.goto(base+'/');
    await check('390x844 home, clear demo label, five tabs, responsive layout',async()=>{
      await page.getByRole('heading',{name:'Hola, equipo de staff'}).waitFor();
      assert.equal(await page.locator('#mobile-nav button').count(),5);
      assert.match(await page.locator('.sandbox-banner').innerText(),/Sin conexión a Telegram/);
      await wideEnough();await screenshot(page,'01-inicio-mobile.png');
      await screenshot(page,'01b-inicio-mobile-full.png',true);
    });
    await check('synthetic community state filter and role list',async()=>{
      await go('Comunidad');
      await page.getByRole('button',{name:'Pendientes',exact:true}).click();
      const rows=page.locator('#community-list .audit-row');assert.equal(await rows.count(),2);
      assert.equal(await page.locator('#community-list .state-label.complete').count(),0);
      await wideEnough();
    });
    await check('minimal synthetic profile: exact fields, focus and dismiss',async()=>{
      await go('Comunidad');
      await page.getByRole('button',{name:'Todos',exact:true}).click();
      const profile=page.getByRole('button',{name:'Abrir ficha de Participante de prueba 02'});
      await profile.click();
      const modal=page.getByRole('dialog',{name:'Participante de prueba 02'});
      await modal.waitFor();assert.match(await modal.innerText(),/Verificado · Ejemplo/);
      assert.match(await modal.innerText(),/Miembro demo/);
      assert.equal(await modal.locator('#profile-initials').innerText(),'P2');
      assert.equal(await modal.locator('input,textarea,a').count(),0);
      assert.equal(await modal.locator('#profile-info button').count(),0);
      await screenshot(page,'07-perfil-mobile.png');
      await modal.getByRole('button',{name:'Volver a Comunidad'}).click();
      assert.equal(await modal.count(),0);await page.waitForFunction(()=>document.activeElement?.dataset?.profile==='p2');
      await wideEnough();
    });
    await check('protection mock toggles and invalid input handling',async()=>{
      await go('Protección');const spam=page.getByRole('switch',{name:'Antispam'});
      assert.equal(await spam.isChecked(),true);await spam.uncheck();
      const max=page.locator('[data-setting=maxMessages]');await max.fill('45');
      await page.getByRole('button',{name:'Guardar en demo'}).click();
      assert.match(await page.getByRole('status').innerText(),/Revisa/);
      await max.fill('7');
      await page.getByRole('button',{name:'Guardar en demo'}).click();
      assert.match(await page.getByRole('status').innerText(),/solo en esta vista/);
      await go('Inicio');await go('Protección');
      assert.equal(await spam.isChecked(),false);assert.equal(await max.inputValue(),'7');
      await wideEnough();
    });
    await check('settings preview safely renders typed text as text',async()=>{
      await go('Ajustes');
      const welcome=page.locator('[data-setting=welcome]');
      await welcome.fill('Hola {nombre} <img src=x onerror=alert(1)>');
      assert.equal(await page.locator('#welcome-preview').innerText(),'Hola Participante de prueba <img src=x onerror=alert(1)>');
      assert.equal(await page.locator('#welcome-preview img').count(),0);
      await page.getByRole('button',{name:'Restablecer'}).click();
      assert.match(await welcome.inputValue(),/Bienvenido/);
      await screenshot(page,'02-ajustes-mobile.png');await screenshot(page,'02b-ajustes-mobile-full.png',true);await wideEnough();
    });
    await check('manual verification, welcome and quiet status changes are local',async()=>{
      await go('Ajustes');
      const verification=page.getByRole('switch',{name:'Verificación de entrada'});
      const welcome=page.getByRole('switch',{name:'Bienvenida tras verificar'});
      assert.equal(await verification.isChecked(),true);assert.equal(await welcome.isChecked(),true);
      await verification.uncheck();await welcome.uncheck();await page.getByRole('switch',{name:'Horario de ejemplo'}).check();
      const status=page.locator('#flow-summary');assert.match(await status.innerText(),/Verificación · Inactivo/);assert.match(await status.innerText(),/Bienvenida · Inactivo/);assert.match(await status.innerText(),/Horario · Activo/);
      await page.getByRole('button',{name:'Restablecer'}).click();
      assert.equal(await verification.isChecked(),true);
      await wideEnough();
    });
    await check('individual conceptual moderation preview, cancel and explicit confirm',async()=>{
      await more('Moderación');
      await page.getByRole('heading',{name:'Moderación',exact:true}).waitFor();
      assert.match(await page.locator('#moderation-result').innerText(),/Sin simulación registrada/);
      await page.locator('#moderation-action').selectOption('warning');await page.locator('#moderation-reason').selectOption('rules');
      await page.getByRole('button',{name:'Previsualizar simulación'}).click();
      const modal=page.getByRole('dialog',{name:'Revisar antes de confirmar'});
      await modal.waitFor();assert.match(await modal.innerText(),/Advertencia de ejemplo/);assert.match(await modal.innerText(),/Normas de convivencia/);
      await screenshot(page,'12-moderacion-confirmacion-mobile.png');
      await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
      assert.match(await page.locator('#moderation-result').innerText(),/Sin simulación registrada/);
      await page.locator('#moderation-action').selectOption('review');await page.locator('#moderation-reason').selectOption('context');
      await page.getByRole('button',{name:'Previsualizar simulación'}).click();
      await modal.getByRole('button',{name:'Registrar simulación'}).click();
      assert.match(await page.locator('#moderation-result').innerText(),/Revisión humana de ejemplo/);
      assert.match(await page.getByRole('status').innerText(),/No hubo ninguna acción en Telegram/);
      await page.locator('#moderation-action').selectOption('restore');await page.locator('#moderation-reason').selectOption('restoration');
      await page.getByRole('button',{name:'Previsualizar simulación'}).click();await modal.getByRole('button',{name:'Registrar simulación'}).click();
      assert.match(await page.locator('#moderation-result').innerText(),/Restablecimiento de ejemplo/);
      assert.equal(await page.locator('#screen input[type=text],#screen textarea,#screen a').count(),0);
      await screenshot(page,'13-moderacion-mobile.png');await screenshot(page,'13b-moderacion-mobile-full.png',true);await wideEnough();
    });
    await check('AI configuration is prewritten, invocation-only and local',async()=>{
      await more('Asistente IA');await page.getByRole('heading',{name:'Asistente IA',exact:true}).waitFor();
      assert.equal(await page.getByRole('switch',{name:'Asistente habilitado'}).isChecked(),true);
      assert.equal(await page.getByRole('combobox',{name:/Alcance/}).isDisabled(),true);
      assert.match(await page.locator('#ai-example').innerText(),/¡Hola!/);
      await page.locator('[data-setting=aiTone]').selectOption('formal');
      assert.match(await page.locator('#ai-example').innerText(),/Las reglas de la comunidad/);
      await page.getByRole('switch',{name:'Asistente habilitado'}).uncheck();
      assert.match(await page.locator('#ai-example').innerText(),/Asistente desactivado/);
      await page.getByRole('switch',{name:'Asistente habilitado'}).check();
      await page.getByRole('button',{name:'Guardar en demo'}).click();await go('Inicio');await more('Asistente IA');
      assert.equal(await page.locator('[data-setting=aiTone]').inputValue(),'formal');
      assert.equal(await page.locator('#screen input[type=password],#screen textarea,#screen input[type=text]').count(),0);
      await screenshot(page,'14-ia-mobile.png');await screenshot(page,'14b-ia-mobile-full.png',true);await wideEnough();
    });
    await check('announcement text composer uses one fake group, validates and confirms only mock',async()=>{
      await more('Anuncios');await page.getByRole('heading',{name:'Anuncios',exact:true}).waitFor();
      const title=page.locator('#announcement-title'),body=page.locator('#announcement-body');
      assert.equal(await page.getByRole('combobox',{name:'Destino'}).isDisabled(),true);
      assert.equal(await page.getByRole('combobox',{name:'Destino'}).locator('option').count(),1);
      await title.fill('Comunicado de prueba');await body.fill('Hola <b>comunidad</b> @everyone');
      assert.equal(await page.locator('#announcement-preview-body b').count(),0);
      assert.match(await page.locator('#announcement-preview-body').innerText(),/<b>comunidad<\/b>/);
      await page.getByRole('button',{name:'Revisar anuncio',exact:true}).click();
      assert.match(await page.locator('#announcement-error').innerText(),/etiquetas masivas/);
      await body.fill('Mensaje ficticio para un único grupo.');
      await page.getByRole('button',{name:'Revisar anuncio',exact:true}).click();
      let modal=page.getByRole('dialog',{name:'Revisar anuncio'});
      await modal.waitFor();assert.match(await modal.innerText(),/Comunidad de ejemplo/);
      assert.match(await modal.innerText(),/Mensaje ficticio para un único grupo/);
      await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
      assert.match(await page.locator('#announcement-result').innerText(),/Sin simulación registrada/);
      await page.getByRole('button',{name:'Revisar anuncio',exact:true}).click();
      await modal.getByRole('button',{name:'Confirmar simulación'}).click();
      assert.match(await page.locator('#announcement-result').innerText(),/No publicado/);
      assert.match(await page.getByRole('status').innerText(),/No se envió ni publicó/);
      await screenshot(page,'17-anuncio-texto-mobile.png');await screenshot(page,'17b-anuncio-texto-mobile-full.png',true);await wideEnough();
    });
    await check('announcement image validation, local preview and simulated confirmation',async()=>{
      await page.locator('[name=announcementMode][value=image]').check();
      await page.getByRole('button',{name:'Revisar anuncio',exact:true}).click();
      assert.match(await page.locator('#announcement-error').innerText(),/Selecciona y valida/);
      const file=page.locator('#announcement-file');
      await file.setInputFiles({name:'invalid.txt',mimeType:'text/plain',buffer:Buffer.from('not an image')});
      await page.waitForFunction(()=>document.querySelector('#announcement-error')?.textContent.includes('PNG, JPG o WebP'));
      await file.setInputFiles({name:'large.png',mimeType:'image/png',buffer:Buffer.alloc(5*1024*1024+1)});
      await page.waitForFunction(()=>document.querySelector('#announcement-error')?.textContent.includes('5 MB'));
      await file.setInputFiles({name:'fake.png',mimeType:'image/png',buffer:Buffer.from('fake signature')});
      await page.waitForFunction(()=>document.querySelector('#announcement-error')?.textContent.includes('No se pudo leer'));
      const dataUrl=await page.evaluate(()=>{
        const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
        const ctx=canvas.getContext('2d');const gradient=ctx.createLinearGradient(0,0,640,360);gradient.addColorStop(0,'#30201a');gradient.addColorStop(1,'#b5612b');ctx.fillStyle=gradient;ctx.fillRect(0,0,640,360);
        ctx.strokeStyle='#ffbd76';ctx.lineWidth=3;ctx.strokeRect(18,18,604,324);
        ctx.fillStyle='#ffbd76';ctx.font='700 25px sans-serif';ctx.fillText('VLP  •  DEMO',46,80);
        ctx.fillStyle='#fff4e7';ctx.font='700 46px sans-serif';ctx.fillText('Un espacio',46,170);ctx.fillText('para todos',46,225);
        ctx.fillStyle='#f5d1b1';ctx.font='20px sans-serif';ctx.fillText('Imagen ficticia de ejemplo',48,298);
        return canvas.toDataURL('image/png');
      });
      const valid={name:'anuncio-demo.png',mimeType:'image/png',buffer:Buffer.from(dataUrl.split(',')[1],'base64')};syntheticImage=valid;
      await file.setInputFiles(valid);
      await page.waitForFunction(()=>{const img=document.querySelector('#announcement-preview-image');return img&&!img.hidden&&img.complete&&img.naturalWidth===640});
      assert.match(await page.locator('#announcement-preview-image').getAttribute('src'),/^blob:/);
      await page.locator('#announcement-caption').fill('Imagen local de ejemplo. No se publica.');
      assert.match(await page.locator('#announcement-preview-body').innerText(),/Imagen local/);
      await screenshot(page,'18-anuncio-imagen-mobile.png');await screenshot(page,'18b-anuncio-imagen-mobile-full.png',true);
      await page.getByRole('button',{name:'Revisar anuncio',exact:true}).click();
      const modal=page.getByRole('dialog',{name:'Revisar anuncio'});await modal.waitFor();
      assert.equal(await modal.locator('#announcement-dialog-image').isVisible(),true);
      await screenshot(page,'19-anuncio-confirmacion-mobile.png');
      await modal.getByRole('button',{name:'Confirmar simulación'}).click();
      assert.match(await page.locator('#announcement-result').innerText(),/No publicado/);
      await page.getByRole('button',{name:'Quitar imagen'}).click();
      assert.equal(await page.locator('#announcement-preview-image').isVisible(),false);
      assert.equal(await page.locator('#announcement-preview-image').getAttribute('src'),null);
      await wideEnough();
      await page.getByRole('button',{name:'Restablecer'}).click();
      assert.equal(await page.locator('[name=announcementMode][value=text]').isChecked(),true);
    });
    await check('state/monitoring and commands accessible from Más',async()=>{
      await more('Estado y monitoreo');
      await page.getByRole('heading',{name:'Estado y monitoreo'}).waitFor();
      assert.match(await page.locator('#screen').innerText(),/métricas son inventadas/);
      await screenshot(page,'03-monitoreo-mobile.png');await screenshot(page,'03b-monitoreo-mobile-full.png',true);await wideEnough();
      await more('Comandos');
      await page.getByRole('heading',{name:'Comandos'}).waitFor();
      assert.match(await page.locator('#screen').innerText(),/Ningún comando se envía/);
      assert.match(await page.locator('#screen').innerText(),/\/rules/);
      for(const command of ['/setrules','/bienvenida','/despedida','/paneladmin','/revisar_ingreso','/logo','/anuncio','/anc'])assert.ok((await page.locator('#screen').innerText()).includes(command));
      await screenshot(page,'04-comandos-mobile.png');await screenshot(page,'04b-comandos-mobile-full.png',true);await wideEnough();
    });
    await check('audit filters only synthetic aggregate events',async()=>{
      await more('Auditoría');await page.locator('#screen').getByRole('button',{name:'Protección',exact:true}).click();
      assert.equal(await page.locator('#audit-list .audit-row').count(),1);
      assert.match(await page.locator('#audit-list').innerText(),/Métrica agregada/);
      await wideEnough();
    });
    await check('private synthetic report cases can only be filtered/read',async()=>{
      await more('Reportes privados');
      await page.getByRole('heading',{name:'Reportes',exact:true}).waitFor();
      assert.equal(await page.locator('#report-list .report-row').count(),4);
      await page.locator('#screen').getByRole('button',{name:'En revisión',exact:true}).click();
      assert.equal(await page.locator('#report-list .report-row').count(),2);
      assert.match(await page.locator('#report-list').innerText(),/En revisión/);
      assert.equal(await page.locator('#report-list button,#report-list a,#report-list input').count(),0);
      await page.locator('#screen').getByRole('button',{name:'Resueltos',exact:true}).click();
      assert.equal(await page.locator('#report-list .report-row').count(),1);
      assert.match(await page.locator('#screen').innerText(),/No se envían reportes ni se aplican sanciones/);
      await page.locator('#screen').getByRole('button',{name:'Todos',exact:true}).click();
      await screenshot(page,'08-reportes-mobile.png');await screenshot(page,'08b-reportes-mobile-full.png',true);await wideEnough();
    });
    await check('mediation is aggregate/read-only with no operational fields',async()=>{
      await more('Mediaciones');
      await page.getByRole('heading',{name:'Mediaciones',exact:true}).waitFor();
      assert.match(await page.locator('#screen').innerText(),/Sin personas, importes, monedas, cuentas, transacciones ni manejo de fondos/);
      assert.equal(await page.locator('#screen button,#screen input,#screen textarea,#screen a').count(),0);
      assert.deepEqual(await page.locator('#screen .metrics .metric strong').allTextContents(),['3','2','7']);
      await screenshot(page,'09-mediaciones-mobile.png');await screenshot(page,'09b-mediaciones-mobile-full.png',true);await wideEnough();
    });
    async function role(id){
      await page.locator('#role-button').click();
      await page.locator('input[name=role][value='+id+']').check();
      await page.getByRole('button',{name:'Aplicar vista'}).click();
    }
    await check('visual role isolation, disabled edits and private data absence',async()=>{
      await more('Auditoría');await role('moderator');
      assert.match(await page.locator('#screen').innerText(),/Vista restringida/);
      await go('Protección');assert.equal(await page.getByRole('switch',{name:'Antispam'}).isDisabled(),true);
      assert.equal(await page.getByRole('button',{name:'Guardar en demo'}).isDisabled(),true);
      await more('Moderación');assert.equal(await page.getByRole('button',{name:'Previsualizar simulación'}).isDisabled(),true);
      await more('Asistente IA');assert.equal(await page.getByRole('switch',{name:'Asistente habilitado'}).isDisabled(),true);
      await more('Anuncios');assert.equal(await page.locator('#announcement-title').isDisabled(),true);assert.equal(await page.locator('#announcement-file').isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Revisar anuncio',exact:true}).isDisabled(),true);
      await more('Reportes privados');assert.equal(await page.locator('#report-list').count(),1);
      await role('viewer');assert.match(await page.locator('#screen').innerText(),/Vista restringida/);
      assert.equal(await page.locator('#report-list').count(),0);
      await more('Mediaciones');assert.match(await page.locator('#screen').innerText(),/Vista restringida/);
      await more('Moderación');assert.match(await page.locator('#screen').innerText(),/Vista restringida/);
      await more('Asistente IA');assert.match(await page.locator('#screen').innerText(),/Vista restringida/);
      await more('Anuncios');assert.match(await page.locator('#screen').innerText(),/Vista restringida/);
      await go('Comunidad');assert.match(await page.locator('#screen').innerText(),/Vista restringida/);
      await go('Inicio');await role('admin');
      assert.match(await page.locator('#role-label').innerText(),/Admin demo/);
    });
    await check('320px smallest mobile: every page without horizontal overflow',async()=>{
      await page.setViewportSize({width:320,height:720});for(const name of ['Inicio','Comunidad','Protección','Ajustes','Más']){await go(name);await wideEnough()}
      for(const name of ['Estado y monitoreo','Reportes privados','Mediaciones','Moderación','Anuncios','Asistente IA','Auditoría','Comandos']){await more(name);await wideEnough()}
    });
    await check('keyboard focus, reduced motion and dialog semantics',async()=>{
      await page.setViewportSize({width:390,height:844});
      await go('Inicio');assert.equal(await page.evaluate(()=>document.activeElement.id),'screen-title');
      assert.equal(await page.locator('#screen').evaluate(el=>getComputedStyle(el).animationName),'none');
      await page.locator('#role-button').focus();await page.keyboard.press('Enter');
      assert.equal(await page.locator('#role-dialog').evaluate(el=>el.open),true);
      assert.equal(await page.getByRole('dialog',{name:'Vista por rol'}).count(),1);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#role-dialog').evaluate(el=>el.open),false);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'role-button');
    });
    await check('desktop 1440px: full sidebar, content and keyboard navigation',async()=>{
      const desktop=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
      desktop.on('request',r=>requests.push(r.url()));desktop.on('pageerror',e=>errors.push(e.message));
      await desktop.route('**/*',route=>{if(!route.request().url().startsWith(base+'/')){external.push(route.request().url());return route.abort()}return route.continue()});
      await desktop.goto(base+'/');
      assert.equal(await desktop.locator('#desktop-nav .nav-item').count(),12);
      assert.equal(await desktop.locator('#mobile-nav').isVisible(),false);
      await wideEnough(desktop);await screenshot(desktop,'05-inicio-desktop.png',true);
      await desktop.locator('#desktop-nav').getByRole('button',{name:'Estado',exact:true}).focus();
      await desktop.keyboard.press('Enter');await desktop.getByRole('heading',{name:'Estado y monitoreo'}).waitFor();await wideEnough(desktop);
      await screenshot(desktop,'06-monitoreo-desktop.png',true);
      await desktop.locator('#desktop-nav').getByRole('button',{name:'Reportes',exact:true}).click();await wideEnough(desktop);await screenshot(desktop,'10-reportes-desktop.png',true);
      await desktop.locator('#desktop-nav').getByRole('button',{name:'Mediaciones',exact:true}).click();await wideEnough(desktop);await screenshot(desktop,'11-mediaciones-desktop.png',true);
      await desktop.locator('#desktop-nav').getByRole('button',{name:'Moderación',exact:true}).click();await wideEnough(desktop);await screenshot(desktop,'15-moderacion-desktop.png',true);
      await desktop.locator('#desktop-nav').getByRole('button',{name:'Asistente IA',exact:true}).click();await wideEnough(desktop);await screenshot(desktop,'16-ia-desktop.png',true);
      await desktop.locator('#desktop-nav').getByRole('button',{name:'Anuncios',exact:true}).click();await wideEnough(desktop);await screenshot(desktop,'20-anuncios-desktop.png',true);
      await desktop.close();
    });
    await check('core palette foreground/background contrast at least 4.5:1',async()=>{
      const ratio=(a,b)=>{
        const luminance=hex=>{
          const channels=hex.match(/[0-9a-f]{2}/gi).map(n=>parseInt(n,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
          return .2126*channels[0]+.7152*channels[1]+.0722*channels[2];
        };
        const l=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (l[0]+.05)/(l[1]+.05);
      };
      for(const pair of [['#f6f4f1','#1b1d1f'],['#aeb1b3','#1b1d1f'],['#ffb977','#382619'],['#20160f','#fa9147'],['#a2e1c6','#253a30']])assert.ok(ratio(...pair)>=4.5,pair.join(' / '));
    });
    await check('reload discards demo data; no requests to external sites or errors',async()=>{
      await page.reload();await go('Protección');
      assert.equal(await page.getByRole('switch',{name:'Antispam'}).isChecked(),true);
      assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert.deepEqual(violations,[]);
      assert.ok(requests.every(url=>url.startsWith(base+'/')));
    });
    await check('self-contained HTML directly opens offline and keeps interactions',async()=>{
      const offline=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
      const offlineErrors=[];
      offline.on('pageerror',e=>offlineErrors.push(e.message));
      offline.on('console',m=>{if(m.type()==='error')offlineErrors.push(m.text())});
      const fileUrl=pathToFileURL(path.join(dist,'VLP-Staff-Demo.html')).href;
      await offline.route('**/*',route=>{if(route.request().url()===fileUrl)return route.continue();external.push(route.request().url());return route.abort()});
      await offline.goto(fileUrl);
      await offline.getByRole('heading',{name:'Hola, equipo de staff'}).waitFor();
      await offline.locator('#mobile-nav').getByRole('button',{name:'Ajustes',exact:true}).click();
      await offline.getByRole('heading',{name:'Ajustes',exact:true}).waitFor();
      assert.equal(await offline.locator('[data-setting=welcome]').isVisible(),true);
      await offline.locator('#mobile-nav').getByRole('button',{name:'Más',exact:true}).click();
      await offline.locator('#screen').getByRole('button',{name:/Anuncios/}).click();
      await offline.locator('[name=announcementMode][value=image]').check();
      await offline.locator('#announcement-file').setInputFiles(syntheticImage);
      await offline.waitForFunction(()=>{const img=document.querySelector('#announcement-preview-image');return img&&!img.hidden&&img.complete&&img.naturalWidth===640});
      await offline.getByRole('button',{name:'Revisar anuncio',exact:true}).click();
      await offline.getByRole('dialog',{name:'Revisar anuncio'}).getByRole('button',{name:'Confirmar simulación'}).click();
      assert.match(await offline.locator('#announcement-result').innerText(),/No publicado/);
      assert.deepEqual(offlineErrors,[]);assert.deepEqual(external,[]);
      await wideEnough(offline);await offline.close();
    });
    console.log(`Passed ${count} browser checks. Screenshots: ${screenshots}`);
  }finally{
    await browser.close();await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
