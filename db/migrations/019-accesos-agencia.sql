-- ============================================================================
--  Cuentas para entrar al panel de agencia
-- ============================================================================
--
--  Hasta hoy el panel de agencia se abría con `/admin/{ADMIN_TOKEN}`: la
--  dirección ERA la contraseña. Eso trae tres problemas que ya se cobraron uno:
--
--   1. La llave queda en el historial del navegador, en el autocompletado y en
--      cualquier captura de pantalla. El token estuvo escrito en un documento
--      del repositorio y viajó a GitHub; hubo que rotarlo el 7/9/2026.
--   2. Es una sola para los dos socios. Rotarla los deja afuera a ambos, y no
--      hay forma de sacarle el acceso a uno solo.
--   3. No se sabe quién hizo qué. Si aparece un comercio con el plan cambiado,
--      no hay manera de saber cuál de los dos lo tocó.
--
--  Ahora se entra con mail y contraseña. El token sigue funcionando como llave
--  de emergencia y como forma de crear el primer acceso, que si no sería un
--  problema del huevo y la gallina.
--
--  Se reusa `login_intentos` para el freno por fuerza bruta: es la misma tabla
--  que frena el login de los comercios y está indexada por hash del mail, así
--  que no distingue de qué puerta viene. Mejor así: quien prueba mil claves
--  contra las dos puertas se frena una sola vez.

create table if not exists agencia_usuarios (
  id            uuid primary key default gen_random_uuid(),
  -- citext para que no entren dos veces con Mayúsculas distintas.
  email         citext unique not null,
  nombre        text not null,
  -- Null mientras no haya creado su acceso. Sirve para invitar a alguien
  -- creándole el usuario y que él elija la clave la primera vez que entra.
  password_hash text,
  activo        boolean not null default true,
  creado_at     timestamptz not null default now(),
  ultimo_acceso_at timestamptz
);

create table if not exists agencia_sesiones (
  id          uuid primary key default gen_random_uuid(),
  -- sha256 del token. Igual que en el panel del comercio: si se filtra la
  -- tabla, lo que hay adentro no sirve para entrar.
  token_hash  text unique not null,
  usuario_id  uuid not null references agencia_usuarios(id) on delete cascade,
  user_agent  text,
  creada_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at  timestamptz not null
);

create index if not exists agencia_sesiones_usuario_idx on agencia_sesiones(usuario_id);
create index if not exists agencia_sesiones_expira_idx on agencia_sesiones(expires_at);
