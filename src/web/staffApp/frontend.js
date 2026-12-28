'use strict';
const express=require('express');
function mountStaffAppFrontend(app,directory){
  app.use('/staff-app',(req,res,next)=>{
    res.set({
      'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer',
      'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()',
      'Content-Security-Policy':"default-src 'none'; script-src 'self' https://telegram.org; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'self' https://web.telegram.org https://*.telegram.org; base-uri 'none'; form-action 'none'; object-src 'none'",
      'Strict-Transport-Security':'max-age=31536000; includeSubDomains',
    });
    // The official Telegram Web client embeds Mini Apps in its own frame.
    // A restrictive frame-ancestors policy is used instead of SAMEORIGIN.
    res.removeHeader('X-Frame-Options');
    if(!['GET','HEAD'].includes(req.method))return res.status(405).end();
    if(req.originalUrl.split('?')[0]==='/staff-app')return res.redirect(302,'/staff-app/');
    next();
  },express.static(directory,{dotfiles:'deny',index:'index.html',redirect:false,fallthrough:true,
    setHeaders:res=>res.setHeader('Cache-Control','no-store'),
  }),(_req,res)=>res.status(404).type('text/plain').send('Panel no disponible.'));
}
module.exports={mountStaffAppFrontend};
