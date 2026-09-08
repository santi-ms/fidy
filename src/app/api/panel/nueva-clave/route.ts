/**
 * Guardar la contraseña nueva, desde el link del mail.
 *
 *   POST /api/panel/nueva-clave   { token, clave }
 *
 * `usarReset` marca el token como usado y cierra todas las sesiones abiertas
 * del comercio. Lo segundo es el punto de recuperar una contraseña: si alguien
 * había entrado con la vieja, esto lo tiene que echar. Si no, cambiarla no
 * arregla nada.
 */

import { z } from "zod";
import { loQueAndaMal, usarReset } from "@/lib/panel-auth";

export const runtime = "nodejs";

const Body = z.object({
  token: z.string().trim().min(16).max(200),
  clave: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Revisá los datos." }, { status: 400 });
  }

  const mal = loQueAndaMal(input.clave);
  if (mal) return Response.json({ ok: false, error: mal }, { status: 400 });

  if (!(await usarReset(input.token, input.clave))) {
    return Response.json(
      { ok: false, error: "Ese link ya no sirve. Pedí uno nuevo desde “Me olvidé la contraseña”." },
      { status: 400 },
    );
  }

  return Response.json({ ok: true });
}
