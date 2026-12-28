'use strict';
function groupId(value){
  const text=String(value??'').trim();
  if(!/^-[1-9]\d{0,15}$/.test(text))return null;
  const number=Number(text);return Number.isSafeInteger(number)?number:null;
}
async function resolvePrimaryGroup(db,configured=process.env.STAFF_APP_PRIMARY_GROUP_ID){
  const hasEnv=configured!=null&&String(configured).trim()!=='';
  const envId=hasEnv?groupId(configured):null;
  if(hasEnv&&!envId)return {status:'invalid'};
  let stored={status:'unset'};
  try{if(db.getStaffAppPrimaryGroupId)stored=await db.getStaffAppPrimaryGroupId();}catch{stored={status:'unavailable'};}
  if(!stored||!['unset','set','unavailable','invalid'].includes(stored.status))return {status:'invalid'};
  if(stored.status==='invalid')return {status:'invalid'};
  if(stored.status==='set'){
    const id=groupId(stored.id);
    if(!id)return {status:'invalid'};
    if(envId&&envId!==id)return {status:'conflict'};
    return {status:'set',id,source:'registry'};
  }
  // Explicit operator configuration can be used if this optional settings table
  // is unavailable. The independent registered-group and Telegram checks remain.
  if(envId)return {status:'set',id:envId,source:'env'};
  return {status:stored.status};
}
module.exports={groupId,resolvePrimaryGroup};
