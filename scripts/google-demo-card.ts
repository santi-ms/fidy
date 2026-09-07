/**
 * Emite una tarjeta de demostración y devuelve el link para guardarla.
 *
 *   npx tsx scripts/google-demo-card.ts
 *
 * Sirve para dos cosas: comprobar que la emisión funciona de punta a punta, y
 * tener una tarjeta real en tu celular para mostrarle a un comercio.
 *
 * En modo demo solo la pueden guardar las cuentas de Google que figuren como
 * Admin, Developer o cuenta de prueba del emisor. Si te da error al guardar,
 * agregá tu cuenta en la consola: Google Wallet API → Test accounts.
 */

import "./_env";
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { resolve } from "path";
import jwt from "jsonwebtoken";

const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const SCOPE = "https://www.googleapis.com/auth/wallet_object.issuer";

async function token(): Promise<string> {
  const { GoogleAuth } = await import("google-auth-library");
  const auth = new GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_WALLET_CLIENT_EMAIL!,
      private_key: process.env.GOOGLE_WALLET_PRIVATE_KEY!.replace(/\\n/g, "\n"),
    },
    scopes: [SCOPE],
  });
  const client = await auth.getClient();
  const { token } = await client.getAccessToken();
  if (!token) throw new Error("Google no devolvió token.");
  return token;
}

async function main() {
  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID;
  const clientEmail = process.env.GOOGLE_WALLET_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_WALLET_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
    /\/$/,
    ""
  );

  if (!issuerId || !clientEmail || !privateKey) {
    console.error("\nFaltan credenciales. Corré: npx tsx scripts/google-check.ts\n");
    process.exit(1);
  }

  const cfg = JSON.parse(
    readFileSync(resolve(process.cwd(), "config/demo-program.json"), "utf8")
  ) as {
    suffix: string;
    issuerName: string;
    stampsRequired: number;
    rewardText: string;
    demoCustomer: { name: string; stamps: number };
  };

  const classSuffix = cfg.suffix.replace(/[^a-zA-Z0-9._-]/g, "-");
  const classIdFull = `${issuerId}.${classSuffix}`;

  // Serial fijo para la demo: así se puede volver a correr sin llenar la
  // cuenta de tarjetas huérfanas. Recordá que en Google no existe borrar.
  const serial = "DEMO000001";
  const objectSuffix = `demo-${serial}`;
  const objectIdFull = `${issuerId}.${objectSuffix}`;

  const stamps = cfg.demoCustomer.stamps;
  const total = cfg.stampsRequired;
  const left = Math.max(0, total - stamps);

  const isLocal = siteUrl.includes("localhost") || siteUrl.startsWith("http://");
  const heroUri = isLocal ? undefined : `${siteUrl}/api/hero/${serial}/${stamps}.png`;

  if (isLocal) {
    console.log(
      "\nAviso: NEXT_PUBLIC_SITE_URL apunta a localhost, así que la tarjeta va a\n" +
        "salir sin la grilla de sellos. Google solo descarga imágenes de HTTPS\n" +
        "público. Desplegá el sitio y volvé a correr esto para verla completa.\n"
    );
  }

  const object: Record<string, unknown> = {
    id: objectIdFull,
    classId: classIdFull,
    state: "ACTIVE",
    accountId: serial,
    accountName: cfg.demoCustomer.name,
    loyaltyPoints: {
      label: "Sellos",
      // String y no int a propósito: permite mostrar "7 de 10", y es uno de
      // los pocos campos que puede disparar una notificación push.
      balance: { string: `${stamps} de ${total}` },
    },
    secondaryLoyaltyPoints: {
      label: "Te faltan",
      balance: { string: left === 0 ? "¡Premio!" : String(left) },
    },
    barcode: {
      type: "QR_CODE",
      value: `${siteUrl}/t/${serial}`,
      renderEncoding: "UTF_8",
      alternateText: serial,
    },
    groupingInfo: { groupingId: classSuffix, sortIndex: 1 },
  };

  if (heroUri) {
    object.heroImage = {
      sourceUri: { uri: heroUri },
      contentDescription: {
        defaultValue: { language: "es-AR", value: `${stamps} de ${total} sellos` },
      },
    };
  }

  const t = await token();
  const headers = { Authorization: `Bearer ${t}`, "Content-Type": "application/json" };

  const existing = await fetch(`${API}/loyaltyObject/${objectIdFull}`, { headers });

  let res: Response;
  if (existing.ok) {
    console.log(`Actualizando la tarjeta demo ${objectIdFull}...`);
    res = await fetch(`${API}/loyaltyObject/${objectIdFull}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ ...object, notifyPreference: "NOTIFY" }),
    });
  } else if (existing.status === 404) {
    console.log(`Creando la tarjeta demo ${objectIdFull}...`);
    res = await fetch(`${API}/loyaltyObject`, {
      method: "POST",
      headers,
      body: JSON.stringify(object),
    });
  } else {
    console.error(`Error consultando el objeto: ${existing.status}`);
    console.error(await existing.text());
    process.exit(1);
  }

  if (!res.ok) {
    const text = await res.text();
    console.error(`\nGoogle respondió ${res.status}:\n${text}\n`);
    if (text.includes("classId") || res.status === 404) {
      console.error("Parece que falta la clase. Corré primero:");
      console.error("  npx tsx scripts/google-create-class.ts\n");
    }
    process.exit(1);
  }

  /* --- El link para guardar --------------------------------------------- */

  // JWT flaco: solo id y classId. El objeto ya existe en el servidor, así que
  // Google usa ese e ignora lo que venga acá adentro. Meter la tarjeta entera
  // pasaría los 1800 caracteres seguros y el link se rompería.
  const claims = {
    iss: clientEmail,
    aud: "google",
    typ: "savetowallet",
    iat: Math.floor(Date.now() / 1000),
    origins: [siteUrl],
    payload: {
      loyaltyObjects: [{ id: objectIdFull, classId: classIdFull }],
    },
  };

  const signed = jwt.sign(claims, privateKey, { algorithm: "RS256" });
  const saveUrl = `https://pay.google.com/gp/v/save/${signed}`;

  mkdirSync(resolve(process.cwd(), "tmp"), { recursive: true });
  const htmlPath = resolve(process.cwd(), "tmp/guardar-tarjeta.html");
  writeFileSync(
    htmlPath,
    `<!doctype html>
<html lang="es-AR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guardar tarjeta de prueba</title>
<style>
  body { font-family: system-ui, sans-serif; background: #faf9f7; color: #1a1714;
         display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 24px; }
  .box { max-width: 420px; text-align: center; }
  h1 { font-size: 22px; margin: 0 0 8px; }
  p { color: #56504a; line-height: 1.5; }
  a.save { display: inline-block; margin: 24px 0; }
  a.save img { height: 56px; }
  code { font-size: 12px; word-break: break-all; color: #8a8279; }
</style>
</head>
<body>
  <div class="box">
    <h1>${cfg.issuerName}</h1>
    <p>Tarjeta de prueba con ${stamps} de ${total} sellos.<br>
       Abrí esta página desde un Android para guardarla.</p>
    <a class="save" href="${saveUrl}">
      <img src="https://developers.google.com/static/wallet/images/branding/add-to-wallet-button-primary.png"
           alt="Añadir a Google Wallet">
    </a>
    <p style="font-size:13px">Si el botón no carga, usá este link:</p>
    <code>${saveUrl}</code>
  </div>
</body>
</html>`,
    "utf8"
  );

  console.log("\n" + "─".repeat(60));
  console.log("  Tarjeta demo lista");
  console.log("─".repeat(60));
  console.log(`
  Objeto:  ${objectIdFull}
  Sellos:  ${stamps} de ${total}
  ${heroUri ? `Grilla:  ${heroUri}` : "Grilla:  (omitida, el sitio no está en HTTPS público)"}

  Para verla en tu celular, mandate este link por WhatsApp y abrilo
  desde un Android:

${saveUrl}

  También quedó una página lista para abrir:
  ${htmlPath}

  Si al guardar te dice que no tenés permiso, agregá tu cuenta de Google
  como cuenta de prueba en la consola: Google Wallet API → Test accounts.
`);
}

main().catch((err) => {
  console.error("\nError:", err);
  process.exit(1);
});
