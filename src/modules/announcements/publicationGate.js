'use strict';
// Shared runtime cooldown: a Telegram command and a Mini App confirmation cannot
// publish another notice immediately to the same group or by the same admin.
function createPublicationGate({cooldown=60_000}={}){
  const nextAllowed=new Map();
  function reserve({chatId,tenantId=null,userId,now=Date.now()}){
    if(!Number.isSafeInteger(chatId)||chatId>=0||!Number.isSafeInteger(userId)||userId<=0)return false;
    for(const [key,value] of nextAllowed)if(value<=now)nextAllowed.delete(key);
    const groupKey='g:'+chatId,authorKey='u:'+String(tenantId||'global')+':'+userId;
    if((nextAllowed.get(groupKey)||0)>now||(nextAllowed.get(authorKey)||0)>now)return false;
    if(nextAllowed.size>=1000)return false; // fail closed instead of evicting active cooldowns
    nextAllowed.set(groupKey,now+cooldown);nextAllowed.set(authorKey,now+cooldown);
    return true;
  }
  return {reserve};
}
const livePublicationGate=createPublicationGate();
module.exports={createPublicationGate,livePublicationGate};
