# VLP Staff · Telegram Mini App (prototipo)

**Diseño interactivo aislado, no es una implementación de producción.** Los datos
son ficticios y las métricas no salen de Telegram ni de servicios desplegados.
No hay API, credenciales, conexión, autenticación real, exportaciones, mensajes
reales, acciones masivas, ni cambios en el bot. Todos los cambios viven en
memoria de la página y se pierden al recargar.

## Vista

- Inicio: resumen de ejemplo y actividad agregada.
- Comunidad: estados ficticios de verificación, fichas mínimas con iniciales/nombre, rol y estado, y vista por rol.
- Reportes privados: casos ficticios de categorías generales con filtro por estado; no nombres, envío, publicación ni sanciones.
- Mediaciones: solo métricas agregadas ficticias de orientación/revisión/cierre, sin fondos, transacciones, casos individuales ni acciones. Cualquier uso real lícito requeriría revisión humana.
- Moderación: escenario ficticio individual con opciones conceptuales de advertencia, revisión humana o restablecimiento, motivo general, vista previa y confirmar/cancelar. Solo cambia una etiqueta en memoria, sin destinatario ni sanciones.
- Anuncios: compositor de texto plano o imagen local-únicamente (PNG/JPG/WebP, 5 MB y 4096 px), título, cuerpo o pie de imagen, vista previa y confirmar/cancelar; un único grupo ficticio, sin publicar ni programar nada. /anuncio y /anc son propuestas futuras, aún no activas.
- Asistente IA: habilitación, tono, alcance fijo al invocar y respuesta preescrita; sin modelo, claves, conversaciones o perfiles.
- Protección: presentación de controles y umbrales mock; no moderación.
- Ajustes: indicadores y controles manuales mock de verificación, bienvenida, reglas, despedida y horario silencioso.
- Estado y monitoreo: disponibilidad/despliegue/cola, tasa de fallo ficticias y
  eventos agregados de protección.
- Auditoría: historial sintético, sin identificación personal.
- Comandos: guía segura de ayuda, reglas, verificación, configuración e
  identidad; no ejecuta órdenes.
- Móvil: cinco destinos más «Más» (Moderación, Anuncios, IA, Configuración, Estado, Reportes, Mediaciones, Auditoría y Comandos). Escritorio:
  sidebar agrupado con doce vistas.

## Ejecutar / compilar

```sh
node build.cjs
cd dist
python3 -m http.server 8080 --bind 127.0.0.1
```

También puedes abrir directamente el archivo autoincluido `dist/VLP-Staff-Demo.html` en un navegador, sin servidor ni conexión. Su CSP autoriza solo los hashes exactos del CSS y JS incluidos.

Abre `http://127.0.0.1:8080`. Este servidor local sirve únicamente archivos
estáticos. HTML, CSS y JS no dependen de ningún CDN ni de librerías de terceros.
No incorporar este prototipo al despliegue operativo sin separar las revisiones.
La política CSP bloquea conexiones del cliente.

## Acceso por rol

El selector de rol «Demo» permite evaluar tres vistas, no concede privilegios
reales. Administrador modifica los ajustes sintéticos. Moderador consulta
comunidad, protección, ajustes y estado, pero no auditoría ni cambios.
Solo lectura consulta inicio y comandos. En una implementación real, cada
operación necesitaría autorización de servidor para la identidad individual
de Telegram y la comunidad correspondiente. No usar una clave compartida
ni considerar la vista visual como autorización. El prototipo deliberadamente
no acepta tokens, datos de sesión ni claves.

## Pruebas

```sh
node build.cjs
node tests/preview.test.cjs
```

Las pruebas requieren Playwright y Chromium disponibles localmente
(`CHROMIUM_EXECUTABLE` opcional). No se instalan paquetes ni se usa ningún
servicio externo. Generan capturas locales en `screenshots/`.

Pendiente para producción: revisión de identidad, aislamiento por comunidad,
autorización de servidor y pruebas en un bot y grupo de prueba propios. El
diseño no modifica ni despliega el bot existente.
