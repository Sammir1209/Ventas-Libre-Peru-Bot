# Horario de silencio: revisión manual

El temporizador anterior modificaba los permisos predeterminados de todos los miembros de un grupo y posteriormente los restablecía a valores fijos. Eso podía contradecir decisiones de otros administradores. El indicador de Redis anterior no prueba qué permisos existían antes ni quién los cambió, ni registra cambios intermedios.

**Cambio conservador:** este módulo ya no activa o restaura automáticamente los permisos, incluso para grupos con una configuración anterior habilitada. Las configuraciones y los indicadores históricos no se modifican ni se borran. No se introducen restricciones ni desbloqueos individuales, ni nuevas tareas programadas. El aviso periódico ajeno a esta función se conserva.

- Si el grupo quedó restringido por una versión anterior, su administrador debe revisar el historial y los permisos predeterminados desde Telegram. No se deben asumir los permisos previos ni reabrir indiscriminadamente.
- La configuración del horario continúa disponible como dato de referencia, no como garantía de ejecución. La interfaz debería etiquetarla como «Revisión manual; sin cambios automáticos». Desactivar la configuración no altera los permisos actuales.
- El método interno `reviewQuietHours` devuelve únicamente una copia exacta de los permisos predeterminados **observados actualmente** para un grupo previamente autorizado y configurado de forma explícita. También comprueba que el propio bot sea administrador con los permisos pertinentes. No se programa ni se invoca automáticamente. No devuelve una supuesta configuración histórica.
- No registrar ni guardar detalles privados del grupo. La salida de revisión solo debe mostrarse al administrador correspondiente.
- Si una lectura falla, la revisión no deduce valores ni intenta escribir.

La restauración automática requeriría conservar una instantánea previa y una procedencia persistente fiable, y efectuar un cambio condicionado por una versión autorizada que detecte incluso modificaciones intermedias hechas por administradores. Comparar solo el estado actual con una instantánea no basta; coincidir tras cambios intermedios sigue siendo posible. La interfaz del Bot API para permisos no brinda ese mecanismo, de modo que este cambio elige revisión manual, sin mutaciones automáticas.

Referencias: [ChatPermissions](https://core.telegram.org/bots/api#chatpermissions), [setChatPermissions](https://core.telegram.org/bots/api#setchatpermissions).

Pruebas aisladas: `node --test tests/unit/quietHours.test.js`. Sin llamadas a Telegram ni servicios de producción.
