'use strict';

/**
 * Telegram visual styles for welcome, help, rules and approved administration.
 * No remote font service. Native HTML emphasis and plain Spanish labels
 * by default; optional Unicode decoration is reserved for FIXED UI labels.
 */
const LIMITS = Object.freeze({
  heading: 72,
  sectionTitle: 72,
  buttonLabel: 32, // project readability budget, not a Telegram protocol limit
  callbackBytes: 64,
  message: 4096,
  caption: 1024,
});
const STYLE = Object.freeze({
  primary: 'primary',
  success: 'success',
  danger: 'danger',
});
const DECORATION = Object.freeze({
  plain: 'plain',
  sansBold: 'sansBold',
  sansBoldItalic: 'sansBoldItalic',
  smallCaps: 'smallCaps',
});
const SMALL_CAPS = Object.freeze({
  a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ',
  j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'q', r: 'ʀ',
  s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
});
const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('es-PE', { granularity: 'grapheme' })
  : null;

// Remove control characters while preserving Spanish accents, emoji joining,
// line breaks and normal whitespace. Directional overrides are not needed.
function cleanText(value) {
  return String(value ?? '').normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim();
}

function singleLine(value) {
  return cleanText(value).replace(/\s+/gu, ' ');
}

function shorten(value, maxLength) {
  if (value.length <= maxLength) return value;
  const pieces = segmenter
    ? Array.from(segmenter.segment(value), item => item.segment)
    : Array.from(value);
  let result = '';
  for (const piece of pieces) {
    if ((result + piece).length > maxLength - 1) break;
    result += piece;
  }
  return result.trimEnd() + '…';
}

/**
 * Local equivalents of selected Unicode decorative text styles.
 * Only call on known, short, static UI labels. Never decorate commands,
 * names, URLs, identifiers, dynamic body text, or security notices.
 * Use plain when screen-reader accessibility or display compatibility matters.
 */
function decorateStaticLabel(value, decoration = DECORATION.plain) {
  if (!Object.values(DECORATION).includes(decoration)) {
    throw new RangeError('Decoración de texto no admitida.');
  }
  const text = singleLine(value);
  if (decoration === DECORATION.plain) return text;
  return text.normalize('NFD').replace(/[A-Za-z0-9]/g, char => {
    if (decoration === DECORATION.smallCaps) return SMALL_CAPS[char.toLowerCase()] ?? char;
    const boldItalic = decoration === DECORATION.sansBoldItalic;
    const code = char.codePointAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint((boldItalic ? 0x1d63c : 0x1d5d4) + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint((boldItalic ? 0x1d656 : 0x1d5ee) + code - 97);
    // Unicode has a regular sans-serif bold digit series, but no bold-italic digits.
    return boldItalic ? char : String.fromCodePoint(0x1d7ec + code - 48);
  }).normalize('NFC');
}

function escapeHtml(value) {
  return cleanText(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function heading(value, { decoration = DECORATION.plain } = {}) {
  const title = shorten(decorateStaticLabel(singleLine(value).toLocaleUpperCase('es-PE'), decoration), LIMITS.heading);
  return title ? '<b>' + escapeHtml(title) + '</b>' : '';
}

function sectionTitle(value, { decoration = DECORATION.plain } = {}) {
  const title = shorten(decorateStaticLabel(value, decoration), LIMITS.sectionTitle);
  return title ? '<b>' + escapeHtml(title) + '</b>' : '';
}

function paragraph(value) {
  return escapeHtml(value);
}

function hint(value) {
  const text = cleanText(value);
  return text ? '<i>' + escapeHtml(text) + '</i>' : '';
}

function bulletList(items) {
  if (!Array.isArray(items)) throw new TypeError('Se requiere una lista de textos.');
  return items.map(singleLine).filter(Boolean)
    .map(item => '• ' + escapeHtml(item)).join('\n');
}

/**
 * Build a self-contained HTML message. All accepted values are plain text.
 * Throws instead of silently truncating a long set of rules or instructions.
 */
function communityCard({ title, titleDecoration = DECORATION.plain, intro, sections = [], footer, caption = false } = {}) {
  if (!Array.isArray(sections)) throw new TypeError('Se requiere una lista de secciones.');
  const blocks = [heading(title, { decoration: titleDecoration }), paragraph(intro)];
  for (const section of sections) {
    const content = [sectionTitle(section?.title, { decoration: section?.decoration }), paragraph(section?.body)];
    if (section?.items !== undefined) content.push(bulletList(section.items));
    const block = content.filter(Boolean).join('\n');
    if (block) blocks.push(block);
  }
  blocks.push(hint(footer));
  const html = blocks.filter(Boolean).join('\n\n');
  // All literal tags are generated here, and every user-supplied character is
  // escaped. Count after parsing using UTF-16, a conservative client budget.
  const visible = html.replace(/<\/?[bi]>/g, '')
    .replace(/&(?:amp|lt|gt|quot|#39);/g, ' ');
  const limit = caption ? LIMITS.caption : LIMITS.message;
  if (visible.length > limit) throw new RangeError('El mensaje supera el límite de Telegram.');
  return html;
}

/**
 * Text on an InlineKeyboardButton does not support HTML or font families.
 * Plain uppercase labels default to accessibility; fixed labels can opt in
 * to a decorative Unicode style. The client may render glyphs differently.
 */
function buttonLabel(value, { uppercase = true, decoration = DECORATION.plain } = {}) {
  let label = singleLine(value);
  if (uppercase) label = label.toLocaleUpperCase('es-PE');
  label = shorten(decorateStaticLabel(label, decoration), LIMITS.buttonLabel);
  if (!label) throw new TypeError('El botón necesita una etiqueta.');
  return label;
}

/**
 * Return a native Telegram callback button for a raw inline_keyboard row.
 * To retain behavior, copy the existing action's callback_data unchanged.
 * Pass an optional supported semantic style, never custom emoji identifiers.
 */
function callbackButton(label, callbackData, { style, uppercase = true, decoration = DECORATION.plain } = {}) {
  if (typeof callbackData !== 'string' || Buffer.byteLength(callbackData, 'utf8') < 1 ||
      Buffer.byteLength(callbackData, 'utf8') > LIMITS.callbackBytes) {
    throw new RangeError('callback_data debe tener de 1 a 64 bytes.');
  }
  if (style !== undefined && !Object.values(STYLE).includes(style)) {
    throw new RangeError('Estilo de botón no admitido.');
  }
  const button = { text: buttonLabel(label, { uppercase, decoration }), callback_data: callbackData };
  if (style !== undefined) button.style = style;
  return button;
}

module.exports = {
  LIMITS, STYLE, DECORATION, decorateStaticLabel, escapeHtml, heading, sectionTitle, paragraph, hint,
  bulletList, communityCard, buttonLabel, callbackButton,
};
