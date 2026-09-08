-- ============================================================================
--  Login del panel: mail y contraseña
-- ============================================================================
--
--  Hasta ahora el panel se abría con un link que llevaba el token adentro, sin
--  contraseña. Eso convierte al link en la llave: el dueño se lo reenvía a un
--  empleado por WhatsApp para que mire algo, y ese empleado queda con acceso
--  permanente a cambiar el programa y a bajarse el CSV con los teléfonos de
--  todos los clientes. Son datos personales de terceros: la Ley 25.326 los
--  pone en cabeza del comercio, y de rebote en la nuestra.
--
--  El link no se rompe. Pasa a ser de un solo uso: sirve para crear el acceso
--  la primera vez, y desde que hay contraseña deja de alcanzar y manda a
--  entrar. Así los links que ya se mandaron por WhatsApp siguen sirviendo, que
--  es la única forma de migrar comercios que ya están andando.
--
--  Las contraseñas se guardan con scrypt, que viene en Node y no necesita
--  dependencia nueva. Los tokens de sesión y de recuperación se guardan
--  hasheados: si alguna vez se filtra una copia de la base, sirve para leer,
--  no para entrar como otro.

-- --- La contraseña, sobre el comercio ---------------------------------------

alter table businesses add column if not exists password_hash    text;
alter table businesses add column if not exists password_set_at  timestamptz;

-- El mail es el usuario. Único entre los que lo tienen; los comercios que
-- todavía no crearon su acceso lo tienen en null y no molestan.
create unique index if not exists businesses_email_unico
  on businesses (email) where email is not null;

-- Freno a la fuerza bruta. Se cuenta por comercio y no por IP a propósito: una
-- IP argentina detrás de CGNAT puede ser un barrio entero, y bloquearla dejaría
-- afuera a comercios que no hicieron nada.
alter table businesses add column if not exists login_fallidos   int not null default 0;
alter table businesses add column if not exists login_bloqueado_hasta timestamptz;

-- --- Sesiones ---------------------------------------------------------------

create table if not exists panel_sessions (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses(id) on delete cascade,

  -- sha256 del token que viaja en la cookie, nunca el token.
  token_hash   text unique not null,

  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at   timestamptz not null,

  -- Para que el dueño pueda mirar desde dónde entró y cerrar lo que no
  -- reconozca. Se guarda recortado: no queremos una huella del navegador.
  user_agent   text
);

create index if not exists panel_sessions_business_idx on panel_sessions(business_id);
create index if not exists panel_sessions_expira_idx   on panel_sessions(expires_at);

-- --- Recuperación de contraseña ---------------------------------------------

create table if not exists panel_resets (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses(id) on delete cascade,
  token_hash   text unique not null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  used_at      timestamptz
);

create index if not exists panel_resets_business_idx on panel_resets(business_id);
