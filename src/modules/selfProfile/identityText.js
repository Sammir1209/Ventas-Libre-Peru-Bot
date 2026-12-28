'use strict';

const path = require('node:path');
const { GlobalFonts } = require('@napi-rs/canvas');
const coverage = require('./font-coverage.json');

// Coverage is generated from cmap tables of bundled faces, including
// licensed open symbol fonts and renamed compact ornament/emoji subsets.
// No external font requests.
const FILES = Object.freeze([
  { file: 'arial.ttf', alias: 'VLPCardRegular', weight: '' },
  { file: 'arialbd.ttf', alias: 'VLPCardBold', weight: '700 ' },
  { file: 'segoeui.ttf', alias: 'VLPSegoeRegular', weight: '' },
  { file: 'segoeuib.ttf', alias: 'VLPSegoeBold', weight: '700 ' },
  { file: 'seguisym.ttf', alias: 'VLPSymbol', weight: '' },
  { file: 'seguiemj.ttf', alias: 'VLPEmoji', weight: '' },
  { file: 'VLP-Symbols-Extra-Regular.ttf', alias: 'VLPOpenSymbols', weight: '' },
  { file: 'NotoSansOldItalic-Regular.ttf', alias: 'VLPOpenItalic', weight: '' },
  { file: 'VLP-Ornament-Javanese-Regular.ttf', alias: 'VLPOrnJavanese', weight: '' },
  { file: 'VLP-Ornament-Tibetan-Regular.ttf', alias: 'VLPOrnTibetan', weight: '' },
  { file: 'VLP-Ornament-Egyptian-Regular.ttf', alias: 'VLPOrnEgyptian', weight: '' },
  { file: 'VLP-Ornament-Yi-Regular.ttf', alias: 'VLPOrnYi', weight: '' },
  { file: 'VLP-Ornament-Bamum-Regular.ttf', alias: 'VLPOrnBamum', weight: '' },
  { file: 'VLP-Ornament-Cuneiform-Regular.ttf', alias: 'VLPOrnCuneiform', weight: '' },
  { file: 'VLP-Ornament-EastAsian-Regular.ttf', alias: 'VLPOrnEastAsian', weight: '' },
  { file: 'VLP-Emoji-Extra-Regular.ttf', alias: 'VLPOpenEmoji', weight: '' },
]);
const openTextFamilies = Object.freeze(['VLPOpenSymbols','VLPOpenItalic',
  'VLPOrnJavanese','VLPOrnTibetan','VLPOrnEgyptian','VLPOrnYi','VLPOrnBamum','VLPOrnCuneiform','VLPOrnEastAsian']);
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
  const order=emoji?['VLPEmoji','VLPOpenEmoji','VLPSymbol',...openTextFamilies,'VLPCardRegular','VLPSegoeRegular','VLPCardBold','VLPSegoeBold']
    :bold?['VLPCardBold','VLPSegoeBold','VLPCardRegular','VLPSegoeRegular','VLPSymbol',...openTextFamilies,'VLPEmoji','VLPOpenEmoji']
      :['VLPCardRegular','VLPSegoeRegular','VLPCardBold','VLPSegoeBold','VLPSymbol',...openTextFamilies,'VLPEmoji','VLPOpenEmoji'];
  const codePoints=Array.from(grapheme.replace(NO_GLYPH_NEEDED,''),x=>x.codePointAt(0));
  if(!codePoints.length)return null;
  for(const name of order){
    const entry=fonts.get(name);
    if(entry&&codePoints.every(cp=>hasCodePoint(coverage[entry.file]||[],cp))) return entry;
  }
  return null;
}
function prepareIdentity(text,{bold=true,fallback='Nombre en el texto'}={}) {
  const value=typeof text==='string'?text:'';
  const runs=[];
  let normalized=false,complete=true,visible=0,previousMissing=false;
  const fonts=registerIdentityFonts();
  const standard=fonts.get(bold?'VLPCardBold':'VLPCardRegular')||{alias:'Arial',weight:bold?'700 ':''};
  function append(glyph,family) {
    const previous=runs[runs.length-1];
    if(previous?.family===family)previous.text+=glyph;
    else runs.push({text:glyph,family});
  }
  for(const part of split(value)){
    let glyph=part, family=familyFor(glyph,bold);
    if(!family){
      // NFC preserves canonical display; NFKC is used only for an otherwise
      // unrenderable grapheme (e.g. a compatibility letter).
      for(const form of ['NFC','NFKC']){
        const simple=part.normalize(form);
        if(simple!==part){
          family=familyFor(simple,bold);
          if(family){glyph=simple;normalized=true;break;}
        }
      }
    }
    if(!family){
      // Never replace a whole mixed name because a single grapheme is missing.
      // An explicit ellipsis means that only that segment cannot be drawn;
      // consecutive unsupported clusters are represented by one mark.
      complete=false;
      if(!previousMissing)append('…',familyFor('…',bold)||standard);
      previousMissing=true;
      continue;
    }
    previousMissing=false;
    if(/\S/u.test(glyph))visible++;
    append(glyph,family);
  }
  // Avoid a cryptic all-ellipsis name if absolutely none of its visible
  // graphemes can be represented. The native caption remains authoritative.
  if(!visible&&value){
    return {text:fallback,runs:[{text:fallback,family:standard}],complete:false,normalized};
  }
  return {text:runs.map(x=>x.text).join(''),runs,complete,normalized};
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
  const fullComplete=prepared.complete, fullNormalized=prepared.normalized;
  let truncated=false;
  let fontSize=size;
  while(fontSize>minSize&&measureIdentity(ctx,prepared,fontSize)>width)fontSize-=1;
  if(measureIdentity(ctx,prepared,fontSize)>width){
    truncated=true;
    const pieces=split(prepared.text);
    do{
      pieces.pop();
      prepared=prepareIdentity(pieces.join('')+'…',{bold,fallback});
    }while(pieces.length&&measureIdentity(ctx,prepared,fontSize)>width);
  }
  drawIdentity(ctx,prepared,x,y,fontSize,color);
  return {...prepared,complete:fullComplete&&prepared.complete,normalized:fullNormalized||prepared.normalized,truncated};
}
module.exports={registerIdentityFonts,prepareIdentity,drawIdentity,fitIdentity};
