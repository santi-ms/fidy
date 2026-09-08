/**
 * Cambiar el texto del premio.
 *
 *   PATCH /api/panel/{token}/premio   { texto }
 *
 * El texto viaja adentro de frases que arma el sistema —"y llevate ___",
 * "¡Ganaste ___!"— así que lo que sirve es un pedazo de oración y no un título:
 * "un café de regalo", no "CAFÉ GRATIS!!". El panel lo muestra dentro de esas
 * frases mientras el dueño escribe, que enseña más que cualquier instrucción.
 *
 * A diferencia del cambio de cantidad de sellos, este no toca ninguna tarjeta:
 * los sellos que tiene cada cliente siguen siendo los mismos. Lo único que hay
 * que rehacer es lo que muestra el texto.
 */

import { z } from "zod";
import { getActiveProgram, sql } from "@/lib/db";
import { comercioAutorizado } from "@/lib/panel-auth";
import { refrescarClase, refrescarClaseYTarjetas } from "@/lib/refrescar";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  texto: z
    .string()
    .trim()
    .min(2, "Escribí qué se lleva.")
    .max(80, "Son 80 caracteres como máximo. Va adentro de una frase, no es un párrafo."),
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
    const issue = err instanceof z.ZodError ? err.issues[0]?.message : "Revisá el texto.";
    return Response.json({ ok: false, error: issue }, { status: 400 });
  }

  if (input.texto === program.reward_text) return Response.json({ ok: true, sinCambios: true });

  await sql()`
    update programs set reward_text = ${input.texto} where id = ${program.id}
  `;

  /*
   * En PUNTOS el premio va en la CARA de la tarjeta y no en el reverso:
   * `cardFace` lo usa como el valor del campo "Premio". Ahí no alcanza con
   * subir la clase, hay que refrescar cada objeto. En los otros cinco tipos el
   * texto sólo está en el reverso, que lo define la clase.
   */
  const { aviso } =
    program.type === "points"
      ? await refrescarClaseYTarjetas(business.id, "El premio")
      : await refrescarClase(business.id, "El premio");

  return Response.json({ ok: true, texto: input.texto, aviso });
}
