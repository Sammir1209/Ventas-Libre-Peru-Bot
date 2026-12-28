# Identidad visual del bot

Los dos PNG de 1024 × 1024 están incluidos en `src/assets/branding/`: Año Nuevo 2027 e identidad clásica. Solo la identidad visual del grupo actual o del bot que recibe el comando puede modificarse; nada se aplica al iniciar.

## Uso de /logo o /identidad

- **Grupo o supergrupo:** un administrador con permiso de Telegram para cambiar la información del grupo escribe `/logo` en ese grupo. El bot también debe ser administrador con ese permiso. No se aceptan IDs de grupos externos ni comandos masivos.
- **Foto de perfil del bot:** un propietario autorizado escribe `/logo` en el chat privado con el bot. Configura `OWNER_IDS` como arreglo JSON de los IDs numéricos de propietarios para el bot principal; en un subbot se usan exclusivamente sus `owner_ids`. No hay propietarios por defecto en este módulo.
- Elige Año Nuevo o identidad clásica. El bot muestra la imagen real y el destino; pulsa **Confirmar cambio** o **Cancelar**.
- La confirmación es única, se verifica de nuevo la autorización de Telegram y expira a los cinco minutos. Si reinicias el bot, vuelve a abrir /logo. No se reutilizan confirmaciones ni se cambia nada solo al mostrar la vista previa.
- Si Telegram no confirma la actualización, revisa el perfil antes de volver a intentarlo. Si el método de cambio de foto del bot no está disponible, usa BotFather → `/setuserpic`. La foto normal puede recuperarse seleccionando Identidad clásica.

La versión bloqueada de grammY en `package-lock.json` (1.45.1) expone `setChatPhoto` y `setMyProfilePhoto`. No se necesita un token adicional ni otro bot.

## Pruebas sin Telegram

`node --test tests/branding.test.js`

El conjunto usa el middleware real de grammY y respuestas sintéticas de la API; no inicia polling ni conecta con Telegram. La comprobación visual de la foto en la aplicación Telegram debe hacerse con una cuenta propietaria o administradora autorizada en un grupo propio de pruebas, usando el procedimiento de confirmación. El código no realiza ese cambio automáticamente.
