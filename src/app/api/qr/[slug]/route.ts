/**
 * QR de alta de un comercio.
 *
 *   GET /api/qr/{slug}       → PNG, 900x900
 *   GET /api/qr/{slug}?size=1800
 *
 * Es el código que va pegado en el mostrador. Se genera con corrección de
 * errores alta: el cartel termina manoseado, con café encima y a veces
 * fotocopiado, y con ese nivel sigue leyéndose aunque se pierda hasta un
 * treinta por ciento del dibujo.
 */

import QRCode from "qrcode";
import { getBusinessBySlug } from "@/lib/db";
import { publicEnv } from "@/lib/env";

export const runtime = "nodejs";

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

  const png = await QRCode.toBuffer(target, {
    type: "png",
    width: size,
    margin: 2,
    errorCorrectionLevel: "H",
    color: { dark: "#000000", light: "#FFFFFF" },
  });

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `inline; filename="qr-${business.slug}.png"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
