const {test}=require('node:test');const assert=require('node:assert/strict');
const {createHmac}=require('node:crypto');
const {verifyInitData,appLocation,hasStaffAuthority,canManageRegisteredGroup}=require('../src/modules/staffApp/security');
const {validSettings}=require('../src/web/staffApp/router');
const token='123456789:synthetic-test-only';const now=1_700_000_000_000;
function signed({id=7,authDate=Math.floor(now/1000),extra={},key=token}={}){
 const fields={auth_date:String(authDate),user:JSON.stringify({id,first_name:'Prueba'}),...extra};
 const check=Object.keys(fields).sort().map(k=>k+'='+fields[k]).join('\n');
 const secret=createHmac('sha256','WebAppData').update(key).digest();
 const hash=createHmac('sha256',secret).update(check).digest('hex');
 return new URLSearchParams({...fields,hash}).toString();
}
test('Valid Telegram proof, including signed optional signature field, returns only minimal identity',()=>{
 const auth=verifyInitData(signed({extra:{signature:'fixture-signature'}}),token,now);
 assert.equal(auth.userId,7);assert.equal(auth.expiresAt,now+300000);assert.equal(typeof auth.proof,'string');
 assert.deepEqual(Object.keys(auth).sort(),['displayName','expiresAt','proof','userId']);
});
test('Invalid hash, tampering, duplicate fields, malformed URI, absent token fail closed',()=>{
 const raw=signed();for(const incorrect of [raw.replace(/hash=[^&]+/,'hash='+'0'.repeat(64)),raw.replace('Prueba','Otro'),raw+'&auth_date=1700000000',raw+'&unexpected=%ZZ',signed({key:'999:other-test'})])assert.equal(verifyInitData(incorrect,token,now),null);
 assert.equal(verifyInitData(raw,'',now),null);
});
test('Expired, future-dated and unsafe signed user values fail closed',()=>{
 assert.equal(verifyInitData(signed({authDate:Math.floor(now/1000)-300}),token,now),null);
 assert.equal(verifyInitData(signed({authDate:Math.floor(now/1000)+31}),token,now),null);
 assert.equal(verifyInitData(signed({id:0}),token,now),null);
});
test('Authorization rejects tenant fallbacks, trade-only roles and stale ambiguous staff',async()=>{
 for(const record of [{role:'ADMIN',tenant_id:'other',user_id:7},{role:'TRATO ADMIN',tenant_id:null,user_id:7},{role:'ADMIN',user_id:7}])assert.equal(await hasStaffAuthority({getStaffMember:async()=>record},[],7),false);
 assert.equal(await hasStaffAuthority({getStaffMember:async()=>({role:'ADMIN, TRATO ADMIN',tenant_id:null,user_id:7})},[],7),true);
 assert.equal(await hasStaffAuthority({},[7],7),true);
});
test('Explicit group and bot rights must both be current',async()=>{
 const g={chat_id:-77,type:'supergroup',tenant_id:null};
 assert.equal(await canManageRegisteredGroup({getChatMember:async()=>({status:'administrator'})},g,7,99),false);
 assert.equal(await canManageRegisteredGroup({getChatMember:async(_c,id)=>id===7?{status:'administrator',can_change_info:true}:{status:'member'}},g,7,99),false);
});
test('Configured origin only accepts an explicit HTTPS app location and mutation whitelist is strict',()=>{
 assert.deepEqual(appLocation({STAFF_APP_URL:'https://fixture.example/staff-app/'}),{origin:'https://fixture.example',url:'https://fixture.example/staff-app/'});
 for(const address of ['http://fixture.example','https://user@fixture.example','https://fixture.example/?x=y','https://fixture.example/other'])assert.equal(appLocation({STAFF_APP_URL:address}),null);
 for(const patch of [{challenge:true},{autoDelete:30},{groupId:'-1'},{rulesText:42},{welcomeText:'a'.repeat(1201)},{farewellText:'a'.repeat(1201)},{rulesText:'a'.repeat(2601)},{welcomeMode:'bad'},{}])assert.equal(validSettings(patch),false);
 assert.equal(validSettings({welcomeMode:'all',farewell:true,rulesText:null,welcomeText:'Prueba'}),true);
});
module.exports={signed,token,now};
