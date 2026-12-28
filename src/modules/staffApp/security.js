'use strict';
const {createHmac,createHash,timingSafeEqual}=require('node:crypto');
const MAX_AUTH_AGE_SECONDS=300;
const MAX_FUTURE_SKEW_SECONDS=15;
const PUBLIC_RENDER_ORIGIN='https://ventas-libre-peru-bot-2y5n.onrender.com';

// Official protocol: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
// Raw initData is never logged or retained. Do not trust initDataUnsafe or user IDs from request body.
function verifyInitData(raw,botToken,now=Date.now()){
  if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>8192||!raw||typeof botToken!=='string'||!botToken)return null;
  if(/%(?![\da-f]{2})/i.test(raw))return null;
  const params=new URLSearchParams(raw),fields=new Map();
  for(const [key,value] of params){
    if(!/^[A-Za-z0-9_]+$/.test(key)||fields.has(key)||/[\r\n\0]/.test(value))return null;
    fields.set(key,value);
  }
  const hash=fields.get('hash'),time=fields.get('auth_date');
  if(!/^[\da-f]{64}$/i.test(hash||'')||!/^\d{1,12}$/.test(time||''))return null;
  const authDate=Number(time),nowSeconds=Math.floor(now/1000);
  if(!Number.isSafeInteger(authDate)||authDate>nowSeconds+MAX_FUTURE_SKEW_SECONDS||nowSeconds-authDate>=MAX_AUTH_AGE_SECONDS)return null;
  fields.delete('hash');
  const check=[...fields.keys()].sort().map(key=>key+'='+fields.get(key)).join('\n');
  const secret=createHmac('sha256','WebAppData').update(botToken).digest();
  const computed=createHmac('sha256',secret).update(check).digest();
  if(!timingSafeEqual(computed,Buffer.from(hash,'hex')))return null;
  let user;
  try{user=JSON.parse(fields.get('user')||'null');}catch{return null;}
  if(!user||!Number.isSafeInteger(user.id)||user.id<=0||user.id>=2**52||user.is_bot===true)return null;
  // Only an opaque digest of proof binds a short-lived one-use mutation nonce.
  const displayName=Array.from([user.first_name,user.last_name].filter(v=>typeof v==='string').join(' ').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim()).slice(0,100).join('');
  return {userId:user.id,displayName,expiresAt:(authDate+MAX_AUTH_AGE_SECONDS)*1000,proof:createHash('sha256').update(computed).digest('hex')};
}
function appLocation(env=process.env){
  const configured=env.STAFF_APP_URL||env.RENDER_EXTERNAL_URL||PUBLIC_RENDER_ORIGIN;
  try{
    const url=new URL(configured);
    if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search||!['/','/staff-app','/staff-app/'].includes(url.pathname))return null;
    return {origin:url.origin,url:url.origin+'/staff-app/'};
  }catch{return null;}
}
function mainBotId(botToken){
  const match=typeof botToken==='string'&&botToken.match(/^(\d+):[^\s]+$/);
  const id=match?Number(match[1]):0;
  return Number.isSafeInteger(id)&&id>0?id:null;
}
function allowedStaffRole(role){
  if(typeof role!=='string')return false;
  const approved=new Set(['OWNER','OWNER SUPREMO','CO-OWNER','COOWNER','CO OWNER','ADMIN','ADMINISTRADOR']);
  return role.toUpperCase().split(/[|,;&+\/•]/).map(x=>x.trim()).some(x=>approved.has(x));
}
async function hasStaffAuthority(db,owners,userId){
  if(!Number.isSafeInteger(userId)||userId<=0)return false;
  if(Array.isArray(owners)&&owners.some(id=>Number(id)===userId))return true;
  try{
    // Existing helpers may fall back across tenants. Explicitly reject ambiguous/other-tenant records.
    const record=db.getStaffAppAuthority?await db.getStaffAppAuthority(userId):await db.getStaffMember(userId,null);
    return !!record&&record.tenant_id===null&&Number(record.user_id)===userId&&allowedStaffRole(record.role);
  }catch{return false;}
}
function eligibleGroup(group,excluded){
  const id=Number(group?.chat_id);
  return Number.isSafeInteger(id)&&id<0&&group.tenant_id===null&&['group','supergroup'].includes(group.type)&&!excluded.has(id);
}
async function canManageRegisteredGroup(api,group,userId,botId,excluded=new Set()){
  if(!api||!botId||!eligibleGroup(group,excluded))return false;
  try{
    const chatId=Number(group.chat_id);
    const user=await api.getChatMember(chatId,userId);
    if(user?.status!=='creator'&&!(user?.status==='administrator'&&user.can_change_info===true))return false;
    const bot=await api.getChatMember(chatId,botId);
    return bot?.status==='creator'||bot?.status==='administrator';
  }catch{return false;}
}
module.exports={MAX_AUTH_AGE_SECONDS,verifyInitData,appLocation,mainBotId,hasStaffAuthority,eligibleGroup,canManageRegisteredGroup};
