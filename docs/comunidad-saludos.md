# Ajustes de bienvenida, despedida y normas
## Despliegue de prueba
- Utilizar un grupo controlado, registrado por el bot, con un administrador humano autorizado y permisos del bot verificados. Solo el administrador real del grupo puede alterar estos ajustes; se guardan con clave explícita de grupo y tenant.
- Los modos de bienvenida son «solo ingresos verificados» (comportamiento previo), «todos los ingresos» y «desactivada». Un saludo personalizado nunca sustituye el aviso de seguridad de una verificación pendiente.
- La despedida voluntaria está desactivada inicialmente. Si se activa, se muestra solamente al recibir un mensaje de servicio de salida del propio integrante, no en expulsiones ni en eventos de bots.
- La auto-eliminación opcional afecta únicamente el saludo enviado por el bot (30 s, 60 s, 300 s o nunca), no el aviso de verificación ni otros mensajes.
- El reto de bienvenida es opcional, accesible mediante texto y tres botones, sin sanciones ni condiciones de acceso, sin rastreo y sin unirse a grupos. Expira en dos minutos o al retirar el saludo. No se presenta como un CAPTCHA robusto ni demuestra identidad humana; no bloquea Telegram ni modifica permisos.
- El bloqueo contra mensajes duplicados y el reto usan memoria de una instancia; después de reiniciar, los botones de retos anteriores expiran y los temporizadores pendientes de auto-eliminación no se reanudan. No se usan otros usuarios, mensajes ni telemetría de contenidos.
- Las normas personalizadas antiguas se muestran como texto literal, para no interpretar HTML arbitrario. El nuevo campo las separa por tenant y grupo; sin texto personalizado se utilizan normas generales de convivencia.
## Comandos
- `/bienvenida on|off|verificada`; `/bienvenida texto Hola {name}, bienvenido a {group}.`; `/bienvenida reto on/off`; `/bienvenida borrar 0/30/60/300`.
- `/despedida on/off`; `/despedida texto Hasta pronto, {name}.`.
- `/rules` consulta; `/setrules TEXTO` o responder a un mensaje de reglas; `/clearreglas` restablece las normas generales.
- En el panel de administración, Comunidad > Bienvenida ofrece estos ajustes y la vista previa. No altera la membresía obligatoria ni los permisos de Telegram.
Se necesita validar en Telegram y con la persistencia real antes de sustituir un moderador en producción. Los filtros ordinarios, el antiflood y el modo nocturno quedan fuera de esta entrega: probarlos en un grupo aislado, desactivar reglas no deseadas y revisar permisos existentes; no ejecutar restricciones masivas ni restablecer permisos generales a valores fijos.
