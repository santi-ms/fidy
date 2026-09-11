/**
 * Las campañas automáticas, para el panel del comercio.
 *
 * Lo único no obvio de este archivo es `alcanceHoy`: cuánta gente recibiría
 * cada campaña si el cron corriera ahora.
 *
 * Existe porque una campaña sin ese número es un texto en una caja. El dueño no
 * tiene forma de saber si "hace rato que no venís" con 30 días le llega a tres
 * personas o a ciento veinte, y esa diferencia cambia por completo lo que
 * escribiría. Con el número al lado, mover el umbral de 30 a 45 días deja de
 * ser una corazonada.
 *
 * La condición es LA MISMA que usa `src/app/api/cron/campaigns/route.ts`,
 * ventana de no-repetición incluida. Si las dos se separan, el panel promete un
 * número y el cron manda otro, que es peor que no mostrar nada.
 */

import { sql } from "./db";

export interface CampaniaPanel {
  id: string;
  name: string;
  message: string;
  kind: string;
  inactive_days: number | null;
  stamps_left: number | null;
  active: boolean;
  sent_count: number;
  last_run_at: string | null;
  /** A cuántos clientes le tocaría hoy. */
  alcance: number;
}

export async function campaniasDelComercio(businessId: string): Promise<CampaniaPanel[]> {
  return (await sql()`
    select
      cp.id, cp.name, cp.message, cp.kind,
      cp.inactive_days, cp.stamps_left, cp.active,
      -- Contado de los envíos, no de la columna sent_count: la columna la
      -- sumaba el cron con "+ 0" y decía cero desde siempre. Acá está cada
      -- aviso con su resultado, así que el número es el que salió de verdad.
      (
        select count(*)::int from notifications n
         where n.campaign_id = cp.id and n.status = 'sent'
      ) as sent_count,
      cp.last_run_at,
      (
        select count(*)::int
          from cards c
          join programs p on p.id = c.program_id
          join customers cu on cu.id = c.customer_id
         where p.business_id = cp.business_id
           and c.status = 'active'
           and p.active
           and (
             (cp.kind = 'inactive'
               and c.visits >= 2
               and c.last_visit_at is not null
               and c.last_visit_at < now() - (coalesce(cp.inactive_days, 30) || ' days')::interval)
             or (cp.kind = 'near_reward'
               and p.type = 'stamps'
               and c.stamps > 0
               and coalesce(p.stamps_required, 10) - c.stamps <= coalesce(cp.stamps_left, 2))
             or (cp.kind = 'birthday'
               and cu.birthday is not null
               and extract(month from cu.birthday) = extract(month from now())
               and extract(day   from cu.birthday) = extract(day   from now()))
           )
           and not exists (
             select 1 from notifications n
              where n.card_id = c.id
                and n.campaign_id = cp.id
                and n.status = 'sent'
                and n.created_at >= now() - (
                      case cp.kind
                        when 'inactive'    then interval '30 days'
                        when 'near_reward' then interval '7 days'
                        else interval '2 days'
                      end)
           )
      ) as alcance
    from campaigns cp
    where cp.business_id = ${businessId}
      and cp.kind <> 'manual'
    order by
      case cp.kind
        when 'near_reward' then 1
        when 'inactive'    then 2
        when 'birthday'    then 3
        else 4
      end
  `) as CampaniaPanel[];
}
