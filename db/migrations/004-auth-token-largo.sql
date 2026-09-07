-- ============================================================================
--  El token del pase de Apple no puede tener menos de 16 caracteres.
-- ============================================================================
--
--  Apple rechaza cualquier .pkpass cuyo authenticationToken sea más corto, y
--  el error que devuelve no menciona el largo: dice que falta el tipo de pase.
--  La restricción lo vuelve imposible de reintroducir por una carga manual.

update cards
   set auth_token = encode(gen_random_bytes(24), 'hex')
 where length(auth_token) < 16;

alter table cards
  drop constraint if exists cards_auth_token_largo;

alter table cards
  add constraint cards_auth_token_largo check (length(auth_token) >= 16);
