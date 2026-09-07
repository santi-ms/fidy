/**
 * El logo del comercio, servido a Google y a Apple.
 *
 *   GET /api/logo/{slug}/{version}-{medida}.png
 *
 * Mismo criterio que la foto: la versión en la ruta, respuesta inmutable por un
 * año, y una versión vieja devuelve el logo de ahora en vez de un 404. Ver
 * `src/app/api/foto/[slug]/[archivo]/route.ts`.
 */

import { leerLogo, derivarLogo, esMedidaLogo } from "@/lib/logo";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; archivo: string }> }
) {
  const { slug, archivo } = await params;

  const m = archivo.match(/^(\d+)-([a-z0-9]+)\.png$/i);
  if (!m) return new Response("Nombre inválido", { status: 400 });

  const medida = m[2].toLowerCase();
  if (!esMedidaLogo(medida)) return new Response("Medida inválida", { status: 400 });

  const logo = await leerLogo(slug);
  if (!logo) return new Response("Sin logo", { status: 404 });

  const bytes = await derivarLogo(logo.blob, logo.fondo, medida);

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Length": String(bytes.length),
    },
  });
}
