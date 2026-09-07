-- Alta autoservicio.
--
-- Dos columnas nuevas en comercios, las dos para el mismo problema: saber de
-- dónde salió cada alta.
--
--   self_signup — si el dueño se cargó solo desde /registro o lo cargó Santi
--     desde el panel de agencia. En el panel los que llegaron solos se
--     muestran aparte: son los únicos que nadie miró antes de que existieran,
--     y cada uno creó una clase en Google Wallet que no se puede borrar.
--
--   signup_ip — para el tope por IP. Sin esto, el formulario público se puede
--     scriptear: cincuenta altas de madrugada son cincuenta clases permanentes
--     en una cuenta que Google está revisando.
--
-- `if not exists` en las dos porque `scripts/db-apply.ts` reaplica todas las
-- migraciones en cada corrida.

alter table businesses add column if not exists self_signup boolean not null default false;
alter table businesses add column if not exists signup_ip text;

-- El tope por IP cuenta las altas de las últimas 24 horas. Sin índice eso es
-- un scan de la tabla entera en cada envío del formulario.
create index if not exists businesses_signup_ip_idx
  on businesses(signup_ip, created_at desc)
  where signup_ip is not null;
