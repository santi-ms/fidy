/**
 * Arranque de la suscripción.
 *
 *   POST /api/pago   { token, plan, email }
 *
 * Devuelve el link de Mercado Pago donde el dueño autoriza el débito. No marca
 * nada como pago: eso lo hace el webhook, y sólo el webhook.
 *
 * La autorización es el token del panel, igual que en todo el sistema: quien
 * tiene el link del panel es el dueño del comercio. Acá alcanza porque lo peor
 * que puede hacer un tercero con el token es *pagarle* la cuota a otro.
 */

import { z } from "zod";
import { sql } from "@/lib/db";
import { hayMercadoPago, crearSuscripcion } from "@/lib/mercadopago";
import { plan as planPorId } from "@/lib/plans";
import { publicEnv } from "@/lib/env";

export const runtime = "nodejs";

const Body = z.object({
  token: z.string().min(20).max(64),
  plan: z.enum(["mensual", "anual"]),
  email: z.email("Ese correo no parece válido."),
  cuit: z.string().regex(/^\d{11}$/, "El CUIT son once números."),
  razonSocial: z.string().trim().min(2, "Falta la razón social.").max(120),
  iva: z.enum(["responsable_inscripto", "monotributista", "consumidor_final"]),
});

export async function POST(req: Request) {
  if (!hayMercadoPago()) {
    return Response.json({ ok: false, error: "No disponible." }, { status: 404 });
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch (err) {
    const issue =
      err instanceof z.ZodError ? err.issues[0]?.message : "Revisá los datos.";
    return Response.json({ ok: false, error: issue }, { status: 400 });
  }

  const filas = (await sql()`
    select id, name, mp_preapproval_id, mp_status
      from businesses where panel_token = ${input.token} limit 1
  `) as Array<{
    id: string;
    name: string;
    mp_preapproval_id: string | null;
    mp_status: string | null;
  }>;

  const local = filas[0];
  if (!local) {
    return Response.json({ ok: false, error: "No encontramos tu local." }, { status: 404 });
  }

  // Ya paga. Sin este freno, entrar dos veces al link deja dos suscripciones
  // activas y el dueño paga dos veces el mismo mes; se entera por el resumen
  // de la tarjeta, que es la peor manera de enterarse.
  if (local.mp_status === "authorized") {
    return Response.json(
      {
        ok: false,
        error: "Tu local ya tiene el pago activo. Si querés cambiar de plan, escribinos.",
        reason: "ya_suscripto",
      },
      { status: 409 }
    );
  }

  const plan = planPorId(input.plan);

  // El anual se cobra de una vez al año; el mensual, todos los meses. El monto
  // sale de `plans.ts` y no de acá: es la misma cifra que lee la portada, así
  // que no se pueden desincronizar el precio que se muestra y el que se cobra.
  const cadaMeses = plan.id === "anual" ? 12 : 1;
  const monto = plan.deUnaVez ?? plan.porMes;

  try {
    const s = await crearSuscripcion({
      businessId: local.id,
      nombreComercio: local.name,
      email: input.email,
      monto,
      cadaMeses,
      backUrl: `${publicEnv.siteUrl}/pago/${input.token}/gracias`,
    });

    // Se anota antes de mandarlo al checkout. Si el dueño abandona a mitad de
    // camino, la suscripción queda en `pending` y el panel puede decirle que la
    // dejó por la mitad, en vez de ofrecerle empezar de cero y duplicarla.
    //
    // `mp_plan_elegido` guarda cuál eligió, y es la única parte del sistema que
    // lo sabe: lo que vuelve de Mercado Pago no dice si era mensual o anual. El
    // webhook lo necesita para poder sacarle el tope cuando el pago se
    // autorice. Ojo que es la INTENCIÓN: `plan` sigue en 'free' hasta que
    // Mercado Pago confirme, porque elegir un plan no es haberlo pagado.
    // Y los datos de la factura, que se piden en la misma pantalla. Van acá y
    // no en la tabla de Mercado Pago porque la factura la hace Santi desde
    // AFIP, y lo que necesita es verlos en el panel de agencia.
    await sql()`
      update businesses
         set mp_preapproval_id = ${s.id},
             mp_status         = ${s.status},
             mp_plan_elegido   = ${plan.id},
             plan_price_ars    = ${monto},
             cuit              = ${input.cuit},
             legal_name        = ${input.razonSocial},
             iva_condicion     = ${input.iva},
             factura_email     = ${input.email}
       where id = ${local.id}
    `;

    return Response.json({ ok: true, initPoint: s.init_point });
  } catch (err) {
    console.error("[pago] no se pudo crear la suscripción:", err);
    return Response.json(
      {
        ok: false,
        error: "Mercado Pago no respondió. Probá de nuevo en un minuto.",
      },
      { status: 502 }
    );
  }
}
