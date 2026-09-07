/**
 * Qué tarjetas de este dispositivo cambiaron.
 *
 *   GET /api/wallet/v1/devices/{deviceId}/registrations/{passTypeId}?passesUpdatedSince=...
 *
 * El iPhone llama a esto después de recibir el push, para saber qué tarjetas
 * volver a descargar.
 *
 * Dos detalles que la documentación de Apple no deja claros:
 *
 *  · `passesUpdatedSince` figura como obligatorio en el esquema, pero el
 *    dispositivo NO lo manda en la primera llamada después de instalar la
 *    tarjeta. Tratarlo como obligatorio hace fallar todos los registros nuevos.
 *
 *  · Cuando no hay nada que actualizar hay que responder 204 sin cuerpo, no un
 *    200 con la lista vacía.
 *
 * Este endpoint no lleva el header de autorización: el propio identificador del
 * dispositivo hace de credencial. Por eso nunca hay que exponerlo ni permitir
 * enumerarlo.
 */

import { updatedSerialsForDevice } from "@/lib/db";
import { updateTag } from "@/lib/apple-webservice";

export const runtime = "nodejs";

interface Params {
  params: Promise<{ deviceId: string; passTypeId: string }>;
}

export async function GET(req: Request, { params }: Params) {
  const { deviceId, passTypeId } = await params;

  // Opcional a propósito: el dispositivo lo omite la primera vez.
  const raw = new URL(req.url).searchParams.get("passesUpdatedSince");
  let since: Date | null = null;
  if (raw) {
    const seconds = Number.parseInt(raw, 10);
    if (Number.isFinite(seconds)) since = new Date(seconds * 1000);
  }

  try {
    const { serials, lastUpdated } = await updatedSerialsForDevice(
      deviceId,
      passTypeId,
      since
    );

    if (serials.length === 0) return new Response(null, { status: 204 });

    return Response.json({
      serialNumbers: serials,
      lastUpdated: updateTag(lastUpdated ?? new Date()),
    });
  } catch (err) {
    console.error("[wallet] error listando actualizaciones:", err);
    return new Response(null, { status: 500 });
  }
}
