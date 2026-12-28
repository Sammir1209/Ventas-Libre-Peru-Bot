const {createCommunityPresentation}=require('./presentation');
module.exports=createCommunityPresentation({db:require('../../database/postgres')});
