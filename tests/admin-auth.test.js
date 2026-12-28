const {test} = require('node:test'); const assert=require('node:assert/strict');
const Module=require('node:module'); const load=Module._load;
const config={ADMIN_KEY:''}; let auth;
try {Module._load=function(r,p,m){if(r==='../../config/env')return config;if(r==='../../modules/security/panelHandler')return {validatePanelSession:async t=>t==='fixture-token'?{userId:123}:null};return load.call(this,r,p,m)};auth=require('../src/web/middlewares/auth').requireAdminAuth;}finally{Module._load=load;}
async function request(headers) {let status, authorized=false;const req={headers,query:{},body:{}},res={status:s=>{status=s;return res;},json:()=>{}};await auth(req,res,()=>{authorized=true});return {status,authorized,req};}
test('Unset admin key has no default fallback',async()=>{config.ADMIN_KEY='';assert.equal((await request({'x-admin-key':'fixture-invalid'})).status,401);assert.equal((await request({})).status,401);});
test('Explicitly configured key works and wrong key denied',async()=>{config.ADMIN_KEY='synthetic-test-key';assert.equal((await request({'x-admin-key':'synthetic-test-key'})).authorized,true);assert.equal((await request({'x-admin-key':'wrong'})).status,401);});
test('Valid existing Telegram session still works without master key',async()=>{config.ADMIN_KEY='';assert.equal((await request({'x-auth-token':'fixture-token'})).authorized,true);});
