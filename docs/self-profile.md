# Tarjetas de perfil de Telegram

`/miperfil` muestra al usuario su propia ficha personal, solamente en un chat privado con el bot. La tarjeta gráfica privada usa el nombre, @usuario e ID visibles de la propia cuenta que ejecuta el comando. Si Telegram permite leer su foto visible, utiliza únicamente una foto reciente y pequeña de esa cuenta; de lo contrario usa iniciales. No consulta fotos ni cuentas ajenas. El ID jamás se añade a una ficha de grupo. Si la imagen no se puede generar/entregar, se responde en texto protegido.

El nuevo `/info` (también `/ficha`) se registra antes del antiguo comando amplio. Comienza con texto nativo; genera la imagen al pulsar Tarjeta:

- En privado, sin argumentos ni respuestas a otros mensajes, muestra la ficha personal.
- En un grupo principal registrado, permite ver la propia ficha o responder a un mensaje visible del mismo grupo. Para ver la ficha de otra persona se requiere que quien ejecuta el comando sea administrador real del grupo y que ambos sean miembros actuales; el bot también debe ser administrador.
- La ficha de grupo utiliza únicamente los nombres y @usuario visibles del mensaje y un rol general en ese mismo grupo: Propietario, Administrador o Miembro. No muestra sanciones o historial de verificación; no busca por ID, @usuario, cuentas globales o mensajes externos. Las respuestas están protegidas y no contienen un identificador numérico.
- Si el grupo no está registrado, se trata de un subbot sin registro aislado, el mensaje procede de un chat anónimo/externo, falta permiso, o Telegram/registro no responde, el comando no intenta buscar los datos por otra vía.
- Las opciones de perfil/reputación anteriores no se amplían. El comando de perfil personal no comparte datos con ese flujo.

Pruebas: `node --test tests/self-profile.test.js` (dependencias Node instaladas). Incluyen JPEG compacto local, limpieza de texto, respuestas de grupo autorizadas con API simulada, fuentes de datos limitadas, rechazo de búsquedas arbitrarias y fallos cerrados, y despacho real de grammY con transporte simulado. No hay pruebas contra Telegram real ni cambios de configuración.

## Diseño compacto y privacidad de la foto

- JPEG de 600 × 580 px, calidad inicial 84/100, límite de salida de 120 KiB; reducción de calidad o respuesta en texto protegido si no es posible. Muestras sintéticas medidas entre 43,358 y 47,725 bytes.
- Borde exterior naranja fino, composición compacta sin bloque de aviso inferior; banner original con colores deterministas según el nombre visible, logo circular local de Año Nuevo y geometría oficial Lucide `user-round`, `shield-question`, `id-card` con licencia ISC incluida en el módulo. El signo de interrogación es neutral: no presume verificación positiva.
- Solo tras comprobar que quien invoca el comando corresponde al chat privado, se consulta una única foto visible propia con `getUserProfilePhotos(limit:1)`; se elige una variante de hasta 640 px. La descarga utiliza exclusivamente la URL HTTPS documentada de Telegram, sin redirecciones, con límite de 1 MiB, encabezado de imagen validado y timeout. La foto se procesa en memoria, sin archivos, bases de datos, caché de usuarios ni logs. Si hay cualquier error, se usan iniciales.
- La foto y el ID propios no se añaden al texto público, a captions, a tarjetas de grupo o a rutas web. El logotipo estático local puede estar en caché; ninguna foto personal se almacena.

Referencias: [getUserProfilePhotos](https://core.telegram.org/bots/api#getuserprofilephotos), [getFile](https://core.telegram.org/bots/api#getfile), [Lucide](https://lucide.dev/).


## Texto nativo y acciones de la ficha

En /info se muestran primero los datos en texto nativo de Telegram, sin generar una imagen ni descargar fotos. Al solicitar Tarjeta, el bot transforma el mismo mensaje en una imagen con su texto idéntico como caption: nombre completo visible, @usuario, rol general y estado no consultado; únicamente en privado, el ID de la cuenta que ejecuta el comando. El caption conserva el Unicode de la identidad y no usa HTML ni Markdown interpolados (solo elimina controles direccionales/no visibles y limita la entrada). Los títulos y etiquetas fijas emplean negrita nativa, el @usuario visible y el ID propio privado usan monoespaciado nativo, y el estado y las indicaciones se muestran en cursiva. Solo el encabezado fijo de estado y los botones pueden usar letras Unicode decorativas; los nombres nunca se convierten. Si no se puede generar o entregar la imagen, se mantiene la opción de texto. /miperfil conserva la apertura privada con imagen y su alternativa en texto.

El dibujo de nombres registra las fuentes Arial, Segoe UI, Segoe UI Symbol y Segoe UI Emoji ya incluidas. La selección de familias usa rangos de cobertura de sus tablas Unicode; puede renderizar caracteres matemáticos decorativos, acentos y muchos emoji. La normalización NFKC se usa solo como alternativa en la imagen cuando un glifo no está cubierto. Para escrituras o secuencias que no tengan cobertura se muestra «Nombre en el texto» (o iniciales neutrales), no cuadros de sustitución. No hay una garantía universal de cobertura de todos los alfabetos o secuencias emoji; Telegram conserva el nombre original en el caption.

Botones nativos:
- **Tarjeta:** a demanda, verifica otra vez los permisos y la membresía exacta; toma exclusivamente nombre y @usuario que ya aparecen en el texto nativo del mensaje enlazado y comprobado con huella. Convierte el mismo mensaje en una imagen con el caption idéntico mediante editMessageMedia. No guarda identidades ni fotografías. Solo en el chat privado propio puede recuperar una foto visible de la cuenta que solicita; en grupo usa iniciales, sin ID ajeno ni fotos.
- **Verificar:** amplía el caption o texto de la misma ficha con la membresía actual confirmada y el rol general del grupo registrado; en privado indica que no se ha consultado un grupo. No representa una validación global de confianza.
- **Ocultar:** colapsa esa sección en el mismo mensaje, restaura su texto inicial y vuelve a mostrar Verificar. No borra el mensaje ni la imagen.
- **Perfil:** abre el @usuario público visible. Solo para la propia ficha privada, si no hay @usuario, puede enlazar al ID propio. No enlaza identificadores ocultos de otros participantes.

Inicialmente /info muestra Tarjeta (azul, primary) y Verificar (verde, success) en la misma fila. Al solicitar imagen aparece Verificar y Perfil (azul, primary) cuando hay enlace permitido. Si ya se amplió, mantiene Ocultar y el caption visible. Al ampliar o colapsar, el primer estado de información se alterna sin eliminar el mensaje; Tarjeta o Perfil se conserva según el modo. Los clientes Telegram pueden aplicar su propia tonalidad. Los callbacks de Verificar/Ocultar tienen caducidad de tres minutos, se vinculan al solicitante, grupo/chat, mensaje, bot y objetivo exactos, vuelven a comprobar los permisos/membresía y conservan únicamente metadatos temporales acotados, el enlace permitido y una huella del texto original en memoria. La huella permite restaurar exactamente el texto sin guardar los nombres o captions. No recuperan datos históricos, listas, reputación ni otros grupos. El fondo continúa siendo un diseño propio basado en el nombre: el Bot API puede comunicar un color o emoji de perfil, pero no ofrece una imagen de banner de perfil arbitraria en ese campo. No se solicita ni se reconstruye ese fondo externo.

Se añadieron pruebas de caracteres estilizados y caption Unicode, fallback de fuentes, botones y vínculos, expiración y comprobaciones de actor/chat/mensaje, pérdida de permisos y expansión/colapso exacto del mismo mensaje (todo con datos ficticios y transporte simulado).

Referencia de colores nativos: [Telegram Bot API · InlineKeyboardButton](https://core.telegram.org/bots/api#inlinekeyboardbutton). El paquete grammY instalado admite el campo style, y la prueba de transporte local verifica su paso al API sin conexiones reales.

Referencia para convertir texto en imagen: [Telegram Bot API · editMessageMedia](https://core.telegram.org/bots/api#editmessagemedia). Si la edición de medio o el render no se puede completar, no se envía un duplicado ni se borra el texto; los callbacks siguen vinculados al mensaje original, y el usuario puede volver a abrir /info.

El módulo de presentación determina las entidades nativas de Telegram a partir del texto visible exacto. Los intervalos usan unidades UTF-16 (incluidos los nombres con emoji y marcas combinantes); al convertir texto a imagen, ampliar o colapsar se calculan de nuevo los mismos intervalos sobre el texto enlazado, sin cambiar su identidad/firma ni guardar datos nuevos. Véase [MessageEntity](https://core.telegram.org/bots/api#messageentity).
