# Incidencias (PWA)

Registro de incidencias y su resolución. Funciona sin servidor (datos en el dispositivo) y,
opcionalmente, en modo multiusuario con Supabase.

## Modo local (por defecto)
Abre la app y úsala. Datos en IndexedDB. Haz copias JSON desde Ajustes.

## Modo multiusuario (opcional)
1. Crea un proyecto en https://supabase.com (plan gratuito).
2. SQL Editor -> New query -> pega `schema.sql` -> Run.
3. Authentication -> Sign In / Providers -> desactiva "Allow new users to sign up".
4. Authentication -> Users -> Add user: crea tu usuario (el primero será ADMIN) y los demás.
5. Project Settings -> API: copia la "Project URL" y la clave "anon public".
6. En la app: Ajustes -> Modo multiusuario -> pega URL y clave -> Activar.
   Inicia sesión con tu correo y contraseña. Tus datos locales no se pierden:
   Ajustes te ofrece "Subir al servidor".

Si ya tenías el proyecto creado y actualizas la app, vuelve a ejecutar `schema.sql` (es repetible): añade la tabla
`docs_equipo` para la documentación de equipos del contenedor de documentos.

Roles: ADMIN (todo, usuarios y configuración), USUARIO (crear y editar), VISOR (solo lectura).
Nunca uses la clave `service_role` en la app.

## Informe automático por email (opcional, requiere Supabase)
La app puede prepararte el informe a mano (Ajustes -> Informe periódico). Para que se envíe
solo cada semana/mes, aunque nadie abra la app:
1. Crea una cuenta gratis en https://resend.com y genera una API key (Resend -> API Keys).
   Sin dominio propio solo puede enviar a tu propio correo de Resend; para otros destinatarios
   verifica un dominio en Resend y pon `INFORME_FROM` con una dirección de ese dominio.
2. Instala la CLI de Supabase y, en la carpeta de esta app:
   `supabase login`
   `supabase link --project-ref <REF>`
   `supabase secrets set RESEND_API_KEY=re_xxx INFORME_SECRET=<una-clave-larga-inventada>`
   `supabase secrets set INFORME_FROM="Incidencias <informes@tudominio.com>"`   (opcional)
   `supabase functions deploy informe --no-verify-jwt`
3. Prueba sin enviar:
   `curl -H "x-informe-secret: <clave>" "https://<REF>.supabase.co/functions/v1/informe?prueba=1&forzar=1"`
   y para enviar uno real ahora: el mismo comando con `?forzar=1`.
4. Programa el envío: SQL Editor -> pega `informe_cron.sql` (cambia <REF>, <SECRETO>, <ANON>) -> Run.
5. En la app (administrador): Ajustes -> Informe periódico -> frecuencia, destinatarios y marca
   «Envío automático desde el servidor» -> Guardar.
La función lee las incidencias con la clave de servicio que Supabase le da; esa clave nunca sale del servidor.
Si cambias `informe.js`, copia el archivo también a `supabase/functions/informe/informe.js` y vuelve a desplegar.
