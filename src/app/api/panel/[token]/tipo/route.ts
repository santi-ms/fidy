/**
 * Cambiar el tipo de programa.
 *
 *   PATCH /api/panel/{token}/tipo   { tipo }
 *
 * Lo promete la página de precios en la primera línea de todos los planes: "los
 * seis tipos de programa, y los cambiás cuando quieras". Hasta hoy no se podía
 * desde ningún lado.
 *
 * Sólo mientras no haya tarjetas emitidas, y el motivo está explicado entero en
 * src/lib/tipo-programa.ts: una tarjeta ya entregada lleva adentro el id de la
 * clase de Google, y Google no la deja pasar a otra. El comercio que cambia con
 * tarjetas vivas deja a sus clientes con una tarjeta muerta en el celular.
 */

import { z } from "zod";
import { comercioAutorizado } from "@/lib/panel-auth";
import { getActiveProgram } from "@/lib/db";
import { cambiarTipo } from "@/lib/tipo-programa";

export const runtime = "nodejs";

const Body = z.object({
  tipo: z.enum(["stamps", "points", "discount", "cashback", "membership", "giftcard"]),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const business = await comercioAutorizado(token);
  if (!business) {
    return Response.json(
      { ok: false, error: "Se cerró tu sesión, o el link no es válido. Volvé a entrar.", reason: "sin_acceso" },
      { status: 401 },
    );
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Ese tipo de programa no existe." }, { status: 400 });
  }

  const program = await getActiveProgram(business.id);
  if (!program) {
    return Response.json({ ok: false, error: "Tu local no tiene un programa activo." }, { status: 404 });
  }

  const r = await cambiarTipo(business, program, input.tipo);
  if (!r.ok) {
    return Response.json({ ok: false, error: r.error, reason: "hay_tarjetas" }, { status: 409 });
  }

  return Response.json({ ok: true, aviso: r.aviso });
}
