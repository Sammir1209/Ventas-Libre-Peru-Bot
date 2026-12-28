const {test}=require('node:test');
const assert=require('node:assert/strict');
const UI=require('../../src/modules/verification/agents/uiAgent');
const folder='https://t.me/addlist/example_2027';
const channels=[{title:'Canal de prueba',url:'https://t.me/canal_prueba'},{title:'Grupo de prueba',url:'https://t.me/grupo_prueba'}];
test('configured folder: only one join URL, Info beside it and full-width Verify below',()=>{
 const rows=UI.renderWelcomeKeyboard(42,channels,folder).inline_keyboard;
 assert.equal(rows.length,2);assert.equal(rows[0].length,2);assert.equal(rows[1].length,1);
 assert.equal(rows[0][0].url,folder);assert.equal(rows[0][0].text,'𝗨𝗡𝗜𝗥𝗦𝗘');
 assert.equal(rows[0][1].callback_data,'verify_info:42');assert.equal(rows[0][1].text,'𝗜𝗡𝗙𝗢');
 assert.equal(rows[1][0].callback_data,'verify:42');assert.equal(rows[1][0].text,'𝗩𝗘𝗥𝗜𝗙𝗜𝗖𝗔𝗥');
 assert.equal(rows.flat().filter(b=>b.url).length,1);
});
test('folder text has neutral count, not individual names or redundant links for group and DM',()=>{
 for(const text of [UI.renderWelcomeMessage({first_name:'A'},'Comunidad',channels,folder),UI.renderRequiredChannelsMessage(channels,folder)]){
  assert.match(text,/comprobar: <b>2<\/b>/i);assert.doesNotMatch(text,/Canal de prueba|Grupo de prueba|https:\/\/t\.me\/canal_prueba/);
 }
});
test('invalid/unconfigured folder retains configured group links and original verify callback',()=>{
 for(const link of [null,'https://bad.invalid/addlist/fake','https://t.me/other','https://t.me/addlist/x?redirect=1']){
  const rows=UI.renderWelcomeKeyboard(42,channels,link).inline_keyboard;
  assert.deepEqual(rows.flat().filter(b=>b.url).map(b=>b.url),channels.map(c=>c.url));
  assert.deepEqual(rows.flat().filter(b=>b.url).map(b=>b.text),channels.map(c=>c.title));
  assert.equal(rows.at(-2)[0].callback_data,'verify_info:42');
  assert.equal(rows.at(-1)[0].callback_data,'verify:42');
  assert.match(UI.renderWelcomeMessage({first_name:'A'},'Comunidad',channels,link),/Canal de prueba/);
 }
});
test('folder remains usable on list API error without inventing membership status',()=>{
 const rows=UI.renderWelcomeKeyboard(42,null,folder).inline_keyboard;
 assert.equal(rows[0][0].url,folder);assert.equal(rows[1][0].callback_data,'verify:42');
 assert.match(UI.renderWelcomeMessage({first_name:'A'},'Comunidad',null,folder),/Si no se puede comprobar la membresía/);
});
test('fallback rejects non-Telegram URL and DM keeps existing reverify callback',()=>{
 const rows=UI.renderWelcomeKeyboard(42,[{title:'Inválido',url:'https://example.invalid'}],null,{verifyCallback:'reverify_check'}).inline_keyboard;
 assert.equal(rows.flat().filter(b=>b.url).length,0);
 assert.equal(rows[0][0].callback_data,'verify_info:42');assert.equal(rows[1][0].callback_data,'reverify_check');
});
test('Info callback only gives neutral answer to intended current user; no mutation',async()=>{
 const answers=[];
 const answer=async(_ctx,opts)=>answers.push(opts);
 await UI.answerVerificationInfo({from:{id:42},match:['verify_info:42','42']},answer);
 assert.match(answers[0].text,/comprueba la membresía/);assert.equal(answers[0].show_alert,true);
 await UI.answerVerificationInfo({from:{id:45},match:['verify_info:42','42']},answer);
 assert.match(answers[1].text,/otro miembro/);assert.equal(answers[1].show_alert,true);
 assert.equal(answers.length,2);
});
