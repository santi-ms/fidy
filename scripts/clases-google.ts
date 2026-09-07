/**
 * Qué hay hoy en la cuenta de Google Wallet.
 *
 *   npx tsx --env-file=.env.local scripts/clases-google.ts
 *
 * Sirve para dos cosas: confirmar el requisito de "tener al menos una clase"
 * antes de pedir acceso de publicación, y mirar la cuenta con los mismos ojos
 * con que la va a mirar el revisor de Google. Las clases no se pueden borrar,
 * así que lo que esté acá adentro va a estar para siempre.
 */

import "./_env";
import { GoogleAuth } from "google-auth-library";

const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const SCOPE = "https://www.googleapis.com/auth/wallet_object.issuer";

async function main() {
  const issuer = process.env.GOOGLE_WALLET_ISSUER_ID;
  if (!issuer) throw new Error("Falta GOOGLE_WALLET_ISSUER_ID");

  const auth = new GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_WALLET_CLIENT_EMAIL,
      private_key: (process.env.GOOGLE_WALLET_PRIVATE_KEY ?? "").replace(/\n/g, "\n"),
    },
    scopes: [SCOPE],
  });
  const token = await auth.getAccessToken();

  const r = await fetch(`${API}/loyaltyClass?issuerId=${issuer}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`${r.status}: ${(await r.text()).slice(0, 300)}`);

  const j = (await r.json()) as { resources?: Array<Record<string, unknown>> };
  const clases = j.resources ?? [];

  console.log(`Emisor ${issuer} · ${clases.length} clase(s)\n`);
  for (const c of clases) {
    const id = String(c.id ?? "");
    console.log(`  ${id.split(".").slice(1).join(".").padEnd(26)} ${String(c.reviewStatus ?? "?").padEnd(13)} ${String(c.issuerName ?? "")}`);
  }
  console.log(`
  Recordá: las clases NO se pueden borrar. Lo que figure acá lo va a ver el
  revisor de Google y va a quedar en la cuenta para siempre.`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
