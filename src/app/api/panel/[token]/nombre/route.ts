/**
 * Cambiar el nombre del local.
 *
 *   PATCH /api/panel/{token}/nombre   { nombre }
 *
 * Cambia el nombre y NADA MÁS. En particular no cambia el `slug`, y eso es
 * deliberado:
 *
 *   · El slug está en el QR de todos los carteles ya impresos y colgados.
 *   · Está grabado en las tarjetas NFC que el comercio ya repartió.
 *   · Es parte del identificador de la clase en Google Wallet, y una clase no
 *     se puede borrar ni renombrar NUNCA.
 *
 * O sea que "arreglar" el link junto con el nombre rompería todo el material
 * impreso de un comercio y dejaría una clase huérfana para siempre. El link
 * queda como está y el panel se lo dice antes de que lo pregunte.
 */

import { z } from "zod";
import { sql } from "@/lib/db";
import { comercioAutorizado } from "@/lib/panel-auth";
import { refrescarClase } from "@/lib/refrescar";

export const runtime = "nodejs";

const Body = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "Poné el nombre de tu local.")
    .max(60, "Son 60 caracteres como máximo."),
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
    const issue = err instanceof z.ZodError ? err.issues[0]?.message : "Revisá el nombre.";
    return Response.json({ ok: false, error: issue }, { status: 400 });
  }

  if (input.nombre === business.name) return Response.json({ ok: true, sinCambios: true });

  await sql()`
    update businesses set name = ${input.nombre}, renamed_at = now() where id = ${business.id}
  `;

  const { aviso } = await refrescarClase(business.id, "El nombre");

  return Response.json({ ok: true, nombre: input.nombre, aviso });
}
