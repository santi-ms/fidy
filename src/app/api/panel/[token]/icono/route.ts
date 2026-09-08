/**
 * Cambiar el ícono de los sellos.
 *
 *   PATCH /api/panel/{token}/icono   { icono }
 *
 * Sólo tiene sentido en programas de sellos: es el dibujo que queda adentro de
 * cada sello ganado. En los otros cinco tipos no hay sellos que dibujar, así
 * que se rechaza en vez de guardar un dato que nadie va a leer.
 *
 * Igual que con el color, lo importante es la línea que sube `hero_version`.
 * La grilla se dibuja con este ícono, y sin subir la versión el comercio pasa
 * de círculos a tazas, lo ve en su panel, y sus clientes siguen con círculos
 * hasta que sumen un sello.
 */

import { z } from "zod";
import { getActiveProgram, sql } from "@/lib/db";
import { comercioAutorizado } from "@/lib/panel-auth";
import { refrescarClase } from "@/lib/refrescar";

export const runtime = "nodejs";

const Body = z.object({
  icono: z.enum(["circle", "coffee", "star", "heart", "check", "paw"]),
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

  const program = await getActiveProgram(business.id);
  if (!program) {
    return Response.json({ ok: false, error: "Tu local no tiene programa activo." }, { status: 409 });
  }
  if (program.type !== "stamps") {
    return Response.json(
      { ok: false, error: "Los sellos son sólo de los programas de sellos." },
      { status: 409 }
    );
  }

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Ese sello no existe." }, { status: 400 });
  }

  await sql().transaction([
    sql()`update programs set stamp_icon = ${input.icono} where id = ${program.id}`,
    // La grilla se dibuja con el ícono: cambia la imagen, tiene que cambiar la
    // dirección.
    sql()`update businesses set hero_version = hero_version + 1 where id = ${business.id}`,
  ]);

  const { aviso } = await refrescarClase(business.id, "El sello");

  return Response.json({ ok: true, aviso });
}
