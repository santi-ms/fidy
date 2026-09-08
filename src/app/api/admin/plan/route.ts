/**
 * Cambiarle el plan a un comercio, a mano.
 *
 *   POST /api/admin/plan   { businessId, plan }
 *   Authorization: Bearer {ADMIN_TOKEN}
 *
 * El plan decide el tope de tarjetas: 'free' corta en diez, los otros dos no
 * cortan. Hasta ahora nadie podía cambiarlo, ni siquiera desde acá: la única
 * forma de sacarle el tope a alguien que pagó era abrir la base.
 *
 * Existe además del webhook de Mercado Pago, no en vez de él, y por dos razones
 * que van a durar: mientras el cobro esté apagado —falta MP_ACCESS_TOKEN— es la
 * única forma de que un comercio que pagó por transferencia deje de tener tope;
 * y después va a seguir haciendo falta para los casos que ningún webhook cubre,
 * como el conocido al que se le regala un mes.
 *
 * `plan_started_at` se pisa sólo al subir de gratis a pago, que es cuando de
 * verdad empieza a correr algo.
 */

import { z } from "zod";
import { adminTokenIsValid } from "@/lib/admin";
import { sql } from "@/lib/db";

export const runtime = "nodejs";

const Body = z.object({
  businessId: z.string().uuid(),
  plan: z.enum(["free", "mensual", "anual"]),
});

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!adminTokenIsValid(auth.replace(/^Bearer\s+/i, "").trim())) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Revisá los datos." }, { status: 400 });
  }

  const filas = (await sql()`
    update businesses
       set plan = ${input.plan},
           plan_started_at = case
             when ${input.plan} <> 'free' and plan = 'free' then now()
             else plan_started_at
           end,
           -- Pasar a pago a mano también saca del período de prueba: si no, el
           -- panel le sigue mostrando el cartel de "Plan de prueba" a alguien
           -- que ya está pagando.
           status = case
             when ${input.plan} <> 'free' and status = 'trial' then 'active'
             else status
           end
     where id = ${input.businessId}
    returning name, plan
  `) as Array<{ name: string; plan: string }>;

  const comercio = filas[0];
  if (!comercio) {
    return Response.json({ ok: false, error: "Ese comercio no existe." }, { status: 404 });
  }

  console.info(`[plan] ${comercio.name} pasó a ${comercio.plan} a mano`);
  return Response.json({ ok: true, plan: comercio.plan });
}
