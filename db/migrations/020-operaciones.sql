-- ============================================================================
--  Cada venta lleva el número de operación con que la mandó el escáner
-- ============================================================================
--
--  El escáner corre en el celular del empleado, con el wifi del local. La
--  conexión se corta DESPUÉS de que el servidor registró la venta pero antes de
--  que la respuesta llegue al teléfono, la pantalla dice "Sin conexión. Probá
--  de nuevo", el empleado prueba de nuevo, y la misma compra se registra dos
--  veces. En sellos el antifraude lo frena (mínimo entre sellos). En puntos,
--  cashback y descuento acredita el doble; en gift card descuenta el doble, y
--  eso es plata del cliente que se va sin que nadie apriete nada raro.
--
--  Ahora el escáner le pone un número a cada intento de venta, el mismo número
--  si reintenta, y el servidor lo guarda con el movimiento. Un pedido que trae
--  un número que ya está anotado contesta "esta venta ya estaba registrada" y
--  no toca nada.
--
--  Es opcional: los escáneres viejos y los pedidos a mano no lo mandan y siguen
--  funcionando igual que antes. El índice es parcial por eso mismo: los nulos
--  no chocan entre sí.

alter table transactions add column if not exists operacion text;

create unique index if not exists transactions_operacion_idx
  on transactions(card_id, operacion)
  where operacion is not null;
