/**
 * Deshacer la última carga de una tarjeta.
 *
 * La escena: el cliente compró un café, el empleado apretó dos veces. O le
 * cargó a la tarjeta equivocada. El cliente está parado adelante y hasta ahora
 * no había ninguna forma de arreglarlo: ni el comercio ni nosotros.
 *
 * Tres decisiones que sostienen todo lo demás:
 *
 * · **No se borra nada.** Deshacer agrega un movimiento que compensa, con el
 *   signo al revés. El historial sigue mostrando que se cargó y que se dio
 *   marcha atrás, que es lo que hay que poder mirar cuando el cliente reclama
 *   la semana que viene. Además encaja con la regla que ya tenía el proyecto:
 *   la suma de todos los movimientos de una tarjeta da exactamente su saldo.
 *
 * · **Se deshace la OPERACIÓN, no la fila.** Un escaneo puede escribir dos
 *   movimientos: el sello y, si con ese sello se completó la tarjeta, el canje.
 *   Deshacer sólo el último dejaría la tarjeta en cero con el premio ya
 *   otorgado. Se agarran los dos.
 *
 * · **Sólo la última, y sólo dentro de las 24 horas.** Deshacer algo del medio
 *   obligaría a rehacer todos los premios que se otorgaron después. Esto
 *   resuelve el error de hace dos minutos, que es el que de verdad pasa; para
 *   cualquier otra cosa hay que hablar con una persona.
 */

import { sql } from "./db";
import type { Card, Program } from "./db";

/** Hasta cuándo se puede dar marcha atrás. */
const HORAS = 24;

/** Los movimientos que nacen de una venta y por lo tanto se pueden deshacer. */
const DE_VENTA = ["stamp", "points", "spend", "topup"];

export interface Movimiento {
  id: string;
  kind: string;
  delta_stamps: number;
  delta_points: number;
  delta_balance: number;
  amount_ars: number | null;
  created_at: string;
}

export interface Deshacible {
  puede: boolean;
  /** En criollo, para mostrarle al comercio por qué no. */
  porQue?: string;
  /** Los movimientos que se van a dar de baja juntos. */
  movimientos?: Movimiento[];
  /** Qué dice la operación, para confirmar antes de tocar nada. */
  resumen?: string;
}

/* -------------------------------------------------------------------------- */

/** Los movimientos de la última operación de una tarjeta. */
async function ultimaOperacion(cardId: string): Promise<Movimiento[]> {
  const filas = (await sql()`
    select id, kind, delta_stamps::int as delta_stamps,
           delta_points::float8 as delta_points,
           delta_balance::float8 as delta_balance,
           amount_ars::float8 as amount_ars,
           created_at
      from transactions
     where card_id = ${cardId}
     order by created_at desc, id desc
     limit 5
  `) as Movimiento[];

  if (filas.length === 0) return [];

  // La operación es la fila más nueva más todo lo que se escribió con ella. Se
  // agrupa por tiempo porque el escaneo inserta el sello y el canje uno atrás
  // del otro, sin nada que los ate: cinco segundos es enormemente más que lo
  // que tardan dos inserts y muchísimo menos que dos ventas seguidas.
  const corte = new Date(filas[0].created_at).getTime() - 5000;
  return filas.filter((f) => new Date(f.created_at).getTime() >= corte);
}

/** ¿Se puede dar marcha atrás, y si no, por qué? */
export async function sePuedeDeshacer(card: Card, program: Program): Promise<Deshacible> {
  const grupo = await ultimaOperacion(card.id);
  if (grupo.length === 0) {
    return { puede: false, porQue: "Esta tarjeta no tiene ningún movimiento." };
  }

  const ultimo = grupo[0];

  if (ultimo.kind === "adjust") {
    return { puede: false, porQue: "La última carga ya se dio de baja." };
  }
  if (ultimo.kind === "enroll") {
    return { puede: false, porQue: "Lo último que pasó fue el alta, y eso no se deshace desde acá." };
  }
  if (!DE_VENTA.includes(ultimo.kind) && ultimo.kind !== "redeem") {
    return { puede: false, porQue: "Lo último que pasó no se puede deshacer." };
  }

  const horas = (Date.now() - new Date(ultimo.created_at).getTime()) / 3_600_000;
  if (horas > HORAS) {
    return {
      puede: false,
      porQue: `La última carga fue hace más de ${HORAS} horas. Para arreglar algo viejo, escribinos.`,
    };
  }

  // Si ese movimiento otorgó un premio y el premio ya se entregó, deshacerlo
  // dejaría al comercio con un café regalado y sin registro. Ahí se corta.
  const entregados = (await sql()`
    select 1 from rewards
     where card_id = ${card.id}
       and status = 'delivered'
       and earned_at >= ${ultimo.created_at}::timestamptz - interval '5 seconds'
     limit 1
  `) as unknown[];
  if (entregados.length > 0) {
    return {
      puede: false,
      porQue: "Ese movimiento dio un premio que ya entregaste. Deshacerlo no te devuelve el producto.",
    };
  }

  return { puede: true, movimientos: grupo, resumen: resumirOperacion(grupo, program) };
}

/** Qué dice la operación, para que el dueño confirme sabiendo qué toca. */
function resumirOperacion(grupo: Movimiento[], program: Program): string {
  const venta = grupo.find((m) => DE_VENTA.includes(m.kind)) ?? grupo[0];
  const hayCanje = grupo.some((m) => m.kind === "redeem");
  const partes: string[] = [];

  if (program.type === "stamps" && venta.delta_stamps > 0) {
    partes.push(venta.delta_stamps === 1 ? "1 sello" : `${venta.delta_stamps} sellos`);
  }
  if (program.type === "points" && venta.delta_points > 0) {
    partes.push(`${venta.delta_points} puntos`);
  }
  if (venta.delta_balance !== 0) {
    const n = Math.abs(Math.round(venta.delta_balance));
    partes.push(venta.delta_balance > 0 ? `$${n} de saldo` : `$${n} usados`);
  }
  if (partes.length === 0) partes.push("una visita");

  return hayCanje ? `${partes.join(" y ")}, y el premio que se ganó con eso` : partes.join(" y ");
}

/* -------------------------------------------------------------------------- */

export interface Resultado {
  ok: boolean;
  error?: string;
  /** Cómo quedó la tarjeta, para poder refrescarla en las billeteras. */
  card?: Card;
}

/**
 * Da marcha atrás la última operación.
 *
 * Le RESTA a la tarjeta los deltas de esa operación, en vez de recalcularla
 * sumando su historial entero. La segunda parecía más elegante —y la escribí
 * así primero— pero es peligrosa: hay tarjetas cuyo historial no está completo,
 * porque se cargaron sembrando el estado sin escribir los movimientos.
 * Recalcular una de ésas la deja en cero. En la base de hoy son cuatro, todas
 * del comercio de prueba, y una sola alcanza para arruinarle el día a alguien.
 *
 * Restar es local: toca lo que esta operación cambió y no le pide nada al
 * pasado.
 */
export async function deshacerUltimo(card: Card, program: Program, businessId: string): Promise<Resultado> {
  const puede = await sePuedeDeshacer(card, program);
  if (!puede.puede || !puede.movimientos) {
    return { ok: false, error: puede.porQue ?? "No se puede deshacer." };
  }

  const grupo = puede.movimientos;
  const sumas = grupo.reduce(
    (a, m) => ({
      stamps: a.stamps + m.delta_stamps,
      points: a.points + m.delta_points,
      balance: a.balance + m.delta_balance,
      gastado: a.gastado + (m.amount_ars ?? 0),
    }),
    { stamps: 0, points: 0, balance: 0, gastado: 0 },
  );

  const canjes = grupo.filter((m) => m.kind === "redeem").length;
  // En el abono no hay movimiento de canje: `redeemed_count` cuenta consumos
  // del cupo y lo sube la propia venta. Ver el comentario en scan/route.ts.
  const consumos = program.type === "membership" ? 1 : 0;

  // 1. El movimiento que compensa. No borra: agrega con el signo al revés.
  await sql()`
    insert into transactions
      (card_id, business_id, kind, delta_stamps, delta_points, delta_balance, note)
    values
      (${card.id}, ${businessId}, 'adjust',
       ${-sumas.stamps}, ${-sumas.points}, ${-sumas.balance},
       ${"Se dio de baja: " + (puede.resumen ?? "la última carga")})
  `;

  // 2. Los premios que otorgó esa operación y todavía nadie retiró.
  await sql()`
    update rewards set status = 'cancelled'
     where card_id = ${card.id}
       and status = 'pending'
       and earned_at >= ${grupo[grupo.length - 1].created_at}::timestamptz - interval '5 seconds'
  `;

  // 3. La tarjeta: se le resta lo que esta operación le había sumado.
  const [actualizada] = (await sql()`
    update cards set
      stamps          = greatest(0, stamps - ${sumas.stamps}),
      points          = greatest(0, points - ${sumas.points}),
      balance         = greatest(0, balance - ${sumas.balance}),
      redeemed_count  = greatest(0, redeemed_count - ${canjes + consumos}),
      visits          = greatest(0, visits - 1),
      total_spent     = greatest(0, total_spent - ${sumas.gastado}),
      pass_updated_at = now()
    where id = ${card.id}
    returning *
  `) as Card[];

  return { ok: true, card: actualizada };
}
