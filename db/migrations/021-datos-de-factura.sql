-- ============================================================================
--  Lo que hace falta para facturarle al comercio
-- ============================================================================
--
--  La portada promete factura A o B, a nombre del CUIT del comercio, todos los
--  meses. La pantalla de pago pedía sólo el correo con el que entra a Mercado
--  Pago, y `cuit` y `legal_name` existían en la tabla desde el primer día sin
--  que ninguna pantalla los escribiera. Cobrar sin esos datos es prometer una
--  factura que después hay que salir a pedir por WhatsApp, uno por uno.
--
--  Faltan dos columnas: la condición frente al IVA, que decide si la factura es
--  A o B, y el correo al que va la factura, que no tiene por qué ser el del
--  login del panel ni el de Mercado Pago.

alter table businesses
  add column if not exists iva_condicion text
    check (iva_condicion in ('responsable_inscripto', 'monotributista', 'consumidor_final')),
  add column if not exists factura_email text;
