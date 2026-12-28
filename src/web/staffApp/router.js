'use strict';
const express=require('express');
const {randomBytes,createHash}=require('node:crypto');
const {verifyInitData,mainBotId,hasStaffAuthority,eligibleGroup,canManageRegisteredGroup}=require('../../modules/staffApp/security');
const {createWebAnnouncements}=require('./announcements');
const {createPublicationGate}=require('../../modules/announcements/publicationGate');
const {resolvePrimaryGroup}=require('../../modules/staffApp/primaryGroup');
function plainObject(value){return value&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;}
function allowedKeys(obj,keys){return plainObject(obj)&&Object.keys(obj).every(k=>keys.includes(k));}
const SETTINGS_KEYS=['welcomeMode','farewell','welcomeText','farewellText','rulesText'];
function validSettings(value){
  if(!allowedKeys(value,SETTINGS_KEYS)||!Object.keys(value).length)return false;
  for(const [key,val] of Object.entries(value)){
    if(key==='welcomeMode'){if(!['verified','all','off'].includes(val))return false;}
    else if(key==='farewell'){if(typeof val!=='boolean')return false;}
    else if(key==='rulesText'&&val===null){continue;}
    else if(typeof val!=='string'||val.length>(key==='rulesText'?2600:1200)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(val))return false;
  }
  return true;
}
function validGroupId(v){return typeof v==='string'&&/^-[1-9]\d{0,15}$/.test(v)&&Number.isSafeInteger(Number(v));}
function safeTitle(value){return String(value||'Comunidad').replace(/[\u0000-\u001f\u007f-\u009f]/g,' ').slice(0,100);}
function pickSettings(s){
  return {welcomeMode:['verified','all','off'].includes(s.welcomeMode)?s.welcomeMode:'verified',farewell:s.farewell===true,welcomeText:String(s.welcomeText||'').slice(0,1200),farewellText:String(s.farewellText||'').slice(0,1200),rulesText:typeof s.rulesText==='string'?s.rulesText.slice(0,2600):null,challenge:s.challenge===true,autoDelete:[0,30,60,300].includes(s.autoDelete)?s.autoDelete:0};
}
function snapshot(settings){return createHash('sha256').update(JSON.stringify(settings)).digest('hex');}
function error(res,status,code,message){return res.status(status).json({ok:false,code,error:message});}
function boundedSet(map,k,v,limit=2000){map.delete(k);map.set(k,v);while(map.size>limit)map.delete(map.keys().next().value);}
function limitWindow(map,key,now,count,max=60_000){
  const record=map.get(key);
  if(!record||record.until<=now){boundedSet(map,key,{until:now+max,count:1});return true;}
  if(record.count>=count)return false;
  record.count++;return true;
}
function createStaffAppRouter({db,api,botToken,owners=[],origin,presentation,excludedGroupIds=[],assistantStatus={},clock=Date.now,announcementGate=createPublicationGate(),primaryGroupId=process.env.STAFF_APP_PRIMARY_GROUP_ID}){
  const router=express.Router(),botId=mainBotId(botToken);
  const announcements=createWebAnnouncements({api,clock,gate:announcementGate});
  const nonces=new Map(),requestLimits=new Map(),anonymousLimits=new Map(),locks=new Set();
  const excluded=new Set(excludedGroupIds.map(Number).filter(Number.isSafeInteger));
  const expiresIn=auth=>Math.min(300,Math.max(0,Math.floor((auth.expiresAt-clock())/1000)));
  router.use((req,res,next)=>{
    res.set({'Cache-Control':'no-store, private','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'});
    if(!origin||!botId||!api)return error(res,503,'UNAVAILABLE','Panel no disponible.');
    // Native or web Telegram POST fetch must be same-origin. Do not set CORS or accept query auth.
    if(req.method!=='POST')return error(res,405,'METHOD','Método no permitido.');
    if(req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site'||Object.keys(req.query||{}).length)return error(res,403,'ORIGIN','Abre el panel desde Telegram.');
    if(!req.is('application/json'))return error(res,415,'CONTENT_TYPE','Formato no admitido.');
    const ip=req.socket?.remoteAddress||'unknown';
    if(!limitWindow(anonymousLimits,ip,clock(),150))return error(res,429,'RATE','Demasiadas solicitudes; espera un minuto.');
    const raw=req.headers.authorization;
    if(typeof raw!=='string'||!raw.startsWith('tma '))return error(res,401,'AUTH','Abre nuevamente la Mini App desde Telegram.');
    const auth=verifyInitData(raw.slice(4),botToken,clock());
    if(!auth)return error(res,401,'AUTH','Sesión inválida o vencida. Abre nuevamente la Mini App desde Telegram.');
    if(!limitWindow(requestLimits,auth.userId+':all',clock(),30))return error(res,429,'RATE','Demasiadas solicitudes; espera un minuto.');
    req.staffAppAuth=auth;next();
  });
  router.use(express.json({limit:'16kb',strict:true}));
  router.use(async(req,res,next)=>{
    if(!await hasStaffAuthority(db,owners,req.staffAppAuth.userId))return error(res,403,'FORBIDDEN','No tienes permiso de administración para este panel.');
    next();
  });
  async function allGroups(chatId){
    if(!Number.isSafeInteger(chatId)||chatId>=0||!db.getStaffAppGroups)return [];
    const groups=await db.getStaffAppGroups(chatId);
    return Array.isArray(groups)?groups.filter(g=>Number(g.chat_id)===chatId&&eligibleGroup(g,excluded)):[];
  }
  const groupView=g=>({id:String(g.chat_id),title:safeTitle(g.title||g.chat_title)});
  async function authorizedGroup(auth,groupId){
    const primary=await resolvePrimaryGroup(db,primaryGroupId);
    if(primary.status!=='set'||String(primary.id)!==groupId)return null;
    const group=(await allGroups(primary.id)).find(g=>String(g.chat_id)===groupId);
    if(!group||!await canManageRegisteredGroup(api,group,auth.userId,botId,excluded))return null;
    return group;
  }
  async function getSettings(id){
    const result=pickSettings(await presentation.get(Number(id),null));
    // Legacy group-specific rules, if present, remain visible only for an authorized group.
    if(result.rulesText===null){
      const legacy=await db.getSetting('rules_'+id,null);
      if(typeof legacy==='string'&&legacy.trim())result.rulesText=legacy.slice(0,2600);
    }
    return result;
  }
  function issueNonce(auth,id,settings){
    const key=randomBytes(24).toString('base64url');
    boundedSet(nonces,key,{userId:auth.userId,proof:auth.proof,id,revision:snapshot(settings),expiresAt:Math.min(auth.expiresAt,clock()+120_000)},1500);
    return key;
  }
  function takeNonce(auth,id,nonce){
    if(typeof nonce!=='string'||!/^[\w-]{32}$/.test(nonce))return null;
    const record=nonces.get(nonce);
    if(!record||record.expiresAt<=clock()||record.userId!==auth.userId||record.proof!==auth.proof||record.id!==id)return null;
    nonces.delete(nonce);
    return record;
  }
  router.post('/groups',async(req,res)=>{
    const auth=req.staffAppAuth;
    if(!allowedKeys(req.body,[]))return error(res,400,'INPUT','Solicitud inválida.');
    if(!limitWindow(requestLimits,auth.userId+':list',clock(),3))return error(res,429,'RATE','Actualiza la lista dentro de un minuto.');
    try{
      const primary=await resolvePrimaryGroup(db,primaryGroupId);
      if(primary.status==='unset')return res.json({ok:true,groups:[],displayName:auth.displayName,expiresIn:expiresIn(auth),reason:'PRIMARY_UNCONFIGURED',guidance:'Pide al propietario del bot ejecutar /registrargrupo dentro de la comunidad principal de Ventas Libres y confirmar el alta.'});
      if(primary.status!=='set')return res.json({ok:true,groups:[],displayName:auth.displayName,expiresIn:expiresIn(auth),reason:'PRIMARY_UNAVAILABLE',guidance:'La configuración de la comunidad principal no está disponible o contiene un conflicto. Solicita revisión al propietario del bot.'});
      const group=(await allGroups(primary.id)).find(g=>Number(g.chat_id)===primary.id);
      if(!group)return res.json({ok:true,groups:[],displayName:auth.displayName,expiresIn:expiresIn(auth),reason:'PRIMARY_UNAVAILABLE',guidance:'La comunidad principal todavía no tiene registro autorizado. El propietario debe ejecutar /registrargrupo dentro de ese grupo.'});
      if(!await canManageRegisteredGroup(api,group,auth.userId,botId,excluded))return res.json({ok:true,groups:[],displayName:auth.displayName,expiresIn:expiresIn(auth),reason:'PRIMARY_FORBIDDEN',guidance:'Telegram no confirma tus permisos administrativos o los del bot en la comunidad principal. Pide al creador revisar los permisos.'});
      return res.json({ok:true,groups:[groupView(group)],displayName:auth.displayName,expiresIn:expiresIn(auth),truncated:false});
    }catch{return error(res,503,'UNAVAILABLE','No se pudo consultar el panel. Reintenta más tarde.');}
  });
  router.post('/group',async(req,res)=>{
    const auth=req.staffAppAuth,id=req.body?.groupId;
    if(!allowedKeys(req.body,['groupId'])||!validGroupId(id))return error(res,400,'INPUT','Grupo inválido.');
    try{
      const group=await authorizedGroup(auth,id);
      if(!group)return error(res,403,'FORBIDDEN','No tienes permisos en esta comunidad.');
      const settings=await getSettings(id);
      if(expiresIn(auth)<=0)return error(res,401,'AUTH','La sesión expiró. Abre nuevamente la Mini App.');
      return res.json({ok:true,group:groupView(group),settings,writeNonce:issueNonce(auth,id,settings),expiresIn:expiresIn(auth),assistant:{geminiConfigured:assistantStatus.geminiConfigured===true,groqConfigured:assistantStatus.groqConfigured===true,available:false}});
    }catch{return error(res,503,'UNAVAILABLE','No se pudo consultar el panel. Reintenta más tarde.');}
  });
  router.post('/settings',async(req,res)=>{
    const auth=req.staffAppAuth,id=req.body?.groupId,patch=req.body?.settings;
    if(!allowedKeys(req.body,['groupId','writeNonce','settings'])||!validGroupId(id)||!validSettings(patch))return error(res,400,'INPUT','Ajustes inválidos.');
    if(!limitWindow(requestLimits,auth.userId+':write',clock(),6))return error(res,429,'RATE','Demasiados cambios; espera un minuto.');
    try{
      const group=await authorizedGroup(auth,id);
      if(!group)return error(res,403,'FORBIDDEN','No tienes permisos en esta comunidad.');
      const nonce=takeNonce(auth,id,req.body.writeNonce);
      if(!nonce||locks.has(id))return error(res,409,'STALE','Vuelve a abrir los ajustes antes de guardar.');
      locks.add(id);
      try{
        const current=await getSettings(id);
        if(snapshot(current)!==nonce.revision)return error(res,409,'STALE','Los ajustes cambiaron; actualízalos antes de guardar.');
        if(expiresIn(auth)<=0)return error(res,401,'AUTH','La sesión expiró. Abre nuevamente la Mini App.');
        // Existing scoped presentation module performs a second registered-group/admin check.
        await presentation.update({api,chat:{type:'private',id:auth.userId},me:{id:botId},from:{id:auth.userId}},Number(id),patch);
        const settings=await getSettings(id);
        return res.json({ok:true,settings,writeNonce:issueNonce(auth,id,settings),expiresIn:expiresIn(auth)});
      }finally{locks.delete(id);}
    }catch{return error(res,503,'UNAVAILABLE','No se pudieron guardar los ajustes. Revisa antes de reintentar.');}
  });
  // Real single-group text announcement. Existing signed auth, origin, role and rate
  // middleware applies to every endpoint; no media upload or broadcast routes.
  router.post('/announcement/preview',async(req,res)=>{
    const auth=req.staffAppAuth,id=req.body?.groupId;
    if(!allowedKeys(req.body,['groupId','title','body'])||!validGroupId(id)||typeof req.body.title!=='string'||typeof req.body.body!=='string')return error(res,400,'INPUT','Completa el título y el texto del comunicado.');
    if(!limitWindow(requestLimits,auth.userId+':announcement-preview',clock(),5))return error(res,429,'RATE','Demasiados borradores; espera un minuto.');
    try{
      const group=await authorizedGroup(auth,id);
      if(!group)return error(res,403,'FORBIDDEN','No tienes permisos en esta comunidad.');
      if(expiresIn(auth)<=0)return error(res,401,'AUTH','La sesión expiró. Abre nuevamente la Mini App.');
      let result;
      try{result=announcements.issue(auth,id,req.body.title,req.body.body);}
      catch{return error(res,400,'INPUT','Usa título de hasta 70 caracteres y texto de hasta 1800, sin enlaces, menciones, etiquetas ni datos sensibles.');}
      if(result.state==='expired')return error(res,401,'AUTH','La sesión expiró. Abre nuevamente la Mini App.');
      if(result.state==='rate')return error(res,429,'RATE','Espera unos segundos antes de crear otro borrador.');
      return res.json({ok:true,group:groupView(group),preview:result.preview,confirmNonce:result.confirmNonce,expiresIn:result.expiresIn});
    }catch{return error(res,503,'UNAVAILABLE','No se pudo preparar el comunicado. No se publicó ningún mensaje.');}
  });
  async function announcementAction(req,res,action){
    const auth=req.staffAppAuth,id=req.body?.groupId,nonce=req.body?.confirmNonce;
    if(!allowedKeys(req.body,['groupId','confirmNonce'])||!validGroupId(id)||typeof nonce!=='string'||!/^[\w-]{32}$/.test(nonce))return error(res,400,'INPUT','Solicitud inválida.');
    if(!limitWindow(requestLimits,auth.userId+':announcement-action',clock(),8))return error(res,429,'RATE','Demasiadas solicitudes; espera un minuto.');
    try{
      const group=await authorizedGroup(auth,id);
      if(!group)return error(res,403,'FORBIDDEN','No tienes permisos en esta comunidad.');
      if(expiresIn(auth)<=0)return error(res,401,'AUTH','La sesión expiró. Abre nuevamente la Mini App.');
      const result=action==='cancel'?announcements.cancel(auth,id,nonce):await announcements.confirm(auth,id,nonce);
      if(result.state==='stale')return error(res,409,'STALE','Borrador vencido, sustituido o ya utilizado. Prepara una nueva vista previa.');
      if(result.state==='rate')return error(res,429,'RATE','Espera un minuto antes de publicar otro comunicado.');
      if(result.state==='uncertain')return error(res,503,'UNCERTAIN','No se pudo confirmar el envío. Revisa el grupo antes de crear otro borrador; no se reintentará automáticamente.');
      if(result.state==='published'||result.state==='cancelled')return res.json({ok:true,state:result.state});
      return error(res,503,'UNAVAILABLE','Operación no disponible.');
    }catch{return error(res,503,'UNAVAILABLE','No se pudo comprobar la operación. Revisa antes de continuar.');}
  }
  router.post('/announcement/confirm',(req,res)=>announcementAction(req,res,'confirm'));
  router.post('/announcement/cancel',(req,res)=>announcementAction(req,res,'cancel'));
  router.use((_req,res)=>error(res,404,'NOT_FOUND','Operación no disponible.'));
  router.use((err,_req,res,_next)=>{
    if(err?.type==='entity.too.large')return error(res,413,'INPUT','Solicitud demasiado larga.');
    return error(res,400,'INPUT','Solicitud inválida.');
  });
  return router;
}
module.exports={createStaffAppRouter,validSettings,validGroupId};
