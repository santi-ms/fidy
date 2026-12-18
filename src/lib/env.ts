/**
 * Variables de entorno, leídas y validadas en un solo lugar.
 *
 * Regla: nada de `process.env.LO_QUE_SEA` desperdigado por el código. Si falta
 * una variable, queremos enterarnos al arrancar con un mensaje claro, no con un
 * `undefined` que revienta tres capas más abajo cuando un cliente está
 * escaneando un QR en el mostrador.
 */

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(
      `Falta la variable de entorno ${name}. ` +
        `Copiá .env.example a .env.local y completala, o bajá los valores ` +
        `reales con "npx vercel env pull .env.local". ` +
        `Los pasos completos están en docs/DESARROLLO.md, sección "Cómo arrancar".`
    );
  }
  return value.trim();
}

function optional(name: string, fallback = ""): string {
  return (process.env[name] ?? fallback).trim();
}

/* -------------------------------------------------------------------------- */
/*  Público (llega al navegador)                                               */
/* -------------------------------------------------------------------------- */

export const publicEnv = {
  /** URL base del sitio, sin barra final. Ej: https://tumarca.com.ar */
  siteUrl: optional("NEXT_PUBLIC_SITE_URL", "http://localhost:3000").replace(/\/$/, ""),
  brandName: optional("NEXT_PUBLIC_BRAND_NAME", "Fidy"),
};

/* -------------------------------------------------------------------------- */
/*  Servidor                                                                   */
/* -------------------------------------------------------------------------- */

export const serverEnv = {
  /** Cadena de conexión de Neon. */
  get databaseUrl() {
    return required("DATABASE_URL");
  },

  /* --- Google Wallet ---------------------------------------------------- */

  /** Issuer ID numérico de la consola de Google Wallet. */
  get googleIssuerId() {
    return required("GOOGLE_WALLET_ISSUER_ID");
  },
  /** Email de la service account (…@….iam.gserviceaccount.com). */
  get googleClientEmail() {
    return required("GOOGLE_WALLET_CLIENT_EMAIL");
  },
  /**
   * Clave privada de la service account.
   * En .env.local va entre comillas y con los saltos como \n literales;
   * acá los devolvemos a saltos reales.
   */
  get googlePrivateKey() {
    return required("GOOGLE_WALLET_PRIVATE_KEY").replace(/\\n/g, "\n");
  },

  /* --- Apple Wallet ----------------------------------------------------- */

  /** Ej: pass.com.tumarca.fidelidad */
  get applePassTypeId() {
    return required("APPLE_PASS_TYPE_ID");
  },
  /** Team ID de 10 caracteres del Apple Developer Program. */
  get appleTeamId() {
    return required("APPLE_TEAM_ID");
  },
  /** Certificado del Pass Type ID, en PEM, codificado en base64. */
  get appleCertPem() {
    return Buffer.from(required("APPLE_CERT_PEM_BASE64"), "base64").toString("utf8");
  },
  /** Clave privada del certificado, en PEM, codificada en base64. */
  get appleKeyPem() {
    return Buffer.from(required("APPLE_KEY_PEM_BASE64"), "base64").toString("utf8");
  },
  /** Certificado intermedio WWDR de Apple, en PEM, codificado en base64. */
  get appleWwdrPem() {
    return Buffer.from(required("APPLE_WWDR_PEM_BASE64"), "base64").toString("utf8");
  },
  /** Passphrase de la clave privada, si la tiene. */
  get appleKeyPassphrase() {
    return optional("APPLE_KEY_PASSPHRASE");
  },

  /* --- Operación -------------------------------------------------------- */

  /** Secreto para autenticar los cron jobs de campañas. */
  get cronSecret() {
    return required("CRON_SECRET");
  },
};

/** ¿Está configurado Google Wallet? Sirve para degradar la UI sin romper. */
export function hasGoogleWallet(): boolean {
  return Boolean(
    process.env.GOOGLE_WALLET_ISSUER_ID &&
      process.env.GOOGLE_WALLET_CLIENT_EMAIL &&
      process.env.GOOGLE_WALLET_PRIVATE_KEY
  );
}

/**
 * ¿Está abierta el alta autoservicio?
 *
 * Apagada por defecto, y a propósito. El formulario público existe y está
 * desplegado, pero cada alta que entra por ahí crea una clase en Google Wallet
 * que después no se puede borrar. Mientras la cuenta esté bajo revisión de
 * acceso de publicación, eso se prende recién cuando Google contesta.
 *
 * Para prenderlo: `NEXT_PUBLIC_AUTOSERVICIO=1` en Vercel, y redesplegar.
 *
 * Va con prefijo público porque la portada también la mira, para decidir si
 * muestra el botón de "empezar solo" o el de WhatsApp.
 */
export function autoservicioActivo(): boolean {
  return process.env.NEXT_PUBLIC_AUTOSERVICIO === "1";
}

/** ¿Está configurado Apple Wallet? */
export function hasAppleWallet(): boolean {
  return Boolean(
    process.env.APPLE_PASS_TYPE_ID &&
      process.env.APPLE_TEAM_ID &&
      process.env.APPLE_CERT_PEM_BASE64 &&
      process.env.APPLE_KEY_PEM_BASE64 &&
      process.env.APPLE_WWDR_PEM_BASE64
  );
}
