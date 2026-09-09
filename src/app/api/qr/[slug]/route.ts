/**
 * QR de alta de un comercio.
 *
 *   GET /api/qr/{slug}                  → PNG, 900x900
 *   GET /api/qr/{slug}?size=2400        → PNG grande, para imprenta
 *   GET /api/qr/{slug}?formato=svg      → SVG, para pegar en un diseño
 *
 * Es el código que va pegado en el mostrador. Se genera con corrección de
 * errores alta: el cartel termina manoseado, con café encima y a veces
 * fotocopiado, y con ese nivel sigue leyéndose aunque se pierda hasta un
 * treinta por ciento del dibujo.
 *
 * EL MARGEN ES CUATRO Y NO SE TOCA. La norma del QR (ISO/IEC 18004) pide una
 * "zona de silencio" de cuatro módulos en blanco alrededor del dibujo, y no es
 * decorativa: es lo que le dice a la cámara dónde termina el código. Estuvo en
 * dos, que alcanza mientras el QR viva dentro de la caja blanca del cartel
 * propio, y se rompe justo en el caso que viene ahora: recortar este PNG y
 * pegarlo sobre un arte de fondo oscuro. Ahí el fondo del diseño se come el
 * borde y el código deja de leerse en la mitad de los celulares, con el cartel
 * ya impreso y pagado.
 *
 * El SVG existe por lo mismo. Un diseño se arma en Canva o en Illustrator y
 * ahí un PNG se termina estirando, rotando o comprimiendo con pérdida; el
 * vector se puede escalar a cualquier tamaño sin que se despeine un módulo.
 */

import QRCode from "qrcode";
import { getBusinessBySlug } from "@/lib/db";
import { publicEnv } from "@/lib/env";

export const runtime = "nodejs";

/** Cuatro módulos de blanco alrededor. Lo pide la norma. Ver el comentario de arriba. */
const ZONA_DE_SILENCIO = 4;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  const business = await getBusinessBySlug(slug);
  if (!business) return new Response("Comercio no encontrado", { status: 404 });

  const url = new URL(req.url);
  const size = Math.min(
    3000,
    Math.max(200, Number.parseInt(url.searchParams.get("size") ?? "900", 10) || 900)
  );

  const target = `${publicEnv.siteUrl}/alta/${business.slug}`;

  const comun = {
    margin: ZONA_DE_SILENCIO,
    errorCorrectionLevel: "H" as const,
    color: { dark: "#000000", light: "#FFFFFF" },
  };

  if (url.searchParams.get("formato") === "svg") {
    const svg = await QRCode.toString(target, { type: "svg", ...comun });
    return new Response(svg, {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Content-Disposition": `inline; filename="qr-${business.slug}.svg"`,
        "Cache-Control": "public, max-age=3600",
      },
    });
  }

  const png = await QRCode.toBuffer(target, { type: "png", width: size, ...comun });

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `inline; filename="qr-${business.slug}.png"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
