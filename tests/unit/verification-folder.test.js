const {test}=require('node:test');
const assert=require('node:assert/strict');
const UI=require('../../src/modules/verification/agents/uiAgent');
test('official configured folder link is a shortcut and keeps actual group buttons and verification',()=>{
 const link='https://t.me/addlist/example_2027';
 const kb=UI.renderWelcomeKeyboard(42,[{title:'Canal de prueba',url:'https://t.me/canal_prueba'}],link).inline_keyboard.flat();
 assert.equal(kb[0].url,link);assert.equal(kb[1].url,'https://t.me/canal_prueba');assert.equal(kb[2].callback_data,'verify:42');
});
test('invalid or unconfigured folder links are not included',()=>{
 for(const link of [null,'https://bad.invalid/addlist/fake','https://t.me/other','https://t.me/addlist/x?redirect=1']){
  const kb=UI.renderWelcomeKeyboard(42,[],link).inline_keyboard.flat();
  assert.equal(kb.length,1);
  assert.equal(kb[0].callback_data,'verify:42');
 }
});
