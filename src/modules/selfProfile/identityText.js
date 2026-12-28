'use strict';

const path = require('node:path');
const { GlobalFonts } = require('@napi-rs/canvas');
const coverage = require('./font-coverage.json');

// Coverage ranges generated from the cmap tables of the already bundled
// font files (Arial, Segoe UI, Symbol, Emoji). No external font requests.
const FILES = Object.freeze([
  { file: 'arial.ttf', alias: 'VLPCardRegular', weight: '' },
  { file: 'arialbd.ttf', alias: 'VLPCardBold', weight: '700 ' },
  { file: 'segoeui.ttf', alias: 'VLPSegoeRegular', weight: '' },
  { file: 'segoeuib.ttf', alias: 'VLPSegoeBold', weight: '700 ' },
  { file: 'seguisym.ttf', alias: 'VLPSymbol', weight: '' },
  { file: 'seguiemj.ttf', alias: 'VLPEmoji', weight: '' },
]);
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('es', {granularity:'grapheme'}) : null;
const split = text => segmenter ? Array.from(segmenter.segment(text), x=>x.segment) : Array.from(text);
const NO_GLYPH_NEEDED = /[\u200c\u200d\ufe0e\ufe0f\u{e0100}-\u{e01ef}]/gu;
let loaded = null;

function registerIdentityFonts() {
  if (loaded) return loaded;
  const directory=path.join(__dirname,'..','..','assets','fonts');
  loaded=new Map();
  for(const entry of FILES) {
    try {
      if (GlobalFonts.registerFromPath(path.join(directory,entry.file),entry.alias)) loaded.set(entry.alias,entry);
    } catch {}
  }
  return loaded;
}

function hasCodePoint(ranges, cp) {
  let l=0,h=ranges.length-1;
  while(l<=h){
    const m=(l+h)>>1,[a,b]=ranges[m];
    if(cp<a)h=m-1;else if(cp>b)l=m+1;else return true;
  }
  return false;
}
function familyFor(grapheme,bold) {
  const fonts=registerIdentityFonts();
  const emoji=/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(grapheme);
  const order=emoji?['VLPEmoji','VLPSymbol','VLPCardRegular','VLPSegoeRegular','VLPCardBold','VLPSegoeBold']
    :bold?['VLPCardBold','VLPSegoeBold','VLPCardRegular','VLPSegoeRegular','VLPSymbol','VLPEmoji']
      :['VLPCardRegular','VLPSegoeRegular','VLPCardBold','VLPSegoeBold','VLPSymbol','VLPEmoji'];
  const codePoints=Array.from(grapheme.replace(NO_GLYPH_NEEDED,''),x=>x.codePointAt(0));
  if(!codePoints.length)return null;
  for(const name of order){
    const entry=fonts.get(name);
    if(entry&&codePoints.every(cp=>hasCodePoint(coverage[entry.file],cp))) return entry;
  }
  return null;
}
function prepareIdentity(text,{bold=true,fallback='Nombre en el texto'}={}) {
  const value=typeof text==='string'?text:'';
  const runs=[];
  let normalized=false;
  for(const part of split(value)){
    let glyph=part, family=familyFor(glyph,bold);
    if(!family){
      // Compatibility normalization is an IMAGE ONLY fallback; native
      // Telegram captions use original visible Unicode without conversion.
      const simple=part.normalize('NFKC');
      if(simple!==part){
        family=familyFor(simple,bold);
        if(family){glyph=simple;normalized=true;}
      }
    }
    if(!family){
      return {text:fallback,runs:[{text:fallback,family:registerIdentityFonts().get(bold?'VLPCardBold':'VLPCardRegular')
        ||{alias:'Arial',weight:bold?'700 ':''}}],complete:false,normalized};
    }
    const previous=runs[runs.length-1];
    if(previous?.family===family)previous.text+=glyph;
    else runs.push({text:glyph,family});
  }
  return {text:runs.map(x=>x.text).join(''),runs,complete:true,normalized};
}
function setRunFont(ctx,family,size){
  ctx.font=family.weight+size+'px "'+family.alias+'", Arial, sans-serif';
}
function measureIdentity(ctx,prepared,size){
  let width=0;
  for(const run of prepared.runs){setRunFont(ctx,run.family,size);width+=ctx.measureText(run.text).width;}
  return width;
}
function drawIdentity(ctx,prepared,x,y,size,color,align='left'){
  ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle=color;
  let left=align==='center'?x-measureIdentity(ctx,prepared,size)/2:x;
  for(const run of prepared.runs){
    setRunFont(ctx,run.family,size);ctx.fillText(run.text,left,y);left+=ctx.measureText(run.text).width;
  }
}
function fitIdentity(ctx,text,x,y,width,{size=38,minSize=25,bold=true,color='#F5F7FA',fallback='Nombre en el texto'}={}){
  let prepared=prepareIdentity(text,{bold,fallback});
  let fontSize=size;
  while(fontSize>minSize&&measureIdentity(ctx,prepared,fontSize)>width)fontSize-=1;
  if(measureIdentity(ctx,prepared,fontSize)>width){
    const pieces=split(prepared.text);
    do{
      pieces.pop();
      prepared=prepareIdentity(pieces.join('')+'…',{bold,fallback});
    }while(pieces.length&&measureIdentity(ctx,prepared,fontSize)>width);
  }
  drawIdentity(ctx,prepared,x,y,fontSize,color);
  return prepared;
}
module.exports={registerIdentityFonts,prepareIdentity,drawIdentity,fitIdentity};
