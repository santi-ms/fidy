/**
 * Notificaciones de Mercado Pago.
 *
 *   POST /api/webhooks/mercadopago?type=...&data.id=...
 *
 * Es el único lugar donde un comercio pasa a estar pago. La pantalla de pago
 * NO marca nada: cuando el dueño vuelve del checkout, lo único que sabemos es
 * que apretó un botón, no que Mercado Pago le haya aprobado la tarjeta. Marcar
 * ahí es como dar por cobrada una venta porque el cliente sacó la billetera.
 *
 * Tres reglas que se respetan en todo el archivo:
 *
 *   1. Se valida la firma antes de leer nada. Sin eso, esta dirección es un
 *      formulario público para regalarse meses de servicio.
 *   2. Se contesta 200 aunque adentro algo falle. Mercado Pago reintenta cada
 *      quince minutos ante cualquier respuesta que no sea 200 o 201, y un error
 *      nuestro que devuelva 500 se convierte en una tormenta de reintentos que
 *      no arregla nada. Lo que falla se registra y se mira.
 *   3. El estado no se deduce del evento: se vuelve a consultar a Mercado Pago.
 *      La notificación dice "algo pasó con esta suscripción", no qué pasó, y
 *      las notificaciones llegan desordenadas. Consultando siempre se guarda el
 *      estado de ahora y no el de un evento viejo que llegó tarde.
 */

import { sql } from "@/lib/db";
import {
  hayMercadoPago,
  firmaValida,
  obtenerSuscripcion,
  obtenerPagoAutorizado,
} from "@/lib/mercadopago";

export const runtime = "nodejs";

/** Mercado Pago corta a los 22 segundos. */
export const maxDuration = 20;

export async function POST(req: Request) {
  if (!hayMercadoPago()) {
    return Response.json({ ok: false }, { status: 404 });
  }

  const url = new URL(req.url);

  if (!firmaValida(req, url)) {
    // 401 y no 200: acá sí queremos que Mercado Pago reintente, porque una
    // firma que no valida puede ser un secreto mal cargado de nuestro lado.
    console.warn("[mp] firma inválida", url.searchParams.get("type"));
    return Response.json({ ok: false, error: "Firma inválida." }, { status: 401 });
  }

  let cuerpo: { type?: string; action?: string; data?: { id?: string } } = {};
  try {
    cuerpo = (await req.json()) as typeof cuerpo;
  } catch {
    // Mercado Pago manda algunas notificaciones sin cuerpo. No es un error.
  }

  // El tipo y el id vienen por la URL y a veces también por el cuerpo. La URL
  // manda, porque es lo que se firmó.
  const tipo = url.searchParams.get("type") ?? cuerpo.type ?? "";
  const id = url.searchParams.get("data.id") ?? cuerpo.data?.id ?? "";

  if (!id) return Response.json({ ok: true, ignorado: "sin id" });

  try {
    if (tipo === "subscription_preapproval") {
      await sincronizarSuscripcion(id);
    } else if (tipo === "subscription_authorized_payment") {
      await registrarCobro(id);
    }
    // Los demás tipos —`payment`, `subscription_preapproval_plan`— no se usan.
    // Se contestan 200 igual: no son un error, son ruido.
  } catch (err) {
    // A propósito 200. Ver la regla 2 de arriba.
    console.error("[mp] no se pudo procesar", tipo, id, err);
    return Response.json({ ok: true, procesado: false });
  }

  return Response.json({ ok: true });
}

/**
 * El estado de la suscripción cambió: se autorizó, se pausó, se dio de baja.
 *
 * Se busca el comercio por `external_reference`, que es su id y viaja desde el
 * momento en que se crea la suscripción. Buscar por `mp_preapproval_id` sería
 * lo natural, pero ese campo se guarda del lado nuestro DESPUÉS de crearla en
 * Mercado Pago, y si el proceso se corta justo en el medio la suscripción
 * existe allá y acá no la tenemos anotada. Con external_reference el webhook
 * la reconecta solo.
 */
async function sincronizarSuscripcion(preapprovalId: string) {
  const s = await obtenerSuscripcion(preapprovalId);
  if (!s.external_reference) {
    console.warn("[mp] suscripción sin external_reference:", preapprovalId);
    return;
  }

  const filas = (await sql()`
    update businesses
       set mp_preapproval_id = ${s.id},
           mp_status         = ${s.status},
           -- Sólo se corre para adelante. Una notificación vieja que llega
           -- tarde no puede acortarle el servicio a alguien que ya pagó.
           paid_until = case
             when ${s.next_payment_date ?? null}::timestamptz is null then paid_until
             when paid_until is null then ${s.next_payment_date ?? null}::timestamptz
             else greatest(paid_until, ${s.next_payment_date ?? null}::timestamptz)
           end,
           mp_last_event_at = now(),
           -- Autorizada es un comercio que paga. El estado del comercio va con
           -- el de la suscripción, salvo que esté pausado a mano.
           status = case
             when ${s.status} = 'authorized' and status = 'trial' then 'active'
             else status
           end,
           -- Y el PLAN, que es lo que de verdad le saca el tope de diez
           -- tarjetas. Esto no estaba: un comercio podía pagar, quedar
           -- autorizado, y seguir sin poder sumar el cliente número once,
           -- porque topeDe() mira la columna plan, y plan seguía en 'free'.
           --
           -- Al dar de baja no se vuelve a 'free' en el acto: ya pagó hasta
           -- paid_until y cortarle el servicio antes sería quedarse con plata
           -- ajena. Lo baja el cron del día siguiente al vencimiento.
           plan = case
             when ${s.status} = 'authorized'
             then coalesce(mp_plan_elegido, 'mensual')
             else plan
           end,
           plan_started_at = case
             when ${s.status} = 'authorized' and plan = 'free' then now()
             else plan_started_at
           end
     where id = ${s.external_reference}
     returning id, name
  `) as Array<{ id: string; name: string }>;

  if (filas.length === 0) {
    console.warn("[mp] no existe el comercio", s.external_reference);
    return;
  }
  console.info(`[mp] ${filas[0].name}: suscripción ${s.status}`);
}

/**
 * Se cobró (o se intentó cobrar) una cuota.
 *
 * No se toca `paid_until` con una cuenta propia: se vuelve a consultar la
 * suscripción, que trae `next_payment_date` ya calculado por Mercado Pago. Si
 * el cobro se atrasó dos días, la fecha se corre sola y el comercio no queda
 * cortado por una suma nuestra.
 */
async function registrarCobro(pagoId: string) {
  const pago = await obtenerPagoAutorizado(pagoId);

  if (pago.status !== "processed") {
    // Un cobro rechazado no descuenta nada por sí solo: Mercado Pago reintenta
    // y, si al final no entra, manda el cambio de estado de la suscripción,
    // que sí se procesa arriba. Acá sólo queda registrado.
    console.warn(`[mp] cobro ${pagoId} en estado ${pago.status}`);
    await sql()`
      update businesses set mp_last_event_at = now()
       where mp_preapproval_id = ${pago.preapproval_id}
    `;
    return;
  }

  await sincronizarSuscripcion(pago.preapproval_id);
}

/**
 * Mercado Pago prueba la dirección con un GET cuando se configura el webhook
 * desde el panel. Sin esto, la configuración queda marcada como fallida y
 * después nadie entiende por qué no llegan las notificaciones.
 */
export async function GET() {
  return Response.json({ ok: true, servicio: "webhooks de Mercado Pago" });
}
