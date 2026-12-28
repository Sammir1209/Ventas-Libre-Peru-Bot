'use strict';

const path = require('node:path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { boundedImage } = require('./avatar');
const { drawIcon } = require('./icons');
const {registerIdentityFonts,prepareIdentity,drawIdentity,fitIdentity}=require('./identityText');

const WIDTH = 600;
const HEIGHT = 580;
const MAX_CARD_BYTES = 120 * 1024;
const COLORS = Object.freeze({
  bg: '#101215', panel: '#1A1D21', border: '#353A40', text: '#F5F7FA',
  muted: '#A6B0B8', accent: '#FFAB61', blue: '#70C7F5', darkBlue: '#193545',
});
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('es', { granularity: 'grapheme' }) : null;

function graphemes(text) {
  return segmenter ? Array.from(segmenter.segment(text), x => x.segment) : Array.from(text);
}

function shorten(text, max) {
  const parts = graphemes(text);
  return parts.length <= max ? text : parts.slice(0, max - 1).join('') + '…';
}

function cleanName(value) {
  if (typeof value !== 'string') return '';
  // Telegram names may be Unicode; keep the text but strip directional
  // overrides, control characters and line breaks before drawing.
  const bounded = value.slice(0, 256);
  const clean = (typeof bounded.toWellFormed === 'function' ? bounded.toWellFormed() : bounded)
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .replace(/[\u200b\u200e\u200f\ufeff]/gu, '')
    .replace(/\s+/gu, ' ').trim();
  return shorten(clean, 70);
}

function cleanUsername(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_]{1,32}$/.test(value) ? '@' + value : null;
}

function firstLetter(text) {
  // Avoid invisible marks or decorative emoji in initials; initials must
  // remain legible in the ring even for emoji-only display names.
  const parts=graphemes(text);
  // A decorated name may begin with an ancient-script ornament classified
  // as a letter. Prefer the actual readable initials (including normalized
  // mathematical letters) rather than that ornament in the avatar ring.
  const preferred=parts.map(part=>part.normalize('NFKC'))
    .find(part=>/^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}]/u.test(part));
  const ornamental=/^[꧁꧂༺༻𓆩𓆪𖤐𖣔𒆜꒰꒱亗乂]$/u;
  const letter=preferred||parts.find(part=>/^[\p{L}\p{N}]/u.test(part)&&!ornamental.test(part));
  return letter ? graphemes(letter.toLocaleUpperCase('es'))[0] : '';
}

/**
 * Select only data from the invoking Telegram User object. Never includes
 * an ID, phone, records from other chats, or guessed membership/risk status.
 */
const GROUP_ROLES = Object.freeze(['Propietario', 'Administrador', 'Miembro']);

function selfProfile(user, { groupRole = null, showOwnId = false } = {}) {
  const group = GROUP_ROLES.includes(groupRole);
  const first = cleanName(user?.first_name);
  const last = cleanName(user?.last_name);
  const name = [first, last].filter(Boolean).join(' ') || 'Usuario de Telegram';
  let initials = firstLetter(first) + firstLetter(last);
  if (!initials && first) initials = firstLetter(first);
  return Object.freeze({
    name,
    username: cleanUsername(user?.username),
    initials: initials || 'U',
    groupRole: group ? groupRole : 'No consultado',
    scope: group ? 'group' : 'private',
    groupVerification: 'No consultada',
    ...(!group && showOwnId === true && Number.isSafeInteger(user?.id) && user.id > 0
      ? { telegramId: String(user.id) } : {}),
  });
}

function registerFonts() { registerIdentityFonts(); }

function font(ctx, size, bold = false) {
  const family = bold ? 'VLPCardBold' : 'VLPCardRegular';
  ctx.font = (bold ? '700 ' : '') + size + 'px "' + family + '", Arial, sans-serif';
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function panel(ctx, x, y, width, height, radius, fill, border) {
  roundRect(ctx, x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 1.5; ctx.stroke(); }
}

function write(ctx, text, x, y, { size = 20, color = COLORS.text, bold = false, align = 'left' } = {}) {
  font(ctx, size, bold);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function fitted(ctx, text, x, y, maxWidth, { size = 46, minSize = 28, color = COLORS.text, bold = true } = {}) {
  let fontSize = size;
  while (fontSize > minSize) {
    font(ctx, fontSize, bold);
    if (ctx.measureText(text).width <= maxWidth) break;
    fontSize -= 2;
  }
  font(ctx, fontSize, bold);
  let result = text;
  if (ctx.measureText(result).width > maxWidth) {
    const parts = graphemes(result);
    while (parts.length && ctx.measureText(parts.join('') + '…').width > maxWidth) parts.pop();
    result = parts.join('') + '…';
  }
  write(ctx, result, x, y, { size: fontSize, color, bold });
}

const THEMES = Object.freeze([
  { start:'#3B2B20', middle:'#20262C', end:'#173345', accent:'#FFBA75', avatarEnd:'#E67F39' },
  { start:'#233743', middle:'#222A35', end:'#24375A', accent:'#8CD4F7', avatarEnd:'#4B97BE' },
  { start:'#392B40', middle:'#292733', end:'#2E345A', accent:'#D7B6ED', avatarEnd:'#AB7BC5' },
  { start:'#433320', middle:'#302A25', end:'#233A36', accent:'#F5CA79', avatarEnd:'#D49F4E' },
]);
function bannerTheme(data) {
  if (data.scope === 'group') return THEMES[0];
  let key=0;
  for (const char of data.name.normalize('NFC')) key=(key*31+char.codePointAt(0))>>>0;
  return THEMES[key%THEMES.length];
}
function drawCircleImage(ctx,image,cx,cy,r) {
  ctx.save();
  ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.clip();
  const side=Math.min(image.width,image.height);
  ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,cx-r,cy-r,2*r,2*r);
  ctx.restore();
}
let logoPromise;
function brandLogo() {
  if (!logoPromise) logoPromise=loadImage(path.join(__dirname,'..','..','assets','branding','VLP-Ano-Nuevo-2027.png')).catch(()=>null);
  return logoPromise;
}
function drawBrand(ctx, image, cx, cy) {
  ctx.beginPath();ctx.arc(cx,cy,33,0,Math.PI*2);
  ctx.fillStyle='#17191C';ctx.fill();ctx.strokeStyle='#FFB678';ctx.lineWidth=2;ctx.stroke();
  if (image) drawCircleImage(ctx,image,cx,cy,31);
  else write(ctx,'VLP',cx,cy+7,{size:20,color:COLORS.accent,bold:true,align:'center'});
}

function infoBox(ctx, x, y, title, value, subtitle, icon) {
  const w = 540, h = 88;
  panel(ctx, x, y, w, h, 17, '#1C2024', '#514137');
  panel(ctx, x + 14, y + 20, 48, 48, 13, '#253039', '#385367');
  drawIcon(ctx, icon, x+26, y+32, 24, COLORS.blue);
  write(ctx, title, x + 76, y + 31, { size: 17, color: COLORS.muted, bold: true });
  fitted(ctx, value, x+76, y+61, 228, {size:25,minSize:21,bold:true});
  fitted(ctx, subtitle, x+310, y+51, 214, {size:16,minSize:13,bold:false,color:COLORS.muted});
}

async function renderSelfProfile(user, options = {}) {
  registerFonts();
  const data = selfProfile(user, options);
  const group = data.scope === 'group';
  const theme = bannerTheme(data);
  let avatar = null;
  // Defense in depth: even an accidental avatar parameter on a group card
  // is ignored. Only the private-self caller may request an avatar.
  if (!group && options.showOwnId === true && boundedImage(options.avatar)) {
    try { avatar = await loadImage(options.avatar); } catch {}
  }
  const logo = await brandLogo();
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Compact portrait composition designed to remain legible on narrow
  // Telegram screens. The banner is original geometry selected by name;
  // it is not a scraped Telegram banner or another external image.
  const cover = ctx.createLinearGradient(24, 24, 576, 184);
  cover.addColorStop(0, theme.start); cover.addColorStop(.6, theme.middle); cover.addColorStop(1, theme.end);
  panel(ctx, 12, 12, 576, 556, 24, '#15181C', '#DC985A');
  panel(ctx, 24, 24, 552, 158, 20, cover, null);
  ctx.save();
  roundRect(ctx, 24, 24, 552, 158, 20); ctx.clip();
  ctx.strokeStyle='#FFFFFF14';ctx.lineWidth=2;
  for (const radius of [80,117,154]) {ctx.beginPath();ctx.arc(538,52,radius,0,Math.PI*2);ctx.stroke();}
  ctx.restore();
  drawBrand(ctx,logo,63,65);
  write(ctx,'VENTAS LIBRE PERÚ',105,62,{size:18,color:'#FFC88E',bold:true});
  write(ctx,group?'Ficha de la comunidad':'Perfil de Telegram',105,86,{size:16,color:'#D0D7DD'});
  panel(ctx,432,48,126,35,17,'#142530','#507084');
  write(ctx,group?'DE GRUPO':'PRIVADA',495,71,{size:14,bold:true,color:'#A6DFFF',align:'center'});

  ctx.beginPath();ctx.arc(99,174,64,0,Math.PI*2);ctx.fillStyle='#13191D';ctx.fill();
  ctx.beginPath();ctx.arc(99,174,59,0,Math.PI*2);
  const aura=ctx.createLinearGradient(50,125,159,239);
  aura.addColorStop(0,theme.accent);aura.addColorStop(1,theme.avatarEnd);
  ctx.fillStyle=aura;ctx.fill();
  if (avatar) drawCircleImage(ctx,avatar,99,174,55);
  else drawIdentity(ctx,prepareIdentity(data.initials,{bold:true,fallback:'U'}),99,191,48,'#271B12','center');

  const fittedName=fitIdentity(ctx,data.name,170,219,398,{size:38,minSize:25,bold:true,color:COLORS.text,fallback:'Nombre en el texto'});
  fitIdentity(ctx,data.username||'Sin nombre de usuario',170,253,398,{size:24,minSize:18,bold:false,color:COLORS.blue,fallback:'Usuario en el texto'});
  if (!group && data.telegramId) {
    panel(ctx,170,270,398,41,12,'#202831','#795334');
    drawIcon(ctx,'id',182,280,20,COLORS.blue);
    write(ctx,'ID DE TELEGRAM',212,296,{size:13,color:COLORS.muted,bold:true});
    fitted(ctx,data.telegramId,345,297,211,{size:21,minSize:17,color:COLORS.text,bold:true});
  } else write(ctx,group?'Nombre visible en este grupo':'Nombre visible en Telegram',170,295,{size:17,color:COLORS.muted});

  write(ctx,'ESTADO DE COMUNIDAD',30,338,{size:15,color:COLORS.accent,bold:true});
  infoBox(ctx,30,351,'Rol en grupo',data.groupRole,group?'Solo en este grupo.':'No se consultó un grupo.','role');
  infoBox(ctx,30,449,'Verificación',data.groupVerification,'Sin consulta adicional.','verification');
  if(!fittedName.complete||fittedName.normalized||fittedName.truncated){
    write(ctx,'Nombre completo y exacto en el texto del mensaje.',30,555,{size:12,color:COLORS.muted});
  }

  // JPEG is suitable for the opaque dark design and real avatar. Keep a
  // strict output ceiling rather than sending unexpectedly heavy images.
  for (const quality of [84,76,68,60]) {
    const data=canvas.toBuffer('image/jpeg',quality);
    if (data.length<=MAX_CARD_BYTES) return data;
  }
  throw new Error('Profile image exceeds output size budget');

}

function visibleNativeName(user) {
  // Preserve actual visible Unicode (including mathematical characters,
  // emoji and combining marks). Remove only control/directional overrides
  // and bound Telegram-sized input so the caption cannot exceed limits.
  const part=value=>{
    if(typeof value!=='string')return '';
    const bounded=value.slice(0,256);
    return (typeof bounded.toWellFormed==='function'?bounded.toWellFormed():bounded)
      .replace(/[\u0000-\u001f\u007f-\u009f]/gu,' ')
      .replace(/[\u202a-\u202e\u2066-\u2069\u200b\u200e\u200f\ufeff]/gu,'')
      .trim();
  };
  return [part(user?.first_name),part(user?.last_name)].filter(Boolean).join(' ')||'Usuario de Telegram';
}

function textSelfProfile(user, options) {
  const data = selfProfile(user, options);
  const group = data.scope === 'group';
  return [
    group ? 'FICHA DE ESTA COMUNIDAD' : 'MI PERFIL PERSONAL', 'Nombre: ' + visibleNativeName(user), 'Usuario: ' + (data.username || 'Sin nombre de usuario'),
    ...(data.telegramId ? ['ID de Telegram: ' + data.telegramId] : []), '',
    'Rol en grupo: ' + data.groupRole, 'Verificación: ' + data.groupVerification,
    '', group ? 'Solo datos visibles y rol general de este grupo.' : 'Vista privada · Solo datos de tu cuenta de Telegram.',
  ].join('\n');
}

module.exports = { cleanName, selfProfile, renderSelfProfile, textSelfProfile };
