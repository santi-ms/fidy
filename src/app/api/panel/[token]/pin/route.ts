/**
 * Cambiar el PIN del mostrador.
 *
 *   PATCH /api/panel/{token}/pin   { staffId, pin }
 *
 * El PIN es lo que separa "el empleado cargó un sello" de "cualquiera que
 * abrió /scan cargó un sello". Poder cambiarlo importa el día que se va alguien
 * que atendía, o cuando el número quedó escrito en un papel a la vista.
 */

import { z } from "zod";
import { comercioAutorizado } from "@/lib/panel-auth";
import { cambiarPin } from "@/lib/db-panel";

export const runtime = "nodejs";

const Body = z.object({
  staffId: z.string().uuid(),
  // Cuatro a seis dígitos: es lo que acepta el escáner y lo que alguien puede
  // teclear con una mano mientras cobra.
  pin: z.string().regex(/^\d{4,6}$/),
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
    return Response.json({ ok: false, error: "El PIN son 4 a 6 números." }, { status: 400 });
  }

  const listo = await cambiarPin(business.id, input.staffId, input.pin);
  if (!listo) {
    return Response.json(
      { ok: false, error: "Ese PIN ya lo tiene otra persona de tu local. Elegí otro." },
      { status: 409 },
    );
  }

  return Response.json({ ok: true });
}
