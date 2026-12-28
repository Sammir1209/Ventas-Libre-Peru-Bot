const { InlineKeyboard } = require('grammy');
const config=require('../../config/env');
const UIAgent=require('./agents/uiAgent');
// Legacy wrapper: no hardcoded folder or author-less verification button.
function welcomeKeyboard(targetUserId=null,customFolderUrl=null){
  if(!Number.isSafeInteger(Number(targetUserId))||Number(targetUserId)<=0)return new InlineKeyboard();
  return UIAgent.renderWelcomeKeyboard(Number(targetUserId),null,UIAgent.validFolderLink(customFolderUrl||config.GROUPS_FOLDER_LINK));
}
module.exports={welcomeKeyboard};
