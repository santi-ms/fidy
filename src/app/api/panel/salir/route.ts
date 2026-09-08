/**
 * Salir del panel.
 *
 *   POST /api/panel/salir
 *
 * Borra la sesión de la base además de la cookie. Borrar sólo la cookie deja
 * la sesión viva del lado del servidor, y entonces "salir" no sirve de nada en
 * el único caso donde importa: la computadora prestada.
 */

import { cookies } from "next/headers";
import { cerrarSesion, COOKIE } from "@/lib/panel-auth";

export const runtime = "nodejs";

export async function POST() {
  const jar = await cookies();
  await cerrarSesion(jar.get(COOKIE)?.value);
  jar.delete(COOKIE);
  return Response.json({ ok: true });
}
