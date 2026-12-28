'use strict';
const {randomBytes}=require('node:crypto');
const {parseAnnouncementFields,render}=require('../../modules/announcements/singleGroup');
const {createPublicationGate}=require('../../modules/announcements/publicationGate');
function createWebAnnouncements({api,clock=Date.now,gate=createPublicationGate()}){
  const records=new Map(),activeByUser=new Map();
  function remove(record){
    if(records.get(record.nonce)===record)records.delete(record.nonce);
    if(activeByUser.get(record.userId)===record.nonce)activeByUser.delete(record.userId);
    if(record.timer)clearTimeout(record.timer);
  }
  function lookup(auth,groupId,nonce){
    if(typeof nonce!=='string'||!/^[\w-]{32}$/.test(nonce))return null;
    const record=records.get(nonce);
    if(record?.expiresAt<=clock()){remove(record);return null;}
    if(!record||record.userId!==auth.userId||record.proof!==auth.proof||record.groupId!==groupId)return null;
    return record;
  }
  function issue(auth,groupId,title,body){
    const draft=parseAnnouncementFields(title,body,{web:true});
    const expiresAt=Math.min(auth.expiresAt,clock()+120_000);
    if(expiresAt-clock()<1000)return {state:'expired'};
    // A replacement server preview invalidates the same admin's previous draft.
    const previous=records.get(activeByUser.get(auth.userId));
    if(previous)remove(previous);
    // Do not evict another user's live preview to make room.
    if(records.size>=300)return {state:'rate'};
    const nonce=randomBytes(24).toString('base64url');
    if(records.has(nonce))return {state:'rate'};
    const record={nonce,userId:auth.userId,proof:auth.proof,groupId,draft,expiresAt};
    records.set(nonce,record);activeByUser.set(auth.userId,nonce);
    record.timer=setTimeout(()=>remove(record),expiresAt-clock());record.timer.unref?.();
    return {state:'preview',preview:{title:draft.title,body:draft.body},confirmNonce:nonce,expiresIn:Math.floor((expiresAt-clock())/1000)};
  }
  function cancel(auth,groupId,nonce){
    const record=lookup(auth,groupId,nonce);
    if(!record)return {state:'stale'};
    remove(record);
    return {state:'cancelled'};
  }
  async function confirm(auth,groupId,nonce){
    const record=lookup(auth,groupId,nonce);
    if(!record)return {state:'stale'};
    // Authorization is checked by the router immediately before entering this method.
    // Consume the nonce before the only send attempt. No automatic retry on uncertain response.
    if(!gate.reserve({chatId:Number(groupId),userId:auth.userId,tenantId:null,now:clock()}))return {state:'rate'};
    remove(record);
    try{
      const result=await api.sendMessage(Number(record.groupId),render(record.draft,false),{parse_mode:'HTML',link_preview_options:{is_disabled:true}});
      if(!Number.isSafeInteger(result?.message_id)||result.message_id<=0)return {state:'uncertain'};
      return {state:'published'};
    }catch{return {state:'uncertain'};}
  }
  return {issue,cancel,confirm};
}
module.exports={createWebAnnouncements};
