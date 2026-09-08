-- ============================================================================
--  El freno de intentos pasa a contarse por mail, no por comercio
-- ============================================================================
--
--  La 015 contaba los intentos fallidos en la fila del comercio. El problema no
--  era el conteo sino lo que delataba: al sexto intento, un mail que pertenece
--  a un comercio de Fidy contesta 429 "esperá 15 minutos", y uno que no
--  pertenece a nadie contesta 401 como las cinco veces anteriores. Seis pedidos
--  por dirección, sin costo, y con mails sacados de Instagram o de Google Maps
--  se arma la lista de qué comercios usan Fidy. Es justo lo que el endpoint se
--  tomaba el trabajo de esconder devolviendo siempre el mismo mensaje.
--
--  Contándolo por mail el problema desaparece solo: un mail que no existe se
--  frena igual que uno que sí, así que el 429 deja de decir nada. Y de paso la
--  cantidad de consultas a la base queda idéntica en los dos casos, que era la
--  otra mitad de la misma filtración.
--
--  Se guarda el sha256 del mail y no el mail. Esta tabla junta direcciones que
--  alguien tipeó en una pantalla de login: la mayoría van a ser de gente que se
--  equivocó, y algunas ni siquiera de clientes nuestros. No hay razón para
--  tenerlas en claro.
--
--  Las columnas login_fallidos y login_bloqueado_hasta de businesses quedan sin
--  uso. No se borran acá a propósito: tirar columnas de una tabla viva mientras
--  la versión anterior del código todavía puede estar respondiendo un pedido es
--  como se rompe un deploy. Se limpian más adelante, en frío.

create table if not exists login_intentos (
  -- sha256 del mail normalizado (minúsculas, sin espacios).
  mail_hash        text primary key,
  fallidos         int not null default 0,
  bloqueado_hasta  timestamptz,
  visto_at         timestamptz not null default now()
);

-- Para poder barrer lo viejo sin recorrer la tabla entera.
create index if not exists login_intentos_visto_idx on login_intentos(visto_at);
