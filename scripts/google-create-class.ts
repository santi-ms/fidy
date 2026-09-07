/**
 * Crea (o actualiza) la clase de tarjeta en Google Wallet.
 *
 *   npx tsx scripts/google-create-class.ts
 *
 * Esto cubre uno de los dos requisitos para pedir acceso de publicación:
 * tener al menos una Passes Class creada. El otro es completar el Perfil de
 * Negocio con un perfil de pagos, que se hace a mano en la consola.
 *
 * Los datos salen de config/demo-program.json. Editá ese archivo primero.
 */

import "./_env";
import { readFileSync } from "fs";
import { resolve } from "path";

const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const SCOPE = "https://www.googleapis.com/auth/wallet_object.issuer";

interface Config {
  suffix: string;
  issuerName: string;
  programName: string;
  backgroundColor?: string;
  logoUri?: string;
  heroUri?: string;
  homepageUri?: string;
  phone?: string;
  mapUri?: string;
  termsHeader?: string;
  termsBody?: string;
  locations?: Array<{ lat: number; lng: number; name?: string }>;
}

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
  if (!token) throw new Error("Google no devolvió token de acceso.");
  return token;
}

async function main() {
  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID;
  if (!issuerId) {
    console.error(
      "\nFalta GOOGLE_WALLET_ISSUER_ID.\nCorré primero: npx tsx scripts/google-check.ts\n"
    );
    process.exit(1);
  }

  const cfgPath = resolve(process.cwd(), "config/demo-program.json");
  const cfg = JSON.parse(readFileSync(cfgPath, "utf8")) as Config;

  if (!cfg.logoUri) {
    console.error(
      "\nFalta logoUri en config/demo-program.json.\n\n" +
        "Google necesita una imagen en HTTPS público, cuadrada, de al menos\n" +
        "660x660. Sin logo la tarjeta sale rota y la revisión se traba.\n\n" +
        "Si todavía no tenés dónde alojarla, ponela en la carpeta public/ del\n" +
        "proyecto y usá la URL del sitio desplegado.\n"
    );
    process.exit(1);
  }

  if (cfg.logoUri.startsWith("http://") || cfg.logoUri.includes("localhost")) {
    console.error(
      "\nlogoUri tiene que ser HTTPS público. Google no descarga http ni localhost.\n"
    );
    process.exit(1);
  }

  const id = `${issuerId}.${cfg.suffix.replace(/[^a-zA-Z0-9._-]/g, "-")}`;

  const body: Record<string, unknown> = {
    id,
    issuerName: cfg.issuerName,
    programName: cfg.programName,
    programLogo: {
      sourceUri: { uri: cfg.logoUri },
      contentDescription: {
        defaultValue: { language: "es-AR", value: `Logo de ${cfg.issuerName}` },
      },
    },
    reviewStatus: "UNDER_REVIEW",
    countryCode: "AR",
    multipleDevicesAndHoldersAllowedStatus: "ONE_USER_ALL_DEVICES",
    accountNameLabel: "Cliente",
    accountIdLabel: "Código",
  };

  if (cfg.backgroundColor) body.hexBackgroundColor = cfg.backgroundColor;
  if (cfg.heroUri) body.heroImage = { sourceUri: { uri: cfg.heroUri } };
  if (cfg.homepageUri)
    body.homepageUri = { uri: cfg.homepageUri, description: "Sitio web" };

  const links: Array<Record<string, unknown>> = [];
  if (cfg.homepageUri)
    links.push({ id: "web", uri: cfg.homepageUri, description: "Sitio web" });
  if (cfg.phone) links.push({ id: "tel", uri: `tel:${cfg.phone}`, description: "Llamanos" });
  if (cfg.mapUri) links.push({ id: "map", uri: cfg.mapUri, description: "Cómo llegar" });
  if (links.length) body.linksModuleData = { uris: links };

  if (cfg.termsBody) {
    body.textModulesData = [
      { id: "terms", header: cfg.termsHeader ?? "Cómo funciona", body: cfg.termsBody },
    ];
  }

  // Geo-notificaciones: va en merchantLocations. El campo `locations` está
  // deprecado y no dispara nada, aunque los tutoriales viejos digan otra cosa.
  if (cfg.locations?.length) {
    if (cfg.locations.length > 10) {
      console.warn(
        `\nAviso: ${cfg.locations.length} sucursales, pero Google acepta 10 como máximo.\n` +
          "Se usan las primeras 10.\n"
      );
    }
    body.merchantLocations = cfg.locations
      .slice(0, 10)
      .map((l) => ({ latitude: l.lat, longitude: l.lng }));
  }

  const t = await token();
  const headers = {
    Authorization: `Bearer ${t}`,
    "Content-Type": "application/json",
  };

  // ¿Ya existe?
  const existing = await fetch(`${API}/loyaltyClass/${id}`, { headers });

  let res: Response;
  if (existing.ok) {
    console.log(`\nLa clase ${id} ya existe. Actualizando...`);
    res = await fetch(`${API}/loyaltyClass/${id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify(body),
    });
  } else if (existing.status === 404) {
    console.log(`\nCreando la clase ${id}...`);
    res = await fetch(`${API}/loyaltyClass`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  } else {
    console.error(`\nError consultando la clase: ${existing.status}`);
    console.error(await existing.text());
    process.exit(1);
  }

  const text = await res.text();
  if (!res.ok) {
    console.error(`\nGoogle respondió ${res.status}:\n${text}\n`);
    if (text.includes("logo") || text.includes("image")) {
      console.error("Suele ser la imagen del logo: revisá que sea HTTPS, pública,");
      console.error("sin redirecciones y de al menos 660x660.\n");
    }
    process.exit(1);
  }

  const created = JSON.parse(text) as { id: string; reviewStatus?: string };

  console.log("\n" + "─".repeat(60));
  console.log(`  Clase lista: ${created.id}`);
  console.log(`  Estado: ${created.reviewStatus ?? "—"}`);
  console.log("─".repeat(60));
  console.log(`
  Ya cumplís el requisito de tener una clase creada.

  Para pedir acceso de publicación te falta:

    1. Completar el Perfil de Negocio en la consola de Google Pay & Wallet,
       incluido el perfil de pagos con los datos de tu empresa (CUIT, razón
       social, domicilio). Este paso es el que más demora: arrancalo ya.

    2. En la consola, sección Google Wallet API, tocar el botón
       "Request publishing access".

  Mientras tanto la cuenta está en modo demo: las tarjetas funcionan igual,
  pero solo las pueden guardar las cuentas de Google que agregues como
  cuentas de prueba, y salen con el cartel [TEST ONLY].

  Cuando Google apruebe, el cartel desaparece solo de todas las tarjetas ya
  emitidas. No hay que volver a emitir nada.

  Siguiente paso, para ver la tarjeta en tu celular:
    npx tsx scripts/google-demo-card.ts
`);
}

main().catch((err) => {
  console.error("\nError:", err);
  process.exit(1);
});
