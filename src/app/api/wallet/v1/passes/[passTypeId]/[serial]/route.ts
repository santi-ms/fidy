/**
 * Entrega la versión actualizada de una tarjeta.
 *
 *   GET /api/wallet/v1/passes/{passTypeId}/{serial}
 *
 * El iPhone llega acá después de enterarse de que la tarjeta cambió, y espera
 * el .pkpass firmado de nuevo.
 *
 * Devolvemos siempre `Last-Modified`: el dispositivo lo guarda y lo manda como
 * `If-Modified-Since` la próxima vez. Sin ese header, volvemos a firmar y
 * transferir el archivo entero en cada consulta, para nada.
 */

import { loadCardContext } from "@/lib/db";
import { authorizeCard } from "@/lib/apple-webservice";
import { buildPass, stripFor } from "@/lib/apple-wallet";
import { passImages } from "@/lib/pass-assets";
import { leerLogo } from "@/lib/logo";
import { publicEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ passTypeId: string; serial: string }>;
}

export async function GET(req: Request, { params }: Params) {
  const { serial } = await params;

  const auth = await authorizeCard(req, serial);
  if (!auth.ok) return new Response(null, { status: 401 });

  const ctx = await loadCardContext(serial);
  if (!ctx) return new Response(null, { status: 404 });

  const updatedAt = new Date(ctx.card.pass_updated_at);

  // Si no cambió nada desde la última vez, ahorramos la firma y la descarga.
  const ifModifiedSince = req.headers.get("if-modified-since");
  if (ifModifiedSince) {
    const since = new Date(ifModifiedSince);
    // Se compara al segundo: el header HTTP no tiene milisegundos.
    if (
      !Number.isNaN(since.getTime()) &&
      Math.floor(updatedAt.getTime() / 1000) <= Math.floor(since.getTime() / 1000)
    ) {
      return new Response(null, { status: 304 });
    }
  }

  const logoSubido = await leerLogo(ctx.business.slug);

  const images = await passImages({
    source: logoSubido?.blob,
    logoUrl: ctx.business.logo_url,
    name: ctx.business.name,
    background: ctx.business.brand_color || "#111111",
  });

  const strip3x = await stripFor(ctx);

  const pkpass = await buildPass({
    ctx,
    images: { ...images, strip3x },
    webServiceUrl: `${publicEnv.siteUrl}/api/wallet`,
  });

  return new Response(new Uint8Array(pkpass), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.apple.pkpass",
      "Last-Modified": updatedAt.toUTCString(),
      "Cache-Control": "no-store",
      "Content-Length": String(pkpass.length),
    },
  });
}
