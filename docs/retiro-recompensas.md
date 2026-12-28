# Retiro del módulo de trivias y claves

Esta versión quita tanto del bot principal como de los sub-bots los disparadores, comandos, temporizadores, pantallas, convertidor de cookies y entrega de recompensas de cuentas. También elimina la carga automática del inventario de código y deja de crear o consultar sus tablas.

## Despliegue seguro

1. Probar con un bot y una base de datos de pruebas, sin usuarios ni inventario reales.
2. Parar las instancias antiguas y desplegar ambas entradas actualizadas; no dejar procesos anteriores activos.
3. Verificar que no se emitan preguntas ni premios y retirar mensajes fijados antiguos desde las herramientas de administración autorizadas.
4. Revocar o rotar las credenciales y sesiones expuestas y revisar el historial del repositorio, copias y registros de forma privada. Eliminar un archivo del árbol actual no lo elimina del historial de Git.
5. Las tablas antiguas de datos de trivia y recompensas no se borran ni se migran automáticamente. El administrador de datos debe evaluar la retención legal, limitar su acceso y acordar una eliminación segura, incluida la de copias autorizadas, antes de ejecutar cualquier acción destructiva. No volver a importar su contenido.

El panel ahora organiza opciones de comunidad, protección y configuración; solo muestra comunidades autorizadas y evita que botones antiguos realicen acciones retiradas. Las claves administrativas dejan de tener valores predeterminados en el navegador o servidor. Antes de desplegar, configurar ADMIN_KEY con un valor nuevo y revocar los valores anteriormente expuestos. No se han modificado los datos de producción. Los propietarios y comunidades requeridas deben estar definidos expresamente en OWNER_IDS y CHANNELS_TO_VERIFY o en la configuración autorizada del grupo; no se conceden privilegios a identificadores públicos por defecto.

## Avisos de seguridad
Se desactivaron los avisos antiguos que sugerían ocultar términos para evitar la moderación de la plataforma o remitían operaciones de alto riesgo a intermediación. Se conserva la moderación ordinaria de la comunidad, y la bienvenida recomienda respetar las reglas de convivencia. No se modificó el funcionamiento de los servicios de intermediación ni se activó la entrega de recompensas.
