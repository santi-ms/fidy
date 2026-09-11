/**
 * El aviso que el comercio manda cuando él quiere.
 *
 * Hasta ahora los avisos los decidía el reloj: el cron pasa una vez por día y
 * manda las campañas automáticas. Eso cubre lo previsible —el cumpleaños, el
 * que hace un mes no viene— y deja afuera lo que de verdad pide un comercio: es
 * martes, está vacío, y quiere avisar algo hoy.
 *
 * Lo que NO es: un canal de mensajes libre. La tarjeta en la billetera no es
 * WhatsApp, y el cliente no puede responder ni darse de baja de un aviso de
 * Google Wallet. Por eso hay un tope por día y las audiencias son tres, no un
 * constructor de filtros: cada mensaje de más gasta el cupo de las billeteras y
 * la paciencia de gente que no pidió que le escriban.
 */

import { sql } from "./db";
import type { Aviso } from "./enviar-aviso";

/** A quiénes se les puede mandar. Tres, y a propósito. */
export type Audiencia = "todos" | "dormidos" | "cerca";

export const AUDIENCIAS: Array<{ id: Audiencia; nombre: string; explica: string }> = [
  {
    id: "todos",
    nombre: "Todos mis clientes",
    explica: "Los que tienen la tarjeta activa en el celular.",
  },
  {
    id: "dormidos",
    nombre: "Los que hace rato no vienen",
    explica: "Hace más de 30 días que no pasan por el local.",
  },
  {
    id: "cerca",
    nombre: "Los que están por ganarse el premio",
    explica: "Les falta uno o dos sellos. Sólo en programas de sellos.",
  },
];

/**
 * Cuántos avisos a mano se pueden mandar por día.
 *
 * Uno. Google permite tres notificaciones por tarjeta cada 24 horas y el envío
 * ya reserva una para los avisos de sello, que son los que el cliente espera de
 * verdad. Con ese margen, un segundo aviso el mismo día se llevaría el último
 * lugar disponible y el cliente se quedaría sin ver el sello que acaba de
 * sumar, que es peor que no mandar nada.
 */
export const POR_DIA = 1;

/** Cuántos mandó hoy. */
export async function avisosDeHoy(businessId: string): Promise<number> {
  const filas = (await sql()`
    select count(*)::int as n
      from campaigns
     where business_id = ${businessId}
       and kind = 'manual'
       and last_run_at >= date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires')
  `) as Array<{ n: number }>;
  return filas[0]?.n ?? 0;
}

/**
 * A quiénes les llegaría, sin mandar nada.
 *
 * La usa la pantalla para poder decir "le va a llegar a 34" ANTES de apretar.
 * Es la misma consulta que el envío, para que el número que se promete y el que
 * se cumple no puedan separarse: la primera versión del panel contaba de una
 * forma y mandaba de otra, y prometía doscientos avisos donde llegaban sesenta.
 */
export async function aQuienesLlega(
  businessId: string,
  programId: string,
  audiencia: Audiencia,
  mensaje: string,
  encabezado: string,
): Promise<Aviso[]> {
  const dormidos = audiencia === "dormidos";
  const cerca = audiencia === "cerca";

  return (await sql()`
    select
      c.id     as "cardId",
      c.serial as serial,
      c.google_object_id as "googleObjectId",
      ${mensaje}::text   as message,
      ${encabezado}::text as header,
      'manual'::text     as kind,
      null::uuid as "campaignId"
      from cards c
      join programs p on p.id = c.program_id
     where p.business_id = ${businessId}
       and c.program_id = ${programId}
       and c.status = 'active'
       -- Dormidos: más de 30 días sin venir. Los que nunca vinieron cuentan,
       -- porque se anotaron y no volvieron, que es exactamente el caso.
       and (not ${dormidos} or c.last_visit_at is null
            or c.last_visit_at < now() - interval '30 days')
       -- Cerca del premio: le falta uno o dos. Sin premio configurado no hay
       -- nada que prometer, así que no entra nadie.
       and (not ${cerca} or (
             p.type = 'stamps'
             and p.stamps_required is not null
             and c.stamps >= p.stamps_required - 2
             and c.stamps < p.stamps_required
           ))
     order by c.last_visit_at desc nulls last
     limit 2000
  `) as Aviso[];
}

/**
 * Deja anotado el aviso como una campaña.
 *
 * Se guarda en la misma tabla que las automáticas, con `kind = 'manual'`, por
 * tres razones: el cron ya las excluye de su corrida, cada envío queda con su
 * texto y su fecha para que el comercio pueda ver qué mandó, y las
 * notificaciones enviadas apuntan a una campaña real en vez de a nada.
 */
export async function anotarAviso(
  businessId: string,
  programId: string,
  audiencia: Audiencia,
  mensaje: string,
): Promise<string> {
  const nombre = AUDIENCIAS.find((a) => a.id === audiencia)?.nombre ?? audiencia;
  const filas = (await sql()`
    insert into campaigns
      (business_id, program_id, name, message, kind, active, last_run_at)
    values
      (${businessId}, ${programId}, ${`A mano · ${nombre}`}, ${mensaje},
       'manual', false, now())
    returning id
  `) as Array<{ id: string }>;
  return filas[0].id;
}

/** Suma lo que efectivamente salió, para que el comercio lo vea después. */
export async function anotarEnviados(campaignId: string, cuantos: number): Promise<void> {
  await sql()`
    update campaigns set sent_count = sent_count + ${cuantos} where id = ${campaignId}
  `;
}
