/**
 * Cerrar las sesiones abiertas en otros aparatos.
 *
 *   DELETE /api/panel/{token}/sesiones
 *
 * El caso es concreto y pasa: el dueño perdió el celular, o entró al panel
 * desde la computadora de un local prestado y no se acuerda de haber salido.
 * Cierra todas menos la de esta pantalla, así el que lo pide no se echa a sí
 * mismo en el mismo movimiento.
 *
 * No pide la contraseña, y es a propósito: cerrar sesiones no le saca nada a
 * nadie, sólo obliga a volver a entrar. Ponerle una traba a la acción segura
 * empuja a no hacerla.
 */

import { comercioAutorizado, cerrarLasDemas, tokenDeSesion } from "@/lib/panel-auth";

export const runtime = "nodejs";

export async function DELETE(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const business = await comercioAutorizado(token);
  if (!business) {
    return Response.json(
      { ok: false, error: "Se cerró tu sesión, o el link no es válido. Volvé a entrar.", reason: "sin_acceso" },
      { status: 401 },
    );
  }

  const actual = await tokenDeSesion();
  if (!actual) {
    return Response.json({ ok: false, error: "No pude identificar esta sesión." }, { status: 400 });
  }

  const cerradas = await cerrarLasDemas(business.id, actual);
  return Response.json({ ok: true, cerradas });
}
