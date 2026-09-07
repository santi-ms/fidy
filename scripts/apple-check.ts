/**
 * Verifica los certificados de Apple Wallet.
 *
 *   npx tsx scripts/apple-check.ts
 *
 * Chequea lo que después falla en silencio: que el intermedio sea el G4, que
 * el certificado no esté vencido, que la clave privada abra con la contraseña,
 * y que el Team ID y el Pass Type ID coincidan con lo que dice el certificado.
 *
 * Además arma un .pkpass de prueba y lo firma, que es la única forma de saber
 * de verdad si la cadena está bien.
 */

import "./_env";
import { X509Certificate, createPrivateKey } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

function ok(m: string) {
  console.log(`  \x1b[32mOK\x1b[0m   ${m}`);
}
function bad(m: string) {
  console.log(`  \x1b[31mFALLA\x1b[0m ${m}`);
}
function warn(m: string) {
  console.log(`  \x1b[33mAVISO\x1b[0m ${m}`);
}
function info(m: string) {
  console.log(`       \x1b[2m${m}\x1b[0m`);
}

function decode(name: string): string | null {
  const raw = process.env[name];
  if (!raw) return null;
  try {
    const pem = Buffer.from(raw, "base64").toString("utf8");
    return pem.includes("-----BEGIN") ? pem : null;
  } catch {
    return null;
  }
}

async function main() {
  console.log("\nVerificación de Apple Wallet\n" + "─".repeat(60));

  let fail = false;

  /* 1. Variables ----------------------------------------------------------- */

  const passTypeId = process.env.APPLE_PASS_TYPE_ID?.trim();
  const teamId = process.env.APPLE_TEAM_ID?.trim();
  const passphrase = process.env.APPLE_KEY_PASSPHRASE ?? "";

  if (!passTypeId) {
    bad("Falta APPLE_PASS_TYPE_ID");
    fail = true;
  } else if (!passTypeId.startsWith("pass.")) {
    bad(`APPLE_PASS_TYPE_ID debe empezar con "pass.", llegó "${passTypeId}"`);
    fail = true;
  } else {
    ok(`Pass Type ID: ${passTypeId}`);
  }

  if (!teamId) {
    bad("Falta APPLE_TEAM_ID");
    fail = true;
  } else if (teamId.length !== 10) {
    warn(`APPLE_TEAM_ID suele tener 10 caracteres, este tiene ${teamId.length}`);
  } else {
    ok(`Team ID: ${teamId}`);
  }

  const certPem = decode("APPLE_CERT_PEM_BASE64");
  const keyPem = decode("APPLE_KEY_PEM_BASE64");
  const wwdrPem = decode("APPLE_WWDR_PEM_BASE64");

  if (!certPem) {
    bad("APPLE_CERT_PEM_BASE64 vacío o mal codificado");
    info("Generalo con: base64 -w0 certs/signerCert.pem");
    fail = true;
  }
  if (!keyPem) {
    bad("APPLE_KEY_PEM_BASE64 vacío o mal codificado");
    fail = true;
  }
  if (!wwdrPem) {
    bad("APPLE_WWDR_PEM_BASE64 vacío o mal codificado");
    fail = true;
  }

  if (fail) {
    console.log("\nVer docs/SETUP-APPLE-WALLET.md\n");
    process.exit(1);
  }

  /* 2. Certificado de firma ------------------------------------------------ */

  console.log("─".repeat(60));

  let cert: X509Certificate;
  try {
    cert = new X509Certificate(certPem!);
  } catch (err) {
    bad(`No se pudo leer el certificado: ${(err as Error).message}`);
    process.exit(1);
  }

  const now = new Date();
  const validTo = new Date(cert.validTo);
  const daysLeft = Math.round((validTo.getTime() - now.getTime()) / 86400000);

  if (validTo < now) {
    bad(`El certificado venció el ${validTo.toLocaleDateString("es-AR")}`);
    info("Con el certificado vencido no podés firmar tarjetas NI mandar notificaciones.");
    info("Emitir uno nuevo contra el mismo Pass Type ID.");
    fail = true;
  } else if (daysLeft < 30) {
    warn(`El certificado vence en ${daysLeft} días (${validTo.toLocaleDateString("es-AR")})`);
    info("Renovalo ya: al vencer se cortan la firma y el push a la vez.");
  } else {
    ok(`Certificado válido hasta ${validTo.toLocaleDateString("es-AR")} (${daysLeft} días)`);
  }

  // El subject trae el Pass Type ID en el UID y el Team ID en el OU.
  const subject = cert.subject;
  const uidMatch = subject.match(/UID=([^\n,]+)/);
  const ouMatch = subject.match(/OU=([^\n,]+)/);

  if (uidMatch) {
    const certPassType = uidMatch[1].trim();
    if (certPassType === passTypeId) {
      ok(`El Pass Type ID coincide con el certificado`);
    } else {
      bad(`El certificado es para "${certPassType}" pero configuraste "${passTypeId}"`);
      fail = true;
    }
  }

  if (ouMatch) {
    const certTeam = ouMatch[1].trim();
    if (certTeam === teamId) {
      ok(`El Team ID coincide con el certificado`);
    } else {
      bad(`El certificado es del equipo "${certTeam}" pero configuraste "${teamId}"`);
      info(`Corregí APPLE_TEAM_ID a: ${certTeam}`);
      fail = true;
    }
  }

  /* 3. Intermedio WWDR ----------------------------------------------------- */

  console.log("─".repeat(60));

  const issuer = cert.issuer.replace(/\n/g, ", ");
  if (/OU=G4/.test(issuer)) {
    ok("El certificado viene del intermedio G4, que es el correcto");
  } else {
    bad("El certificado NO viene del intermedio G4");
    info(`Emisor: ${issuer}`);
    info("Es la causa más común de que el iPhone no abra la tarjeta.");
    fail = true;
  }

  try {
    const wwdr = new X509Certificate(wwdrPem!);
    const wwdrValidTo = new Date(wwdr.validTo);
    if (wwdrValidTo < now) {
      bad(`El intermedio que cargaste venció el ${wwdrValidTo.toLocaleDateString("es-AR")}`);
      info("Descargá el G4: https://www.apple.com/certificateauthority/AppleWWDRCAG4.cer");
      fail = true;
    } else if (!/G4/.test(wwdr.subject)) {
      bad(`El intermedio cargado no es el G4: ${wwdr.subject.replace(/\n/g, ", ")}`);
      fail = true;
    } else {
      ok(`Intermedio G4, válido hasta ${wwdrValidTo.toLocaleDateString("es-AR")}`);
    }
  } catch (err) {
    bad(`No se pudo leer el intermedio: ${(err as Error).message}`);
    fail = true;
  }

  /* 4. Clave privada ------------------------------------------------------- */

  console.log("─".repeat(60));

  try {
    const key = createPrivateKey({
      key: keyPem!,
      passphrase: passphrase || undefined,
    });
    ok(`Clave privada legible (${key.asymmetricKeyType?.toUpperCase()})`);

    if (!cert.checkPrivateKey(key)) {
      bad("La clave privada NO corresponde a este certificado");
      info("Se mezclaron archivos de dos emisiones distintas.");
      fail = true;
    } else {
      ok("La clave privada corresponde al certificado");
    }
  } catch (err) {
    const msg = (err as Error).message;
    bad(`No se pudo abrir la clave privada: ${msg}`);
    if (msg.includes("bad decrypt") || msg.includes("passphrase")) {
      info("La contraseña de APPLE_KEY_PASSPHRASE no coincide con la del archivo.");
    }
    fail = true;
  }

  if (fail) {
    console.log("\nCorregí lo de arriba antes de seguir.\n");
    process.exit(1);
  }

  /* 5. Firma de prueba ----------------------------------------------------- */

  console.log("─".repeat(60));
  console.log("  Firmando una tarjeta de prueba...");

  try {
    const { PKPass } = await import("passkit-generator");
    const sharp = (await import("sharp")).default;

    const icon = await sharp({
      create: { width: 29, height: 29, channels: 4, background: "#1C1A17" },
    })
      .png()
      .toBuffer();

    const passJson = {
      formatVersion: 1,
      passTypeIdentifier: passTypeId,
      teamIdentifier: teamId,
      serialNumber: "PRUEBA0001",
      organizationName: "Prueba",
      description: "Tarjeta de prueba",
      backgroundColor: "rgb(28, 26, 23)",
      foregroundColor: "rgb(255, 255, 255)",
      storeCard: {
        headerFields: [{ key: "c", label: "SELLOS", value: "7 de 10" }],
        primaryFields: [],
        secondaryFields: [],
        auxiliaryFields: [],
        backFields: [],
      },
    };

    const pass = new PKPass(
      {
        "pass.json": Buffer.from(JSON.stringify(passJson)),
        "icon.png": icon,
      },
      {
        wwdr: wwdrPem!,
        signerCert: certPem!,
        signerKey: keyPem!,
        signerKeyPassphrase: passphrase || undefined,
      }
    );
    pass.type = "storeCard";

    const buf = pass.getAsBuffer();

    mkdirSync(resolve(process.cwd(), "tmp"), { recursive: true });
    const out = resolve(process.cwd(), "tmp/prueba.pkpass");
    writeFileSync(out, buf);

    ok(`Tarjeta firmada correctamente (${(buf.length / 1024).toFixed(1)} KB)`);
    console.log("\n" + "─".repeat(60));
    console.log(`
  Todo en orden.

  Quedó una tarjeta de prueba en:
    ${out}

  Mandátela por mail a un iPhone y abrila. Si abre, la cadena de
  certificados está bien y ya podés emitir tarjetas de verdad.

  Recordá que las notificaciones necesitan que el sitio esté en un
  dominio HTTPS público. Con localhost el iPhone ni se registra.
`);
  } catch (err) {
    bad(`No se pudo firmar: ${(err as Error).message}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("\nError inesperado:", err);
  process.exit(1);
});
