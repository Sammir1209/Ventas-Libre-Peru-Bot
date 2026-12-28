const {test}=require('node:test');const assert=require('node:assert/strict');const Module=require('node:module');
const originalLoad=Module._load;let moduleUnderTest;
let permitted=true;let configured=null;const updates=[];
const presentation={registered:async()=>true,canAdminister:async()=>permitted,get:async()=>({rulesText:configured}),update:async(ctx,id,patch)=>{if(!permitted)throw Error('denied');configured=patch.rulesText;updates.push({id,tenant:ctx.tenant.id,patch});}};
try{Module._load=function(request,parent,isMain){if(request==='../../database/postgres')return {getSetting:async()=>null};if(request==='../community/runtime')return presentation;return originalLoad.call(this,request,parent,isMain);};moduleUnderTest=require('../src/modules/moderation/rules');}finally{Module._load=originalLoad;}
function fixture(){const commands=new Map(),effects=[];moduleUnderTest.register({command:(names,fn)=>[].concat(names).forEach(n=>commands.set(n,fn))});const ctx={chat:{type:'supergroup',id:-15,title:'Prueba <x>'},tenant:{id:'tenant'},from:{id:2},match:'Normas <img>',message:{},reply:async(text)=>effects.push(text)};return {commands,effects,ctx};}
test('Set rules requires actual group authority; read renders escaped text',async()=>{
 configured=null;permitted=false;updates.length=0;
 const f=fixture();await f.commands.get('setrules')(f.ctx);assert.equal(updates.length,0);
 permitted=true;await f.commands.get('setrules')(f.ctx);assert.deepEqual(updates,[{id:-15,tenant:'tenant',patch:{rulesText:'Normas <img>'}}]);
 await f.commands.get('rules')(f.ctx);assert.match(f.effects.at(-1),/Normas &lt;img&gt;/);assert.match(f.effects.at(-1),/Prueba &lt;x&gt;/);
 await f.commands.get('clearreglas')(f.ctx);assert.equal(configured,'');await f.commands.get('rules')(f.ctx);assert.match(f.effects.at(-1),/respeto/);
});
