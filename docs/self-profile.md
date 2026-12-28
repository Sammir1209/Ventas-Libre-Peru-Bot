# Tarjetas de perfil de Telegram

`/miperfil` muestra al usuario su propia ficha personal, solamente en un chat privado con el bot. La tarjeta gráfica privada usa el nombre, @usuario e ID visibles de la propia cuenta que ejecuta el comando. Si Telegram permite leer su foto visible, utiliza únicamente una foto reciente y pequeña de esa cuenta; de lo contrario usa iniciales. No consulta fotos ni cuentas ajenas. El ID jamás se añade a una ficha de grupo. Si la imagen no se puede generar/entregar, se responde en texto protegido.

El nuevo `/info` (también `/ficha`) se registra antes del antiguo comando amplio:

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
