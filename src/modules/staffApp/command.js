'use strict';
const {InlineKeyboard}=require('grammy');
const {hasStaffAuthority,appLocation}=require('./security');
function register(bot,{db,owners,location=appLocation()}){
  bot.command('staffapp',async ctx=>{
    if(ctx.chat?.type!=='private')return;
    if(!await hasStaffAuthority(db,owners,ctx.from?.id))return ctx.reply('El panel está reservado al equipo autorizado.');
    if(!location)return ctx.reply('El panel todavía no tiene una dirección HTTPS configurada.');
    const keyboard=new InlineKeyboard().webApp('Abrir panel de administración',location.url);
    return ctx.reply('Abre tu panel privado. Telegram comprobará tus permisos en cada comunidad.',{reply_markup:keyboard});
  });
}
module.exports={register};
