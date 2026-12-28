'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const style = require('../../src/utils/communityStyle');

test('native message hierarchy escapes all supplied text', () => {
  const card = style.communityCard({
    title: 'Bienvenido a Perú',
    intro: 'Hola, <b>Ángel & Luz</b>.',
    sections: [
      { title: 'Convivencia', items: ['Sé respetuoso.', '"<a href=mal>NO</a>"'] },
      { title: 'Reglas', body: 'Consulta /rules.' },
    ],
    footer: '¡Gracias por unirte!',
  });
  assert.ok(card.startsWith('<b>BIENVENIDO A PERÚ</b>\n\n'));
  assert.match(card, /&lt;b&gt;Ángel &amp; Luz&lt;\/b&gt;/);
  assert.match(card, /• Sé respetuoso\.\n• &quot;&lt;a href=mal&gt;NO&lt;\/a&gt;&quot;/);
  assert.match(card, /<i>¡Gracias por unirte!<\/i>$/);
  assert.doesNotMatch(card, /<a /);
});

test('preserves accented letters, emoji sequences, paragraph breaks and ordinary labels', () => {
  assert.equal(style.paragraph('Año 2027\nLima · Perú'), 'Año 2027\nLima · Perú');
  assert.equal(style.buttonLabel('  ya me  uní  '), 'YA ME UNÍ');
  assert.equal(style.buttonLabel('Ver reglas', { uppercase: false }), 'Ver reglas');
  assert.equal(style.buttonLabel('👩‍💻 Información'), '👩‍💻 INFORMACIÓN');
  assert.equal(style.buttonLabel('ver\u202E reglas'), 'VER REGLAS');
  assert.throws(() => style.buttonLabel('  '), TypeError);
});

test('limits labels on grapheme boundaries and does not insert HTML or fake fonts', () => {
  const raw = '👨‍👩‍👧‍👦'.repeat(30);
  const label = style.buttonLabel(raw);
  assert.ok(label.length <= style.LIMITS.buttonLabel);
  assert.match(label, /^(?:👨‍👩‍👧‍👦)+…$/u);
  assert.equal(style.buttonLabel('Leer más'), 'LEER MÁS');
  assert.doesNotMatch(style.buttonLabel('Leer más'), /[\u{1D400}-\u{1D7FF}]/u);
});

test('semantic style is optional and callback payload remains exact', () => {
  assert.deepEqual(style.callbackButton('Leer reglas', 'community:rules'), {
    text: 'LEER REGLAS', callback_data: 'community:rules',
  });
  assert.deepEqual(style.callbackButton('Confirmar', 'branding:confirm:7', {
    style: style.STYLE.success,
  }), { text: 'CONFIRMAR', callback_data: 'branding:confirm:7', style: 'success' });
  assert.throws(() => style.callbackButton('Continuar', 'a'.repeat(65)), RangeError);
  assert.throws(() => style.callbackButton('Continuar', 'á'.repeat(33)), RangeError);
  assert.throws(() => style.callbackButton('Continuar', ''), RangeError);
  assert.throws(() => style.callbackButton('Atrás', 'menu', { style: 'orange' }), RangeError);
});

test('enforces Telegram body and caption budgets after escaping', () => {
  assert.equal(style.communityCard({ intro: '<'.repeat(4096) }).length, 4096 * 4);
  assert.throws(() => style.communityCard({ intro: 'a'.repeat(4097) }), RangeError);
  assert.throws(() => style.communityCard({ intro: 'a'.repeat(1025), caption: true }), RangeError);
  assert.throws(() => style.communityCard({ intro: '😀'.repeat(2049) }), RangeError);
  assert.equal(style.communityCard({ intro: '&'.repeat(1024), caption: true }).length, 1024 * 5);
});

test('does not accept preformatted arbitrary HTML in values or double count nested text', () => {
  assert.equal(style.escapeHtml('&lt;'), '&amp;lt;');
  assert.equal(style.paragraph('\"\'&<>'), '&quot;&#39;&amp;&lt;&gt;');
  assert.equal(style.communityCard({ title: '  ', sections: [{ title: '' }] }), '');
  assert.throws(() => style.communityCard({ sections: {} }), TypeError);
  assert.throws(() => style.bulletList('reglas'), TypeError);
});

test('local optional Unicode styles use expected sans-serif bold, accented Spanish and small caps', () => {
  const { DECORATION, decorateStaticLabel, buttonLabel } = style;
  const bold = buttonLabel('ya me uní', { decoration: DECORATION.sansBold });
  assert.equal(bold, '𝗬𝗔 𝗠𝗘 𝗨𝗡𝗜́');
  assert.equal(bold.normalize('NFKC'), 'YA ME UNÍ');
  assert.equal(decorateStaticLabel('Año 2027', DECORATION.sansBold).normalize('NFKC'), 'Año 2027');
  assert.equal(decorateStaticLabel('Perú', DECORATION.sansBoldItalic).normalize('NFKC'), 'Perú');
  assert.equal(decorateStaticLabel('reglas', DECORATION.smallCaps), 'ʀᴇɢʟᴀꜱ');
  assert.equal(buttonLabel('ya me uní', { decoration: DECORATION.plain }), 'YA ME UNÍ');
  assert.throws(() => decorateStaticLabel('hola', 'inexistente'), RangeError);
});

test('decoration stays isolated to opted-in fixed labels, never body or callback data', () => {
  const { DECORATION, communityCard, callbackButton } = style;
  const result = communityCard({
    title: 'Bienvenida',
    titleDecoration: DECORATION.sansBold,
    intro: 'Hola, Álvaro. Escribe /rules.',
    sections: [{ title: 'Reglas', decoration: DECORATION.smallCaps, body: 'Respeta a todos.' }],
  });
  assert.match(result, /^<b>𝗕𝗜𝗘𝗡𝗩𝗘𝗡𝗜𝗗𝗔<\/b>/);
  assert.match(result, /Hola, Álvaro\. Escribe \/rules\./);
  assert.match(result, /<b>ʀᴇɢʟᴀꜱ<\/b>\nRespeta a todos\./);
  assert.deepEqual(callbackButton('Identidad', 'branding:menu', {
    decoration: DECORATION.sansBold,
  }), { text: '𝗜𝗗𝗘𝗡𝗧𝗜𝗗𝗔𝗗', callback_data: 'branding:menu' });
});
