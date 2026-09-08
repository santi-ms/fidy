/**
 * Cambiar el nombre del programa.
 *
 *   PATCH /api/panel/{token}/programa   { nombre }
 *
 * Es el título que aparece debajo del nombre del local en la billetera:
 * "Juntá 10 sellos", "Club Rivadavia", "4 consumos por mes". No es el nombre
 * del comercio —ese no se toca desde acá, porque es también el que va en la
 * clase de Google como emisor y cambiarlo es otra cosa.
 *
 * En ABONO el nombre del programa es además el valor principal de la cara de la
 * tarjeta, así que ahí no alcanza con actualizar la clase: hay que refrescar
 * las tarjetas o el socio sigue viendo el nombre viejo en su celular.
 */

import { z } from "zod";
import { getActiveProgram, sql } from "@/lib/db";
import { comercioAutorizado } from "@/lib/panel-auth";
import { refrescarClase, refrescarClaseYTarjetas } from "@/lib/refrescar";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "Poné un nombre.")
    .max(60, "Son 60 caracteres como máximo: en la billetera se corta antes."),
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

  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch (err) {
    const issue = err instanceof z.ZodError ? err.issues[0]?.message : "Revisá el nombre.";
    return Response.json({ ok: false, error: issue }, { status: 400 });
  }

  if (input.nombre === program.name) return Response.json({ ok: true, sinCambios: true });

  await sql()`update programs set name = ${input.nombre} where id = ${program.id}`;

  // En ABONO el nombre del programa es el valor principal de la cara de la
  // tarjeta, así que hay que refrescar cada objeto y no sólo la clase.
  const { aviso } =
    program.type === "membership"
      ? await refrescarClaseYTarjetas(business.id, "El nombre del programa")
      : await refrescarClase(business.id, "El nombre del programa");

  return Response.json({ ok: true, nombre: input.nombre, aviso });
}
