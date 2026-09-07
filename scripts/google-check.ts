/**
 * Verifica que las credenciales de Google Wallet estén bien configuradas.
 *
 *   npx tsx scripts/google-check.ts
 *
 * Corré esto ANTES de crear nada. Distingue los cuatro errores que se
 * confunden entre sí: falta una variable, la clave privada está mal pegada,
 * la service account no está invitada al emisor, o la API no está habilitada.
 */

import "./_env";
import { GoogleAuth } from "google-auth-library";

const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const SCOPE = "https://www.googleapis.com/auth/wallet_object.issuer";

function ok(msg: string) {
  console.log(`  \x1b[32mOK\x1b[0m   ${msg}`);
}
function bad(msg: string) {
  console.log(`  \x1b[31mFALLA\x1b[0m ${msg}`);
}
function info(msg: string) {
  console.log(`       \x1b[2m${msg}\x1b[0m`);
}

async function main() {
  console.log("\nVerificación de Google Wallet\n" + "─".repeat(60));

  /* 1. Variables de entorno ------------------------------------------------ */

  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID?.trim();
  const clientEmail = process.env.GOOGLE_WALLET_CLIENT_EMAIL?.trim();
  const rawKey = process.env.GOOGLE_WALLET_PRIVATE_KEY;

  let fail = false;

  if (!issuerId) {
    bad("Falta GOOGLE_WALLET_ISSUER_ID");
    info("Consola de Google Pay & Wallet → Google Wallet API. Es numérico.");
    fail = true;
  } else if (!/^\d+$/.test(issuerId)) {
    bad(`GOOGLE_WALLET_ISSUER_ID debe ser solo números, llegó "${issuerId}"`);
    fail = true;
  } else {
    ok(`Issuer ID: ${issuerId}`);
  }

  if (!clientEmail) {
    bad("Falta GOOGLE_WALLET_CLIENT_EMAIL");
    fail = true;
  } else if (!clientEmail.endsWith(".iam.gserviceaccount.com")) {
    bad(`GOOGLE_WALLET_CLIENT_EMAIL no parece de una service account: ${clientEmail}`);
    info("Tiene que terminar en .iam.gserviceaccount.com");
    fail = true;
  } else {
    ok(`Service account: ${clientEmail}`);
  }

  if (!rawKey) {
    bad("Falta GOOGLE_WALLET_PRIVATE_KEY");
    fail = true;
  } else {
    const key = rawKey.replace(/\\n/g, "\n");
    if (!key.includes("BEGIN PRIVATE KEY")) {
      bad("GOOGLE_WALLET_PRIVATE_KEY no tiene el encabezado BEGIN PRIVATE KEY");
      info('Copiá el campo "private_key" completo del JSON de la service account.');
      fail = true;
    } else if (!key.includes("\n")) {
      bad("GOOGLE_WALLET_PRIVATE_KEY no tiene saltos de línea");
      info('En .env.local va entre comillas dobles y con los saltos como \\n literales.');
      fail = true;
    } else {
      ok(`Clave privada: ${key.split("\n").length} líneas`);
    }
  }

  if (fail) {
    console.log("\nCorregí lo de arriba y volvé a correr. Ver docs/SETUP-GOOGLE-WALLET.md\n");
    process.exit(1);
  }

  /* 2. Token OAuth --------------------------------------------------------- */

  console.log("─".repeat(60));
  let token: string | null | undefined;
  try {
    const auth = new GoogleAuth({
      credentials: {
        client_email: clientEmail!,
        private_key: rawKey!.replace(/\\n/g, "\n"),
      },
      scopes: [SCOPE],
    });
    const client = await auth.getClient();
    token = (await client.getAccessToken()).token;
    ok("Google aceptó la clave privada y devolvió un token");
  } catch (err) {
    bad(`Google rechazó las credenciales: ${(err as Error).message}`);
    info("Suele ser la clave privada mal pegada, o la service account borrada.");
    process.exit(1);
  }

  /* 3. Permisos sobre el emisor -------------------------------------------- */

  const res = await fetch(`${API}/issuer/${issuerId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.text();

  if (res.ok) {
    const issuer = JSON.parse(body) as { name?: string };
    ok(`La service account tiene acceso al emisor "${issuer.name ?? issuerId}"`);
  } else if (res.status === 403) {
    bad("403: la service account no tiene permiso sobre este emisor");
    info("Consola de Google Pay & Wallet → Users → Invite a user.");
    info(`Invitá a ${clientEmail} con nivel de acceso "Developer".`);
    info("También puede ser que falte habilitar la Google Wallet API en Cloud.");
    process.exit(1);
  } else if (res.status === 404) {
    bad(`404: no existe el emisor ${issuerId}`);
    info("Revisá el Issuer ID en la consola de Google Pay & Wallet.");
    process.exit(1);
  } else {
    bad(`Google respondió ${res.status}: ${body.slice(0, 300)}`);
    process.exit(1);
  }

  /* 4. Clases existentes --------------------------------------------------- */

  const listRes = await fetch(`${API}/loyaltyClass?issuerId=${issuerId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (listRes.ok) {
    const data = (await listRes.json()) as { resources?: Array<{ id: string }> };
    const classes = data.resources ?? [];
    if (classes.length === 0) {
      console.log("─".repeat(60));
      console.log("\n  No hay ninguna clase creada todavía.");
      console.log("  Google exige al menos una para darte acceso de publicación.\n");
      console.log("  Siguiente paso:  npx tsx scripts/google-create-class.ts\n");
    } else {
      ok(`Clases creadas: ${classes.length}`);
      for (const c of classes.slice(0, 10)) info(c.id);
      console.log("\n─".repeat(60));
      console.log("\n  Todo listo. Ya cumplís el requisito de tener una clase creada.");
      console.log("  Falta completar el Perfil de Negocio y pedir acceso de publicación");
      console.log("  en la consola. Ver docs/SETUP-GOOGLE-WALLET.md paso 6.\n");
    }
  }
}

main().catch((err) => {
  console.error("\nError inesperado:", err);
  process.exit(1);
});
