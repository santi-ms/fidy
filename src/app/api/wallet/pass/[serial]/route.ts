/**
 * Descarga inicial de la tarjeta para Apple Wallet.
 *
 *   GET /api/wallet/pass/{serial}
 *
 * Es el link que toca el cliente desde el iPhone la primera vez. A diferencia
 * del endpoint del web service, este no pide token: el serial que llega por QR
 * es la credencial, igual que un link de descarga.
 *
 * El Content-Type importa: Safari decide si se lo pasa a Wallet o lo baja como
 * un archivo zip según ese header.
 */

import { loadCardContext } from "@/lib/db";
import { buildPass, stripFor } from "@/lib/apple-wallet";
import { passImages } from "@/lib/pass-assets";
import { leerLogo } from "@/lib/logo";
import { publicEnv, hasAppleWallet } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ serial: string }> }
) {
  if (!hasAppleWallet()) {
    return new Response(
      "Apple Wallet todavía no está configurado. Ver docs/SETUP-APPLE-WALLET.md",
      { status: 503 }
    );
  }

  const { serial } = await params;
  const ctx = await loadCardContext(serial);
  if (!ctx) return new Response("Tarjeta no encontrada", { status: 404 });

  const logoSubido = await leerLogo(ctx.business.slug);

  const images = await passImages({
    source: logoSubido?.blob,
    logoUrl: ctx.business.logo_url,
    name: ctx.business.name,
    background: ctx.business.brand_color || "#111111",
  });

  const strip3x = await stripFor(ctx);

  let pkpass: Buffer;
  try {
    pkpass = await buildPass({
      ctx,
      images: { ...images, strip3x },
      webServiceUrl: `${publicEnv.siteUrl}/api/wallet`,
    });
  } catch (err) {
    console.error("[pass] no se pudo firmar:", err);
    return new Response("No se pudo generar la tarjeta.", { status: 500 });
  }

  const filename = `${ctx.business.slug}-${serial}.pkpass`;

  return new Response(new Uint8Array(pkpass), {
    headers: {
      "Content-Type": "application/vnd.apple.pkpass",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Last-Modified": new Date(ctx.card.pass_updated_at).toUTCString(),
      "Cache-Control": "no-store",
      "Content-Length": String(pkpass.length),
    },
  });
}
