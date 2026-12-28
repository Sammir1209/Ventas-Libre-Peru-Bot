# Staff Mini App · modo real

La interfaz estática en `src/web/public/staff-app/` es independiente del prototipo `dashboard/staff-preview/`. Se sirve en `/staff-app/` (la ruta sin barra debe redirigir o servir el mismo documento). No activa el modo real en el prototipo.

- Usa el SDK oficial de Telegram Mini Apps para obtener `Telegram.WebApp.initData` en memoria y enviarlo al servidor, sin usar `initDataUnsafe`, contraseñas o claves compartidas.
- Solo llama a `POST /api/staff-app/groups`, `POST /api/staff-app/group` y `POST /api/staff-app/settings` en el mismo origen. La autoridad la comprueba el backend; la interfaz no concede permisos.
- El grupo seleccionado debe existir en la lista autorizada. Se muestran y editan solo bienvenida, despedida y texto de reglas de ese grupo. Cada edición envía campos modificados y el nonce de escritura recibido; no se reutiliza un nonce tras intentar guardarlo.
- Las respuestas expiran. Ante 401 se retiran los datos del grupo y se solicita reabrir la Mini App; 403 retira el grupo; 409 vuelve a consultar sus ajustes; 429 no repite automáticamente la solicitud.
- Desafío y tiempo de eliminación de avisos son estados de solo lectura. Los cambios automáticos del horario de silencio están suspendidos y requieren revisión manual.
- Los indicadores Gemini/Groq muestran **solo** la presencia de configuración que informa el servidor, no una prueba de conexión o funcionalidad. Cuando no llega ese campo, la UI dice «No disponible». Esta interfaz no llama modelos ni muestra credenciales.
- No contiene listas de participantes, perfiles, estadísticas ficticias, solicitudes de pagos, moderación masiva, cambios en permisos del grupo ni acciones auxiliares. No hay telemetría, almacenamiento local o scripts externos adicionales. El SDK oficial es el único script remoto.
- El servidor debe servir la ruta con HTTPS y habilitar el SDK oficial en su CSP (`script-src 'self' https://telegram.org`), conexión solo al mismo origen y respuestas privadas/no almacenables para los endpoints autenticados.

## Verificación de interfaz

Con Playwright para Python y Chromium instalados:

```sh
CHROMIUM_EXECUTABLE=/path/to/chromium python tests/staff-app-ui/browser_test.py
```

El navegador intercepta las solicitudes al SDK y las rutas API, entrega respuestas de prueba únicamente, y bloquea todo otro destino. Las pruebas cubren escritorio, celulares de 390 y 320 px, apertura fuera de Telegram, autorización fallida o expirada, eliminación de grupo no autorizado, guardado parcial, nonce obsoleto, límite de solicitudes, avisos de cambios no guardados y estado informativo de IA con/sin datos. No validan un cliente Telegram o servidor productivo; el acceso real debe probarse por un administrador autorizado tras integrar el backend.

Referencia oficial: [Telegram Mini Apps](https://core.telegram.org/bots/webapps#initializing-mini-apps).
