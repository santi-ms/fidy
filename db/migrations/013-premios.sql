-- El libro de premios.
--
-- Hasta acá el premio no existía como cosa: `cards.redeemed_count` era un
-- contador que subía adentro del mismo sellado que completaba la tarjeta. Con
-- eso alcanzaba para decir "ganaste", y no alcanzaba para nada más.
--
-- Lo que faltaba es lo que pasa DESPUÉS. El cliente completa la tarjeta un
-- martes, vuelve el sábado a buscar su café, y el comercio no tiene forma de
-- saber si ya se lo dio. La única respuesta posible era la memoria del que
-- estaba atendiendo, y con dos personas en el mostrador eso no es una
-- respuesta.
--
-- Tres decisiones que quedan escritas en la forma de la tabla:
--
--   · `reward_text` se guarda copiado y no se lee del programa. El comercio
--     puede cambiar el premio cuando quiera —lo hace desde su panel— y un
--     premio ganado en marzo se ganó por lo que decía en marzo. Sin la copia,
--     cambiar "un café" por "una medialuna" reescribiría el pasado.
--   · `status` empieza en 'pending' y el paso a 'delivered' lo da una persona
--     en el mostrador, no el sistema. Ganar y recibir son dos hechos distintos
--     y con fechas distintas, y confundirlos es justo el problema que esto
--     resuelve.
--   · `earned_at` y `delivered_at` separados, porque la diferencia entre los
--     dos es un dato del negocio: si pasan tres semanas de promedio, el premio
--     no está trayendo a nadie de vuelta.
--
-- El registro arranca desde hoy. Los premios viejos siguen contados en
-- `redeemed_count` y el panel los muestra aparte, dichos como lo que son: un
-- total anterior al registro. Inventarles una fecha sería peor que no tenerla.

create table if not exists rewards (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references businesses(id) on delete cascade,
  program_id    uuid not null references programs(id) on delete cascade,
  card_id       uuid not null references cards(id) on delete cascade,

  -- Copiado del programa en el momento de ganarlo. Ver arriba.
  reward_text   text not null,

  status        text not null default 'pending'
                check (status in ('pending','delivered','cancelled')),

  earned_at     timestamptz not null default now(),
  delivered_at  timestamptz,
  delivered_by  uuid references staff(id) on delete set null,

  -- De dónde salió: del mostrador, o de un cambio de reglas del comercio.
  source        text not null default 'scan'
                check (source in ('scan','ajuste','manual')),

  note          text
);

-- La consulta de todos los días: "¿quién tiene un premio sin retirar?".
create index if not exists rewards_pendientes_idx
  on rewards(business_id, status, earned_at desc);

-- La del mostrador, con el cliente enfrente: "¿esta tarjeta tiene algo?".
create index if not exists rewards_card_idx
  on rewards(card_id, status);
