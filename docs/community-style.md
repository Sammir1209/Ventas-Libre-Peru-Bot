# Estilo de comunidad · Ventas Libre Perú

Usar texto normal y jerarquía de Telegram en bienvenida, normas, ayuda e identidad visual. El cliente no permite fuentes personalizadas ni HTML en el texto del botón. No se envían textos ni nombres a ningún conversor externo. Los títulos utilizan negrita HTML, las aclaraciones cursiva, y los botones texto normal en mayúsculas (con acentos). Colores nativos opcionales: azul para avanzar, verde para confirmar, rojo para acciones destructivas confirmadas; usar el estilo del cliente para navegación.

## Plantilla de bienvenida (ejemplo informativo)

```js
const { communityCard, callbackButton, STYLE } = require('./utils/communityStyle');

const text = communityCard({
  title: '¡Bienvenido!',
  intro: 'Tu verificación se completó correctamente.',
  sections: [{
    title: 'Antes de comenzar',
    items: ['Trata a todos con respeto.', 'Lee las reglas con /rules.'],
  }],
  footer: 'Que tengas una excelente estadía.',
});
const reply_markup = {
  inline_keyboard: [[callbackButton('Leer reglas', existingRulesCallbackId, { style: STYLE.primary })]],
};
await ctx.reply(text, { parse_mode: 'HTML', reply_markup });
```

Utilizar identificadores de callback existentes y conservar permisos y validaciones. Si las aplicaciones o una Bot API antigua no admiten los colores, omitir el argumento style. Las plantillas reciben exclusivamente texto plano; no concatenar HTML sin escapar. Para reglas extensas, paginar conservando todos los puntos (el constructor rechaza un texto por encima del límite). En una foto utilizar caption: true. Para un InlineKeyboard existente, usar buttonLabel('Leer reglas') y mantener sus callbacks.

Referencia oficial: https://core.telegram.org/bots/api#inlinekeyboardbutton y https://core.telegram.org/bots/api#html-style.

## Decoración Unicode opcional

Para las etiquetas fijas que el propietario prefiera estilizar, el módulo reúne variantes locales de letras decorativas: `DECORATION.sansBold`, `DECORATION.sansBoldItalic` y `DECORATION.smallCaps`. Ejemplo: `buttonLabel('Ya me uní', { decoration: DECORATION.sansBold })` produce **𝗬𝗔 𝗠𝗘 𝗨𝗡𝗜́**. Usar `titleDecoration` en communityCard y `decoration` en una sección fija. En un teclado existente, aplicar solo a la etiqueta y conservar el valor callback_data.

Estas variantes son caracteres Unicode, no fuentes ni negrita real de Telegram; pueden dificultar la lectura asistida y no se representan igual en todos los dispositivos. Dejar texto simple como fallback y conservar sin decorar los nombres de usuarios, comandos (por ejemplo /rules), enlaces, identificadores, mensajes del usuario, contenido de las reglas y avisos de seguridad. Los acentos conservan su significado usando marcas combinantes. Si se necesita máxima compatibilidad, pasar `DECORATION.plain` (predeterminado). Evitar mezclar demasiados estilos consecutivos.

Referencia visual: https://es.piliapp.com/cool-text/ (solo referencia; esta implementación no hace solicitudes externas ni copia código).
