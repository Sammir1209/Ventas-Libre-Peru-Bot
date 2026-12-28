const db=require('../../database/postgres');
const config=require('../../config/env');
const {createSingleGroupAnnouncements}=require('./singleGroup');
const {livePublicationGate}=require('./publicationGate');
function register(bot){
  const service=createSingleGroupAnnouncements({db,owners:config.OWNER_IDS,publicationGate:livePublicationGate,
    excludedGroupIds:[config.ESCROW_GROUP_ID,config.LOG_CHANNEL_ID,config.BURN_CHAT_ID,config.PUBLIC_BURN_CHANNEL_ID],
  });
  service.register(bot);
}
module.exports={register};
