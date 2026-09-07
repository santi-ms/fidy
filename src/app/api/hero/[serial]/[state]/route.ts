/**
 * Grilla de sellos como PNG, para el heroImage de Google Wallet.
 *
 *   GET /api/hero/{serial}/{sellos}.png
 *
 * El número de sellos va en la URL a propósito. Google descarga la imagen y la
 * cachea en su CDN indexada por URL: si sirviéramos siempre la misma dirección
 * cambiándole los bytes, el cliente seguiría viendo la grilla vieja durante
 * días. Con la URL versionada, cada estado es un recurso distinto y el caché
 * juega a favor.
 *
 * Por eso mismo la respuesta se marca como inmutable: esta URL nunca va a
 * devolver otra cosa.
 */

import { loadCardContext } from "@/lib/db";
import {
  stampGridPng,
  stampGridSobreFoto,
  HERO_GOOGLE,
  type StampIcon,
} from "@/lib/stamp-image";
import { leerFoto } from "@/lib/foto";

export const runtime = "nodejs";

const ICONS: readonly StampIcon[] = ["circle", "coffee", "star", "heart", "check", "paw"];

export async function GET(
  req: Request,
  { params }: { params: Promise<{ serial: string; state: string }> }
) {
  const { serial, state } = await params;

  // El último segmento llega como "7.png" o "7-3.png", donde el 3 es la
  // versión de la foto del comercio. La versión sólo rompe el caché: no se
  // comprueba contra la guardada, así que una dirección vieja sigue
  // devolviendo la franja de ahora en vez de un 404 que dejaría la tarjeta sin
  // imagen hasta que se regenere el pase entero.
  const earned = Number.parseInt(state.replace(/\.png$/i, "").split("-")[0], 10);
  if (!Number.isFinite(earned) || earned < 0 || earned > 999) {
    return new Response("Estado inválido", { status: 400 });
  }

  const ctx = await loadCardContext(serial);
  if (!ctx) return new Response("Tarjeta no encontrada", { status: 404 });

  const total = ctx.program.stamps_required ?? 10;

  // El ícono se puede forzar por query string; si no, círculo liso.
  const url = new URL(req.url);
  const iconParam = url.searchParams.get("icon");
  const icon: StampIcon = ICONS.includes(iconParam as StampIcon)
    ? (iconParam as StampIcon)
    : "circle";

  const grilla = {
    earned: Math.min(earned, total),
    total,
    background: ctx.business.brand_color || "#111111",
    icon,
    ...HERO_GOOGLE,
  };

  // Si el comercio subió una foto, va de fondo y los sellos encima.
  const foto = await leerFoto(ctx.business.slug);
  const png = foto
    ? await stampGridSobreFoto({ ...grilla, foto: foto.blob })
    : await stampGridPng(grilla);

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      // Un año e inmutable: la URL incluye el estado, así que nunca cambia.
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Length": String(png.length),
    },
  });
}
