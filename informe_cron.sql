-- Programa el informe: cada lunes a las 07:00 UTC (08:00/09:00 en España).
-- Sustituye <REF>, <SECRETO> y <ANON> antes de ejecutar en Supabase -> SQL Editor.
-- <SECRETO> = el mismo valor que pusiste en INFORME_SECRET.  <ANON> = clave "anon public".
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'informe-incidencias',
  '0 7 * * 1',
  $$select net.http_post(
      url     := 'https://<REF>.supabase.co/functions/v1/informe',
      headers := '{"Content-Type":"application/json","x-informe-secret":"<SECRETO>","Authorization":"Bearer <ANON>"}'::jsonb,
      body    := '{}'::jsonb
  )$$
);

-- Para quitarlo:  select cron.unschedule('informe-incidencias');
-- La función decide si toca enviar: semanal = todos los lunes; mensual = solo el primer lunes del mes.
