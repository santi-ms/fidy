/**
 * Cambiar el WhatsApp del local.
 *
 *   PATCH /api/panel/{token}/whatsapp   { telefono, publico }
 *
 * El número tiene dos usos distintos y por eso viene con un interruptor:
 *
 *   · Siempre — es por donde le escribimos nosotros al dueño.
 *   · Si lo hace público — aparece como link de contacto en la tarjeta de cada
 *     uno de sus clientes.
 *
 * Lo segundo no se puede dar por sentado. Para la mayoría de los comerciantes
 * ese es su celular personal, y estar en una planilla nuestra no es lo mismo
 * que estar en la billetera de doscientas personas.
 */

import { z } from "zod";
import { sql } from "@/lib/db";
import { comercioAutorizado } from "@/lib/panel-auth";
import { normalizePhoneAr } from "@/lib/ids";
import { refrescarClase } from "@/lib/refrescar";

export const runtime = "nodejs";

const Body = z.object({
  telefono: z.string().trim().min(1, "Escribí tu WhatsApp.").max(30),
  publico: z.boolean(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const business = await comercioAutorizado(token);
  if (!business) {
    return Response.json({ ok: false, error: "Se cerró tu sesión, o el link no es válido. Volvé a entrar.", reason: "sin_acceso" }, { status: 401 });
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch (err) {
    const issue = err instanceof z.ZodError ? err.issues[0]?.message : "Revisá los datos.";
    return Response.json({ ok: false, error: issue }, { status: 400 });
  }

  const phone = normalizePhoneAr(input.telefono);
  if (!phone) {
    return Response.json(
      { ok: false, error: "Ese número no parece válido. Ej: 376 15 123-4567" },
      { status: 400 }
    );
  }

  // Un número, un local. Es la misma regla que en el alta autoservicio, y acá
  // hace falta igual: sin esto, dos comercios podrían quedar con el mismo
  // número y no habría forma de saber a cuál le estamos escribiendo.
  const otros = (await sql()`
    select 1 from businesses where phone = ${phone} and id <> ${business.id} limit 1
  `) as unknown[];
  if (otros.length > 0) {
    return Response.json(
      {
        ok: false,
        error: "Ese número ya está en otro local. Escribinos y lo resolvemos.",
        reason: "telefono_repetido",
      },
      { status: 409 }
    );
  }

  const igual = phone === business.phone && input.publico === business.phone_public;
  if (igual) return Response.json({ ok: true, sinCambios: true });

  await sql()`
    update businesses set phone = ${phone}, phone_public = ${input.publico}
     where id = ${business.id}
  `;

  // La clase lleva el link de contacto, así que se sube en los dos sentidos:
  // cuando se publica y cuando se deja de publicar.
  const { aviso } = await refrescarClase(business.id, "Tu WhatsApp");

  return Response.json({ ok: true, telefono: phone, publico: input.publico, aviso });
}
