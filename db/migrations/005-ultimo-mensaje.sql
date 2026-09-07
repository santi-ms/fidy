-- ============================================================================
--  El texto del último movimiento, guardado en la tarjeta.
-- ============================================================================
--
--  Apple muestra el aviso comparando valores de campos entre la versión vieja
--  del pase y la nueva, y cuando cambian DOS campos con mensaje a la vez
--  colapsa a un texto genérico del sistema ("La tarjeta de tienda cambió").
--
--  La única forma de controlar lo que lee el cliente es dejar un solo campo
--  con mensaje, y que su valor YA SEA la frase completa. Para eso el servidor
--  necesita recordar qué pasó en el último movimiento, porque el pase se
--  genera después, cuando el iPhone viene a buscarlo.
--
--  De paso, esto es lo que hace que las campañas automáticas se vean en
--  iPhone: antes despertaban el teléfono sin cambiar ningún campo, así que no
--  mostraban nada.

alter table cards
  add column if not exists last_message text;

comment on column cards.last_message is
  'Frase del último movimiento o campaña. Es el valor del único campo del pase de Apple que lleva changeMessage.';
