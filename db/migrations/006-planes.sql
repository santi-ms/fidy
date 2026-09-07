-- Planes.
--
-- Hasta acá todo comercio era igual y el cobro vivía sólo en `plan_price_ars`,
-- que es un número suelto sin semántica: no decía si el comercio estaba
-- probando, pagando por mes o pagando el año.
--
-- El plan gratis tiene un tope de diez tarjetas activas, y ese tope se
-- verifica en el alta. Los comercios que ya existían pasan a 'mensual' y no a
-- 'free': ninguno tiene que despertarse con el alta cortada por una migración.

alter table businesses
  add column if not exists plan text not null default 'free'
    check (plan in ('free', 'mensual', 'anual'));

-- Cuándo empezó a pagar, para poder cobrar el anual y avisar la renovación.
alter table businesses
  add column if not exists plan_started_at timestamptz;

-- OJO con el corte de fecha: no es decorativo.
--
-- scripts/db-apply.ts vuelve a correr TODOS los archivos de db/migrations en
-- cada ejecución; no hay registro de cuáles ya se aplicaron. Sin esta última
-- línea, cada `npm run db:apply` encontraría a los comercios del plan gratis
-- —que se dan de alta en estado 'trial'— y los pasaría a 'mensual', o sea que
-- les sacaría el tope de diez tarjetas sin que nadie se entere.
--
-- Esta migración existe para una sola cosa: los comercios que ya estaban el día
-- que se inventaron los planes. Ese día quedó congelado acá.
update businesses
   set plan = 'mensual',
       plan_started_at = coalesce(plan_started_at, created_at)
 where plan = 'free'
   and status in ('trial', 'active')
   and created_at < timestamptz '2026-09-05';

create index if not exists businesses_plan_idx on businesses(plan);
