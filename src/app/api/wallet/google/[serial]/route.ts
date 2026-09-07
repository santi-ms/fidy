/**
 * Link para guardar una tarjeta en Google Wallet.
 *
 *   GET /api/wallet/google/{serial}  →  { saveUrl }
 *
 * Se genera al momento y no se cachea: el link lleva un JWT firmado con marca
 * de tiempo. Si el objeto todavía no existe en Google, se crea acá, así un
 * alta que falló en la emisión se recupera sola en el próximo intento.
 */

import { loadCardContext } from "@/lib/db";
import { hasGoogleWallet } from "@/lib/env";
import { provisionGoogle } from "@/lib/sync-card";
import { saveUrl } from "@/lib/google-wallet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ serial: string }> }
) {
  if (!hasGoogleWallet()) {
    return Response.json({ error: "Google Wallet no configurado." }, { status: 503 });
  }

  const { serial } = await params;
  const ctx = await loadCardContext(serial);
  if (!ctx) return Response.json({ error: "No encontrada." }, { status: 404 });

  const classSuffix = ctx.program.google_class_id?.split(".").slice(1).join(".");
  if (!classSuffix) {
    return Response.json(
      { error: "El programa todavía no tiene clase en Google Wallet." },
      { status: 409 }
    );
  }

  try {
    if (!ctx.card.google_object_id) {
      const url = await provisionGoogle(ctx);
      return Response.json({ saveUrl: url });
    }
    return Response.json({ saveUrl: saveUrl(serial, classSuffix) });
  } catch (err) {
    console.error("[wallet/google]", err);
    return Response.json({ error: "No se pudo generar el link." }, { status: 500 });
  }
}
