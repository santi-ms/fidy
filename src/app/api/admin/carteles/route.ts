/**
 * Los carteles con código propio.
 *
 *   POST  /api/admin/carteles   { cuantos, nota? }          → fabrica códigos
 *   PATCH /api/admin/carteles   { codigo, businessId|null } → los asigna
 *   Authorization: Bearer {ADMIN_TOKEN}
 *
 * Fabricar es imprimir: cada código que sale de acá termina adentro de un QR
 * pegado a un acrílico y de un sticker NFC. Por eso el POST no borra nada y no
 * hay DELETE: un código que ya se imprimió no se puede sacar de circulación
 * borrando la fila, porque la pieza física sigue arriba de un mostrador. Para
 * apagar un cartel se lo deja sin asignar, y entonces la página explica que
 * todavía no está en uso.
 */

import { z } from "zod";
import { adminTokenIsValid } from "@/lib/admin";
import { crearCarteles, asignarCartel, normalizarCodigo } from "@/lib/carteles";

export const runtime = "nodejs";

function autorizado(req: Request): boolean {
  const auth = req.headers.get("authorization") ?? "";
  return adminTokenIsValid(auth.replace(/^Bearer\s+/i, "").trim());
}

/* -------------------------------------------------------------------------- */

const Crear = z.object({
  cuantos: z.number().int().min(1).max(200),
  nota: z.string().max(120).optional(),
});

export async function POST(req: Request) {
  if (!autorizado(req)) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  let input: z.infer<typeof Crear>;
  try {
    input = Crear.parse(await req.json());
  } catch {
    return Response.json(
      { ok: false, error: "Decime cuántos carteles, entre 1 y 200." },
      { status: 400 },
    );
  }

  const codigos = await crearCarteles(input.cuantos, input.nota);
  return Response.json({ ok: true, codigos });
}

/* -------------------------------------------------------------------------- */

const Asignar = z.object({
  codigo: z.string().min(4).max(12),
  /** Null saca el cartel de circulación sin borrarlo. */
  businessId: z.string().uuid().nullable(),
});

export async function PATCH(req: Request) {
  if (!autorizado(req)) {
    return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  let input: z.infer<typeof Asignar>;
  try {
    input = Asignar.parse(await req.json());
  } catch {
    return Response.json({ ok: false, error: "Revisá los datos." }, { status: 400 });
  }

  const codigo = normalizarCodigo(input.codigo);
  if (!codigo) {
    return Response.json({ ok: false, error: "Ese código no tiene forma de código." }, { status: 400 });
  }

  const cartel = await asignarCartel(codigo, input.businessId);
  if (!cartel) {
    return Response.json({ ok: false, error: `No existe el cartel ${codigo}.` }, { status: 404 });
  }

  return Response.json({ ok: true, cartel });
}
