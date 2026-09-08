/**
 * Cambiar la contraseña, ya estando adentro.
 *
 *   PATCH /api/panel/{token}/clave   { claveActual, claveNueva }
 *
 * Pide la contraseña de ahora aunque la sesión ya esté abierta, y no es un
 * trámite: el caso que importa es el celular que quedó desbloqueado sobre el
 * mostrador. Sin este paso, cualquiera que lo agarre con el panel abierto le
 * cambia la contraseña al dueño y lo deja afuera de su propio local.
 *
 * Al guardar se cierran las demás sesiones y se deja viva la de esta pantalla.
 * "Todas" incluiría la propia, y entonces cambiar la contraseña te echaría a
 * vos, que es una forma rara de premiar a alguien por hacer lo correcto.
 */

import { z } from "zod";
import {
  comercioAutorizado,
  claveCoincide,
  hashearClave,
  loQueAndaMal,
  cerrarLasDemas,
  tokenDeSesion,
} from "@/lib/panel-auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";

const Body = z.object({
  claveActual: z.string().min(1).max(200),
  claveNueva: z.string().min(1).max(200),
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
    return Response.json({ ok: false, error: "Revisá los datos." }, { status: 400 });
  }

  if (!(await claveCoincide(input.claveActual, business.password_hash))) {
    return Response.json(
      { ok: false, error: "La contraseña de ahora no es esa." },
      { status: 400 },
    );
  }

  const mal = loQueAndaMal(input.claveNueva);
  if (mal) return Response.json({ ok: false, error: mal }, { status: 400 });

  if (await claveCoincide(input.claveNueva, business.password_hash)) {
    return Response.json(
      { ok: false, error: "Esa es la que ya tenías. Poné una distinta." },
      { status: 400 },
    );
  }

  const hash = await hashearClave(input.claveNueva);
  await sql()`
    update businesses set password_hash = ${hash}, password_set_at = now()
     where id = ${business.id}
  `;

  const actual = await tokenDeSesion();
  const cerradas = actual ? await cerrarLasDemas(business.id, actual) : 0;

  return Response.json({ ok: true, cerradas });
}
