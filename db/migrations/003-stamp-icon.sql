-- ============================================================================
--  Ícono de los sellos
-- ============================================================================
--
--  Cada comercio elige con qué se dibuja su sello: una taza para un café, una
--  pata para un petshop, una estrella para todo lo demás. Antes el ícono venía
--  por parámetro suelto en la URL de la imagen y nunca se guardaba, así que
--  todas las tarjetas salían con círculos lisos.
--
--  Ojo con el caché: la dirección de la grilla tiene que incluir el ícono,
--  igual que incluye la cantidad de sellos. Google guarda las imágenes por
--  dirección, así que si cambiás el ícono sin cambiar la URL, los clientes
--  siguen viendo el anterior durante días.

alter table programs
  add column if not exists stamp_icon text not null default 'circle'
  check (stamp_icon in ('circle','coffee','star','heart','check','paw'));
