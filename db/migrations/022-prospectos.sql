-- ============================================================================
--  Prospectos: a quién salir a vender, y quién ya lo contactó
-- ============================================================================
--
--  La lista de comercios relevados de Google Maps (Posadas, cuatro rubros) y
--  los usuarios de Instagram que siguen a páginas parecidas a Fidy vivían en
--  CSV sueltos y en una página con estado por navegador. Con dos personas
--  saliendo a vender a la vez, "por navegador" quiere decir que el socio no ve
--  a quién ya le escribió Santi y le escribe de nuevo. Acá vive el estado
--  compartido; la pantalla está en /admin/prospectos.
--
--  `clave` es lo que identifica al prospecto dentro de su fuente: el teléfono
--  en Maps, el usuario en Instagram. Sirve para que subir el mismo CSV dos
--  veces no duplique nada ni pise el estado de los que ya se contactaron.
--
--  `pais_pista` es una ADIVINANZA sacada del nombre de usuario (".mx", "pty",
--  "medellin"...), para poder mirar primero los que parecen argentinos. No es
--  un dato: es una pista, y la columna se llama así a propósito.

create table if not exists prospectos (
  id              uuid primary key default gen_random_uuid(),
  fuente          text not null check (fuente in ('maps', 'instagram')),
  clave           text not null,
  nombre          text not null,
  telefono        text,            -- como vino, para leerlo
  whatsapp        text,            -- sólo dígitos, listo para wa.me
  instagram       text,            -- usuario, sin @
  rubro           text,
  ciudad          text,
  pais_pista      text,
  estado          text not null default 'nuevo'
                  check (estado in ('nuevo', 'contactado', 'interesado', 'descartado', 'cliente')),
  notas           text,
  contactado_por  text,            -- nombre del usuario de agencia que lo marcó
  contactado_at   timestamptz,
  created_at      timestamptz not null default now(),
  unique (fuente, clave)
);

create index if not exists prospectos_estado_idx on prospectos(estado);
