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

Roles: ADMIN (todo, usuarios y configuración), USUARIO (crear y editar), VISOR (solo lectura).
Nunca uses la clave `service_role` en la app.
