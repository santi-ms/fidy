/**
 * El libro de premios.
 *
 * Un premio se gana en un momento y se entrega en otro, y entre los dos puede
 * pasar una semana. Todo lo de acá existe para que esos dos hechos sean dos
 * filas con dos fechas, y no un contador que sube.
 */

import { sql } from "./db";

export type EstadoPremio = "pending" | "delivered" | "cancelled";

/**
 * Qué clase de beneficio fue.
 *
 * `premio` es el único que se gana un día y se retira otro. Los otros cinco se
 * entregan en la misma venta, así que nacen entregados: lo que se guarda de
 * ellos no es "hay algo pendiente" sino "esto se regaló, y costó tanto".
 */
export type TipoBeneficio =
  | "premio"
  | "puntos"
  | "cashback"
  | "descuento"
  | "consumo"
  | "giftcard";

/** Cómo se lee cada uno en una lista. */
export const NOMBRE_BENEFICIO: Record<TipoBeneficio, string> = {
  premio: "Premio de la tarjeta",
  puntos: "Canje de puntos",
  cashback: "Usó su cashback",
  descuento: "Descuento por nivel",
  consumo: "Consumo del abono",
  giftcard: "Gastó de su gift card",
};

export interface Premio {
  id: string;
  reward_text: string;
  kind: TipoBeneficio;
  /** Cuánto le costó al comercio. Null en los que no se pueden valuar. */
  value_ars: number | null;
  status: EstadoPremio;
  earned_at: string;
  delivered_at: string | null;
  source: string;
  cliente: string;
  serial: string;
  entregado_por: string | null;
}

/**
 * Anota los premios que una tarjeta acaba de ganar.
 *
 * `cuantos` puede ser más de uno: una tarjeta con 24 sellos en un programa de
 * 10 gana dos de una. Se guarda una fila por premio y no una con cantidad,
 * porque cada uno se entrega por separado y en un día distinto.
 */
export async function anotarPremios(input: {
  businessId: string;
  programId: string;
  cardId: string;
  rewardText: string;
  cuantos: number;
  source?: "scan" | "ajuste" | "manual";
  note?: string;
  kind?: TipoBeneficio;
  /** Nace entregado. Los que se usan en la misma venta no quedan esperando. */
  yaEntregado?: boolean;
  valorArs?: number | null;
}): Promise<void> {
  if (input.cuantos < 1) return;

  const entregado = input.yaEntregado ?? false;

  await sql()`
    insert into rewards
      (business_id, program_id, card_id, reward_text, source, note, kind,
       value_ars, status, delivered_at)
    select ${input.businessId}::uuid, ${input.programId}::uuid, ${input.cardId}::uuid,
           ${input.rewardText}, ${input.source ?? "scan"}, ${input.note ?? null},
           ${input.kind ?? "premio"}, ${input.valorArs ?? null},
           ${entregado ? "delivered" : "pending"},
           case when ${entregado}::boolean then now() else null end
      from generate_series(1, ${input.cuantos})
  `;
}

/** Cuántos premios sin entregar tiene una tarjeta. Es la pregunta del mostrador. */
export async function premiosPendientes(cardId: string): Promise<number> {
  const filas = (await sql()`
    select count(*)::int as n from rewards
     where card_id = ${cardId} and status = 'pending'
  `) as Array<{ n: number }>;
  return filas[0]?.n ?? 0;
}

/**
 * Entrega el premio más viejo que tenga pendiente esa tarjeta.
 *
 * El más viejo y no cualquiera: si alguien juntó dos, el primero que ganó es el
 * primero que se lleva. Y de a uno, porque se entregan de a uno.
 *
 * Devuelve el premio entregado, o null si no había ninguno. Ese null es
 * importante: es la respuesta a "este cliente dice que tiene un premio" cuando
 * ya se lo llevó.
 */
export async function entregarPremio(
  cardId: string,
  staffId: string | null
): Promise<{ id: string; reward_text: string } | null> {
  const filas = (await sql()`
    update rewards
       set status = 'delivered', delivered_at = now(), delivered_by = ${staffId}
     where id = (
       select id from rewards
        where card_id = ${cardId} and status = 'pending'
        order by earned_at
        limit 1
     )
     returning id, reward_text
  `) as Array<{ id: string; reward_text: string }>;
  return filas[0] ?? null;
}

/** Los premios del comercio, para el panel. */
export async function premiosDelComercio(
  businessId: string,
  estado: EstadoPremio,
  limite = 50
): Promise<Premio[]> {
  return (await sql()`
    select r.id, r.reward_text, r.status, r.earned_at, r.delivered_at, r.source,
           r.kind, r.value_ars::float8 as value_ars,
           cu.name as cliente,
           c.serial as serial,
           s.name  as entregado_por
      from rewards r
      join cards c      on c.id  = r.card_id
      join customers cu on cu.id = c.customer_id
      left join staff s on s.id  = r.delivered_by
     where r.business_id = ${businessId} and r.status = ${estado}
     order by case when r.status = 'pending' then r.earned_at end asc,
              r.delivered_at desc nulls last
     limit ${limite}
  `) as Premio[];
}

export interface ResumenPremios {
  pendientes: number;
  entregados: number;
  /** Cuánto se regaló en los últimos 30 días, en pesos. */
  regalado30: number;
  /** Días promedio entre ganarlo y retirarlo. Null si todavía no hay ninguno. */
  demoraDias: number | null;
  /** Premios contados antes de que existiera este registro. */
  historicos: number;
}

/**
 * Los números de la cabecera.
 *
 * `historicos` sale de `cards.redeemed_count` menos lo que ya está en el libro:
 * son los premios que se otorgaron antes de que esto existiera. Se muestran
 * aparte y dichos como lo que son. Meterlos adentro del total como si tuvieran
 * fecha sería inventar historia.
 */
export async function resumenPremios(
  businessId: string,
  programId: string
): Promise<ResumenPremios> {
  const [fila] = (await sql()`
    select
      (select count(*)::int from rewards
        where business_id = ${businessId} and status = 'pending')      as pendientes,
      (select count(*)::int from rewards
        where business_id = ${businessId} and status = 'delivered')    as entregados,
      (select count(*)::int from rewards
        where business_id = ${businessId} and kind = 'premio')         as en_libro,
      (select round(avg(extract(epoch from (delivered_at - earned_at)) / 86400)::numeric, 1)::float8
         from rewards
        where business_id = ${businessId} and status = 'delivered'
          and kind = 'premio')                                         as demora,
      -- La pregunta que ningún panel contestaba: cuánto regaló este mes.
      (select coalesce(sum(value_ars), 0)::float8 from rewards
        where business_id = ${businessId}
          and earned_at >= now() - interval '30 days')                 as regalado,
      (select coalesce(sum(redeemed_count), 0)::int from cards
        where program_id = ${programId})                               as acumulado
  `) as Array<{
    pendientes: number;
    entregados: number;
    en_libro: number;
    demora: number | null;
    regalado: number;
    acumulado: number;
  }>;

  return {
    pendientes: fila?.pendientes ?? 0,
    entregados: fila?.entregados ?? 0,
    regalado30: fila?.regalado ?? 0,
    demoraDias: fila?.demora ?? null,
    historicos: Math.max(0, (fila?.acumulado ?? 0) - (fila?.en_libro ?? 0)),
  };
}
