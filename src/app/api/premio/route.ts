/**
 * Entregar un premio.
 *
 *   POST /api/premio   { serial, staffPin? }
 *
 * Lo llama el escáner del mostrador, con el cliente adelante. Marca como
 * entregado el premio más viejo que tenga pendiente esa tarjeta.
 *
 * Es un endpoint aparte y no un modo del escaneo a propósito: entregar un
 * premio NO es una venta. No suma sellos, no suma visitas, no toca el saldo. Si
 * fuera parte del mismo botón, cada café de regalo contaría como una compra y
 * los números del comercio dirían que vende más de lo que vende.
 */

import { z } from "zod";
import {
  loadCardContext,
  businessRequiresPin,
} from "@/lib/db";
import { validarPinDelMostrador } from "@/lib/pin-mostrador";
import { entregarPremio, premiosPendientes } from "@/lib/premios";
import { syncCard } from "@/lib/sync-card";

export const runtime = "nodejs";

const Body = z.object({
  serial: z.string().trim().min(4).max(32),
  staffPin: z.string().trim().max(12).optional(),
});

export async function POST(req: Request) {
  let input: z.infer<typeof Body>;
  try {
    input = Body.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Datos inválidos." }, { status: 400 });
  }

  const ctx = await loadCardContext(input.serial.toUpperCase());
  if (!ctx) {
    return Response.json({ ok: false, error: "Esa tarjeta no existe." }, { status: 404 });
  }

  // El mismo PIN que para vender: entregar un premio también es algo que
  // conviene poder atribuirle a alguien.
  let staffId: string | null = null;
  if (await businessRequiresPin(ctx.business.id)) {
    if (!input.staffPin) {
      return Response.json(
        { ok: false, error: "Poné tu PIN para registrar quién lo entregó.", reason: "pin_required" },
        { status: 403 }
      );
    }
    const pin = await validarPinDelMostrador(ctx.business.id, input.staffPin);
    if (!pin.ok) {
      return Response.json(
        { ok: false, error: pin.error, reason: pin.reason },
        { status: pin.status }
      );
    }
    staffId = pin.staffId;
  }

  const premio = await entregarPremio(ctx.card.id, staffId);

  if (!premio) {
    return Response.json(
      {
        ok: false,
        error: "Esta tarjeta no tiene premios sin entregar.",
        reason: "sin_premios",
      },
      { status: 409 }
    );
  }

  const quedan = await premiosPendientes(ctx.card.id);

  // La tarjeta se refresca para que el cliente deje de ver "tenés un premio"
  // en su celular ni bien sale del mostrador.
  try {
    await syncCard(input.serial.toUpperCase(), {
      notify: true,
      message: quedan > 0
        ? `Retiraste ${premio.reward_text}. Te queda ${quedan} más.`
        : `Retiraste ${premio.reward_text}. ¡Gracias!`,
    });
  } catch (err) {
    console.error("[premio] no se pudo refrescar la tarjeta:", err);
  }

  return Response.json({
    ok: true,
    entregado: premio.reward_text,
    cliente: ctx.customer.name,
    quedan,
  });
}
