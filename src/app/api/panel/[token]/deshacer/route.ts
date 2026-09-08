/**
 * Deshacer la última carga de una tarjeta.
 *
 *   POST /api/panel/{token}/deshacer   { serial }
 *
 * Lo aprieta el dueño desde el panel, con el cliente adelante: "me cargaste dos
 * y compré uno". Hasta ahora no había forma de arreglarlo, ni para él ni para
 * nosotros, salvo abriendo la base.
 *
 * La tarjeta se refresca en las billeteras pero SIN notificar. Un aviso que
 * diga "tenés un sello menos" es la peor forma de que alguien se entere de que
 * hubo un error: el cliente ya está en el mostrador y el dueño se lo está
 * explicando en persona.
 */

import { z } from "zod";
import { comercioAutorizado } from "@/lib/panel-auth";
import { loadCardContext } from "@/lib/db";
import { deshacerUltimo } from "@/lib/deshacer";
import { syncCard } from "@/lib/sync-card";

export const runtime = "nodejs";

const Body = z.object({ serial: z.string().trim().min(4).max(40) });

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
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
    return Response.json({ ok: false, error: "Falta la tarjeta." }, { status: 400 });
  }

  const ctx = await loadCardContext(input.serial);
  if (!ctx) {
    return Response.json({ ok: false, error: "Esa tarjeta no existe." }, { status: 404 });
  }

  // Que el comercio no pueda tocar tarjetas de otro. El serial viaja desde el
  // navegador, así que esto no es una formalidad.
  if (ctx.business.id !== business.id) {
    return Response.json({ ok: false, error: "Esa tarjeta no es de tu local." }, { status: 403 });
  }

  const r = await deshacerUltimo(ctx.card, ctx.program, business.id);
  if (!r.ok) {
    return Response.json({ ok: false, error: r.error }, { status: 400 });
  }

  let aviso: string | null = null;
  try {
    await syncCard(input.serial, { notify: false });
  } catch (err) {
    console.error("[deshacer] no se pudo refrescar la tarjeta", input.serial, err);
    aviso =
      "Se dio de baja, pero la tarjeta del cliente puede tardar unos minutos en mostrarlo. " +
      "Se pone al día sola en la próxima compra.";
  }

  return Response.json({ ok: true, aviso });
}
