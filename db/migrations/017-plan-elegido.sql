-- ============================================================================
--  Qué plan eligió el comercio al ir a pagar
-- ============================================================================
--
--  `businesses.plan` decide el tope de tarjetas: 'free' corta en diez,
--  'mensual' y 'anual' no cortan. Hasta ahora nadie lo escribía nunca salvo el
--  alta, que lo pone en 'free'. Ni el webhook de Mercado Pago: actualiza
--  mp_status y paid_until, pero no el plan. O sea que un comercio podía pagar,
--  quedar con la suscripción autorizada, y seguir sin poder sumar el cliente
--  número once.
--
--  Para que el webhook pueda arreglarlo tiene que saber QUÉ plan se pagó, y esa
--  información sólo la tiene la pantalla de pago en el momento de crear la
--  suscripción: lo que vuelve de Mercado Pago no dice si era mensual o anual.
--  Se anota acá al crearla, y el webhook la aplica cuando el pago se autoriza.
--
--  Se anota la INTENCIÓN, no el plan: mientras la suscripción no esté
--  autorizada, el comercio sigue en 'free'. Elegir el plan en la pantalla no es
--  haber pagado.

alter table businesses add column if not exists mp_plan_elegido text
  check (mp_plan_elegido in ('mensual','anual'));
