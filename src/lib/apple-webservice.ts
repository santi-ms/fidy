/**
 * Piezas compartidas del PassKit Web Service de Apple.
 *
 * Apple le agrega `/v1/...` a lo que pongas en `webServiceURL`, así que si la
 * tarjeta dice `https://tudominio/api/wallet`, el iPhone va a pegarle a
 * `https://tudominio/api/wallet/v1/devices/...`.
 */

import { getCardAuth } from "./db";

/** Lee el token del header `Authorization: ApplePass {token}`. */
export function bearerPassToken(req: Request): string | null {
  const header = req.headers.get("authorization") ?? "";
  const match = header.match(/^ApplePass\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/**
 * Verifica que quien llama tenga el token de esa tarjeta.
 *
 * El token es por tarjeta, no global: es lo único que separa un número de
 * serie de la tarjeta de otra persona. Ni el token ni el serial se pueden
 * cambiar después de emitida.
 */
export async function authorizeCard(
  req: Request,
  serial: string
): Promise<{ ok: true; cardId: string } | { ok: false }> {
  const token = bearerPassToken(req);
  if (!token) return { ok: false };

  const card = await getCardAuth(serial);
  if (!card) return { ok: false };
  if (!timingSafeEqual(card.auth_token, token)) return { ok: false };

  return { ok: true, cardId: card.id };
}

/** Comparación en tiempo constante, para no filtrar el token carácter a carácter. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Marca de actualización que el dispositivo guarda y nos devuelve. */
export function updateTag(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return String(Math.floor(d.getTime() / 1000));
}
