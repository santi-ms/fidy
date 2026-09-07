-- El libro de premios pasa a ser el libro de BENEFICIOS.
--
-- La primera versión sólo entendía el premio de una tarjeta de sellos, que es
-- el único que se gana un día y se retira otro. Los otros cinco tipos entregan
-- su beneficio en la misma venta —un descuento, un cashback, un consumo del
-- abono— y por eso no quedaba registro de ninguno.
--
-- Eso deja al comercio sin poder contestar la pregunta que más le importa de
-- todas: CUÁNTO REGALÓ. Un local de descuento por nivel puede estar dando 15%
-- a media clientela sin que ningún número se lo diga.
--
--   kind      — qué clase de beneficio fue. El premio de sellos sigue siendo
--               'premio'; los demás se distinguen porque se leen distinto en
--               una lista y porque no todos tienen un valor en pesos.
--   value_ars — cuánto le costó al comercio. Es el número de la pregunta de
--               arriba. Null en los que no se pueden valuar: el premio de
--               sellos es "un café" y ponerle un precio sería inventarlo.
--
-- `status` sigue existiendo y sigue significando lo mismo, pero para casi todos
-- nace en 'delivered': el descuento se aplicó en la caja, no queda esperando.

alter table rewards add column if not exists kind text not null default 'premio';
alter table rewards add column if not exists value_ars numeric(14,2);

do $mig$
begin
  if not exists (select 1 from pg_constraint where conname = 'rewards_kind_check') then
    alter table rewards add constraint rewards_kind_check
      check (kind in ('premio','puntos','cashback','descuento','consumo','giftcard'));
  end if;
end
$mig$;

-- Cuánto se regaló en un período, que es la consulta del panel.
create index if not exists rewards_valor_idx
  on rewards(business_id, earned_at desc);

-- Cuántos puntos cuesta el premio en un programa de puntos.
--
-- Faltaba, y con él faltaba el canje entero: el cliente acumulaba puntos para
-- siempre y no había ninguna forma de gastarlos. El texto del premio decía "un
-- postre con 50 puntos" y ese 50 no existía en ningún lado, así que el sistema
-- no podía saber cuándo alguien llegaba.
alter table programs add column if not exists points_required numeric(14,2);
