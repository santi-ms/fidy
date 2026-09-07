-- El logo del comercio.
--
-- Mismo criterio que la foto: los bytes en la base, la versión en la
-- dirección. Ver `db/migrations/009-foto.sql` para el porqué de las dos cosas.
--
-- La columna que no es obvia es `logo_fondo`.
--
-- Google recorta el logo EN CÍRCULO y lo apoya sobre un fondo que elegimos
-- nosotros. Un logo negro sobre fondo transparente —lo más común— necesita
-- fondo claro. Un logo blanco sobre transparente —lo normal en marcas
-- oscuras— necesita fondo oscuro, y sobre blanco desaparece del todo: el
-- comercio ve un círculo vacío y no entiende qué pasó.
--
-- El sistema lo adivina midiendo la luminancia de los píxeles opacos, y acierta
-- casi siempre. `logo_fondo` existe para el "casi": guarda 'auto', 'claro' u
-- 'oscuro' cuando el dueño lo corrige a mano. Adivinar bien el 90% de las veces
-- y no dejar arreglar el 10% restante es peor que no adivinar.

alter table businesses add column if not exists logo_blob bytea;
alter table businesses add column if not exists logo_mime text;
alter table businesses add column if not exists logo_version integer not null default 0;
alter table businesses add column if not exists logo_fondo text not null default 'auto'
  check (logo_fondo in ('auto', 'claro', 'oscuro'));
