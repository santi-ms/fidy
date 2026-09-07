/**
 * Registro y baja de un dispositivo para recibir actualizaciones.
 *
 *   POST   /api/wallet/v1/devices/{deviceId}/registrations/{passTypeId}/{serial}
 *   DELETE /api/wallet/v1/devices/{deviceId}/registrations/{passTypeId}/{serial}
 *
 * El iPhone llama a esto solo, apenas el usuario guarda la tarjeta. El
 * pushToken que manda es el que después usamos para avisarle que sumó un sello.
 *
 * Códigos que espera Apple:
 *   201  registro nuevo
 *   200  ya estaba registrado
 *   401  token inválido
 */

import { registerDevice, unregisterDevice } from "@/lib/db";
import { authorizeCard } from "@/lib/apple-webservice";

export const runtime = "nodejs";

interface Params {
  params: Promise<{ deviceId: string; passTypeId: string; serial: string }>;
}

export async function POST(req: Request, { params }: Params) {
  const { deviceId, passTypeId, serial } = await params;

  const auth = await authorizeCard(req, serial);
  if (!auth.ok) return new Response(null, { status: 401 });

  let pushToken: string;
  try {
    const body = (await req.json()) as { pushToken?: string };
    if (!body.pushToken) return new Response(null, { status: 400 });
    pushToken = body.pushToken;
  } catch {
    return new Response(null, { status: 400 });
  }

  try {
    const outcome = await registerDevice({
      deviceId,
      pushToken,
      passTypeId,
      serial,
    });
    return new Response(null, { status: outcome === "created" ? 201 : 200 });
  } catch (err) {
    console.error("[wallet] error registrando dispositivo:", err);
    return new Response(null, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const { deviceId, serial } = await params;

  const auth = await authorizeCard(req, serial);
  if (!auth.ok) return new Response(null, { status: 401 });

  await unregisterDevice(deviceId, serial);
  return new Response(null, { status: 200 });
}
