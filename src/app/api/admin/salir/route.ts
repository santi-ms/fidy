/**
 * Salir del panel de agencia.
 *
 *   POST /api/admin/salir
 *
 * Borra la sesión de la base además de la cookie. Borrar sólo la cookie dejaría
 * el token vivo en la tabla: quien lo hubiera copiado antes seguiría entrando.
 */

import { cookies } from "next/headers";
import { cerrarSesionAgencia, COOKIE_AGENCIA, opcionesDeCookieAgencia } from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function POST() {
  await cerrarSesionAgencia();
  const jar = await cookies();
  jar.set(COOKIE_AGENCIA, "", { ...opcionesDeCookieAgencia(), maxAge: 0 });
  return Response.json({ ok: true });
}
