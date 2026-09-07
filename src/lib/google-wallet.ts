/**
 * Google Wallet · emisión y actualización de tarjetas de fidelidad.
 *
 * Decisiones de diseño, todas con motivo:
 *
 * 1. Usamos `google-auth-library` + `fetch` en vez del paquete `googleapis`.
 *    El monolito pesa cientos de megas y revienta el límite de bundle de
 *    Vercel; acá solo necesitamos un token OAuth y cuatro endpoints REST.
 *
 * 2. Pre-insertamos la clase y el objeto por REST, y el JWT del botón lleva
 *    únicamente { id, classId }. Google documenta que el largo seguro de un
 *    JWT codificado es de 1800 caracteres, porque termina dentro de una URL.
 *    Una tarjeta real con imágenes y módulos de texto lo supera sin esfuerzo.
 *    El quickstart de Google mete todo adentro del JWT: sirve para su demo y
 *    se rompe en producción.
 *
 * 3. La cuenta de sellos vive en `loyaltyPoints.balance` como string ("7 / 10").
 *    No es decorativo: de todos los campos del objeto, solo cinco pueden
 *    disparar una notificación push, y este es el único con forma de sello.
 *
 * 4. La URL del heroImage incluye la cantidad de sellos. Google cachea las
 *    imágenes por URL en su CDN, así que si servimos siempre la misma URL con
 *    bytes distintos, el cliente sigue viendo la grilla vieja durante días.
 */

import { GoogleAuth } from "google-auth-library";
import jwt from "jsonwebtoken";
import { serverEnv, publicEnv } from "./env";

const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const SCOPE = "https://www.googleapis.com/auth/wallet_object.issuer";
const SAVE_URL = "https://pay.google.com/gp/v/save";

/** Google recomienda 10 s de timeout: su p99 de latencia ronda los 5 s. */
const TIMEOUT_MS = 10_000;

/* -------------------------------------------------------------------------- */
/*  Autenticación                                                              */
/* -------------------------------------------------------------------------- */

let authClient: GoogleAuth | null = null;

function auth(): GoogleAuth {
  if (!authClient) {
    authClient = new GoogleAuth({
      credentials: {
        client_email: serverEnv.googleClientEmail,
        private_key: serverEnv.googlePrivateKey,
      },
      scopes: [SCOPE],
    });
  }
  return authClient;
}

export class GoogleWalletError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: string
  ) {
    super(message);
    this.name = "GoogleWalletError";
  }
}

async function api<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> {
  const client = await auth().getClient();
  const { token } = await client.getAccessToken();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${API}/${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    if (!res.ok) {
      throw new GoogleWalletError(
        `Google Wallet respondió ${res.status} en ${init.method ?? "GET"} ${path}`,
        res.status,
        text
      );
    }
    return (text ? JSON.parse(text) : {}) as T;
  } finally {
    clearTimeout(timer);
  }
}

/* -------------------------------------------------------------------------- */
/*  Identificadores                                                            */
/* -------------------------------------------------------------------------- */

/** ID de clase: {issuerId}.{sufijo}. Inmutable, y no se puede borrar nunca. */
export function classId(suffix: string): string {
  return `${serverEnv.googleIssuerId}.${sanitize(suffix)}`;
}

/** ID de objeto: {issuerId}.{sufijo}. Único entre todos los del emisor. */
export function objectId(suffix: string): string {
  return `${serverEnv.googleIssuerId}.${sanitize(suffix)}`;
}

/** Google solo acepta alfanuméricos, punto, guion y guion bajo. */
function sanitize(s: string): string {
  return s.replace(/[^a-zA-Z0-9._-]/g, "-");
}

/* -------------------------------------------------------------------------- */
/*  Tipos                                                                      */
/* -------------------------------------------------------------------------- */

export interface LoyaltyClassInput {
  /** Sufijo estable, uno por programa. Ej: "cafe-rivadavia-sellos". */
  suffix: string;
  /** Nombre del comercio, visible en la tarjeta. */
  issuerName: string;
  /** Nombre del programa. Ej: "Tarjeta de sellos". */
  programName: string;
  /** Logo cuadrado, mínimo 660x660, HTTPS. Se recorta en círculo. */
  logoUri: string;
  /** Color de fondo #rrggbb. */
  backgroundColor?: string;
  /** Imagen de portada por defecto (1032x812). */
  heroUri?: string;
  homepageUri?: string;
  phone?: string;
  mapUri?: string;
  /** Cómo funciona el programa, para el reverso. */
  termsHeader?: string;
  termsBody?: string;
  /** Sucursales para geo-notificaciones. Máximo 10. */
  locations?: Array<{ lat: number; lng: number }>;
  /** Etiqueta de la fila de nivel, si el programa usa niveles. */
  tierLabel?: string;
}

export interface LoyaltyObjectInput {
  /** Sufijo único de la tarjeta. Usamos el serial. */
  suffix: string;
  classSuffix: string;
  /** Nombre del cliente. Unos 20 caracteres visibles. */
  accountName: string;
  /** Código legible corto. */
  accountId: string;
  /** Etiqueta del contador. Ej: "Sellos". */
  pointsLabel: string;
  /** Valor mostrado. Ej: "7 de 10". Es lo que dispara el push. */
  pointsValue: string;
  /** Segunda métrica opcional. Ej: saldo o nivel. */
  secondaryLabel?: string;
  secondaryValue?: string;
  /** Lo que se codifica en el QR. */
  barcodeValue: string;
  /** Texto bajo el código. */
  barcodeAltText?: string;
  /** Imagen de la grilla de sellos, con la URL versionada por estado. */
  heroUri?: string;
  /** Agrupa las tarjetas del mismo comercio en la billetera. */
  groupingId?: string;
  extraText?: Array<{ id: string; header: string; body: string }>;
}

/* -------------------------------------------------------------------------- */
/*  Clases                                                                     */
/* -------------------------------------------------------------------------- */

export function buildLoyaltyClass(input: LoyaltyClassInput): Record<string, unknown> {
  const cls: Record<string, unknown> = {
    id: classId(input.suffix),
    issuerName: input.issuerName,
    programName: input.programName,
    programLogo: {
      sourceUri: { uri: input.logoUri },
      contentDescription: {
        defaultValue: { language: "es-AR", value: `Logo de ${input.issuerName}` },
      },
    },
    // El estado pasa solo a APPROVED; no hay revisión humana de la clase.
    // Ojo: una vez que sale de "draft" no se puede volver atrás.
    reviewStatus: "UNDER_REVIEW",
    countryCode: "AR",
    multipleDevicesAndHoldersAllowedStatus: "ONE_USER_ALL_DEVICES",
  };

  if (input.backgroundColor) cls.hexBackgroundColor = input.backgroundColor;

  /*
   * La franja del comercio.
   *
   * El `else` es la parte que importa y costó un bug real. PATCH deja
   * intactos los campos que no van en el cuerpo, así que cuando el comercio
   * BORRABA su foto y acá simplemente no mandábamos heroImage, la clase se
   * quedaba con la imagen vieja apuntando a una dirección que ya devolvía 404.
   * El comercio veía "listo, la quitamos" en su panel y sus clientes seguían
   * con la franja anterior, hasta que Google no la pudiera bajar más.
   *
   * Mandar null explícito es lo que la borra del lado de ellos.
   */
  cls.heroImage = input.heroUri ? { sourceUri: { uri: input.heroUri } } : null;

  if (input.homepageUri) {
    cls.homepageUri = { uri: input.homepageUri, description: "Sitio web" };
  }

  const links: Array<Record<string, unknown>> = [];
  if (input.homepageUri)
    links.push({ id: "web", uri: input.homepageUri, description: "Sitio web" });
  if (input.phone)
    links.push({ id: "tel", uri: `tel:${input.phone}`, description: "Llamanos" });
  if (input.mapUri)
    links.push({ id: "map", uri: input.mapUri, description: "Cómo llegar" });
  if (links.length) cls.linksModuleData = { uris: links };

  if (input.termsBody) {
    cls.textModulesData = [
      {
        id: "terms",
        header: input.termsHeader ?? "Cómo funciona",
        body: input.termsBody,
      },
    ];
  }

  // Geo-notificaciones. Va en merchantLocations, NO en locations:
  // el campo `locations` está deprecado y no dispara nada, aunque casi todos
  // los tutoriales viejos digan lo contrario. Google define el radio, no vos.
  if (input.locations?.length) {
    cls.merchantLocations = input.locations
      .slice(0, 10)
      .map((l) => ({ latitude: l.lat, longitude: l.lng }));
  }

  cls.accountNameLabel = "Cliente";
  cls.accountIdLabel = "Código";
  if (input.tierLabel) cls.rewardsTierLabel = input.tierLabel;

  return cls;
}

export async function createClass(input: LoyaltyClassInput) {
  return api("loyaltyClass", { method: "POST", body: buildLoyaltyClass(input) });
}

export async function getClass(suffix: string) {
  return api(`loyaltyClass/${classId(suffix)}`);
}

/** Crea la clase, o la actualiza si ya existía. */
export async function upsertClass(input: LoyaltyClassInput) {
  const body = buildLoyaltyClass(input);
  try {
    await getClass(input.suffix);
    return await api(`loyaltyClass/${classId(input.suffix)}`, {
      method: "PATCH",
      body,
    });
  } catch (err) {
    if (err instanceof GoogleWalletError && err.status === 404) {
      return api("loyaltyClass", { method: "POST", body });
    }
    throw err;
  }
}

/* -------------------------------------------------------------------------- */
/*  Objetos                                                                    */
/* -------------------------------------------------------------------------- */

export function buildLoyaltyObject(input: LoyaltyObjectInput): Record<string, unknown> {
  const obj: Record<string, unknown> = {
    id: objectId(input.suffix),
    classId: classId(input.classSuffix),
    state: "ACTIVE",
    accountId: input.accountId,
    accountName: input.accountName,
    loyaltyPoints: {
      label: input.pointsLabel,
      balance: { string: input.pointsValue },
    },
    barcode: {
      type: "QR_CODE",
      value: input.barcodeValue,
      renderEncoding: "UTF_8",
      ...(input.barcodeAltText ? { alternateText: input.barcodeAltText } : {}),
    },
  };

  if (input.secondaryValue) {
    obj.secondaryLoyaltyPoints = {
      label: input.secondaryLabel ?? "",
      balance: { string: input.secondaryValue },
    };
  }

  if (input.heroUri) {
    obj.heroImage = {
      sourceUri: { uri: input.heroUri },
      contentDescription: {
        defaultValue: { language: "es-AR", value: input.pointsValue },
      },
    };
  }

  if (input.groupingId) {
    obj.groupingInfo = { groupingId: input.groupingId, sortIndex: 1 };
  }

  if (input.extraText?.length) obj.textModulesData = input.extraText;

  return obj;
}

export async function createObject(input: LoyaltyObjectInput) {
  return api("loyaltyObject", { method: "POST", body: buildLoyaltyObject(input) });
}

export async function getObject(suffix: string) {
  return api<{ hasUsers?: boolean; state?: string }>(`loyaltyObject/${objectId(suffix)}`);
}

/** Crea el objeto si no existe. Idempotente: sirve para reintentos. */
export async function ensureObject(input: LoyaltyObjectInput) {
  try {
    return await getObject(input.suffix);
  } catch (err) {
    if (err instanceof GoogleWalletError && err.status === 404) {
      return createObject(input);
    }
    throw err;
  }
}

export interface UpdateStateInput {
  suffix: string;
  pointsLabel: string;
  pointsValue: string;
  secondaryLabel?: string;
  secondaryValue?: string;
  heroUri?: string;
  /** Disparar notificación en el celular del cliente. */
  notify?: boolean;
}

/**
 * Actualiza el estado de una tarjeta.
 *
 * Usa PATCH y no UPDATE: UPDATE reemplaza el recurso entero y borra todo campo
 * que no vaya en el cuerpo. Ojo con los arrays: PATCH tampoco los fusiona, los
 * reemplaza, así que nunca mandes un array parcial.
 *
 * `notifyPreference` es efímero. No queda guardado: hay que mandarlo en cada
 * request donde quieras que suene el teléfono.
 */
export async function updateObjectState(input: UpdateStateInput) {
  const body: Record<string, unknown> = {
    loyaltyPoints: {
      label: input.pointsLabel,
      balance: { string: input.pointsValue },
    },
  };

  if (input.secondaryValue) {
    body.secondaryLoyaltyPoints = {
      label: input.secondaryLabel ?? "",
      balance: { string: input.secondaryValue },
    };
  }

  if (input.heroUri) {
    body.heroImage = { sourceUri: { uri: input.heroUri } };
  }

  if (input.notify) body.notifyPreference = "NOTIFY";

  return api(`loyaltyObject/${objectId(input.suffix)}`, { method: "PATCH", body });
}

/**
 * Manda un mensaje con notificación push.
 *
 * Mejor mecanismo que el notifyPreference del PATCH: acá controlás el texto,
 * y no depende de que hayas tocado uno de los cinco campos que Google admite
 * como disparadores.
 *
 * Límite duro: 3 notificaciones por tarjeta cada 24 horas, sumando ambos
 * mecanismos. Un cliente que compra cuatro veces en un día recibe tres.
 */
export async function sendMessage(
  suffix: string,
  header: string,
  body: string,
  messageId?: string
) {
  return api(`loyaltyObject/${objectId(suffix)}/addMessage`, {
    method: "POST",
    body: {
      message: {
        header,
        body,
        id: messageId ?? `m-${Date.now()}`,
        messageType: "TEXT_AND_NOTIFY",
      },
    },
  });
}

/** Baja de una tarjeta. No existe delete: se marca como expirada. */
export async function expireObject(suffix: string) {
  return api(`loyaltyObject/${objectId(suffix)}`, {
    method: "PATCH",
    body: { state: "EXPIRED" },
  });
}

/* -------------------------------------------------------------------------- */
/*  Botón "Añadir a Google Wallet"                                             */
/* -------------------------------------------------------------------------- */

/**
 * Link para guardar la tarjeta.
 *
 * El JWT lleva solo { id, classId } y ronda los 600 caracteres. El objeto ya
 * tiene que existir: si el ID está creado, Google usa el del servidor e ignora
 * lo que venga adentro del JWT. Por eso tocar el botón dos veces no duplica
 * nada.
 */
export function saveUrl(objectSuffix: string, classSuffix: string): string {
  const claims = {
    iss: serverEnv.googleClientEmail,
    aud: "google",
    typ: "savetowallet",
    iat: Math.floor(Date.now() / 1000),
    origins: [publicEnv.siteUrl],
    payload: {
      loyaltyObjects: [
        { id: objectId(objectSuffix), classId: classId(classSuffix) },
      ],
    },
  };

  const token = jwt.sign(claims, serverEnv.googlePrivateKey, { algorithm: "RS256" });

  if (token.length > 1800) {
    // No debería pasar con un JWT flaco, pero si alguien agrega campos acá
    // conviene enterarse en desarrollo y no por un cliente que no puede
    // guardar la tarjeta.
    console.warn(
      `[google-wallet] JWT de ${token.length} caracteres; el límite seguro es 1800.`
    );
  }

  return `${SAVE_URL}/${token}`;
}

/* -------------------------------------------------------------------------- */
/*  URL de la imagen de sellos, versionada                                     */
/* -------------------------------------------------------------------------- */

/**
 * URL de la grilla de sellos para un estado concreto.
 *
 * El número de sellos va en la ruta a propósito. Google cachea las imágenes
 * por URL en su CDN: si servimos /hero/ABC.png y le cambiamos los bytes, el
 * cliente sigue viendo la grilla vieja. Cambiando la URL, no hay caché que
 * valga.
 */
export function heroUrl(
  serial: string,
  state: number | string,
  icon: string = "circle",
  /**
   * Versión de la foto del comercio. Va en la RUTA, no en la query.
   *
   * Desde que la grilla se dibuja encima de la foto del local, el estado solo
   * ya no identifica la imagen: con siete sellos y dos fotos distintas hay dos
   * franjas distintas en la misma dirección. Sin esto, el comercio cambia la
   * foto y sus clientes siguen viendo la vieja hasta que sumen un sello más.
   */
  fotoVersion: number = 0
): string {
  // El ícono también va en la dirección, por el mismo motivo que el estado:
  // si un comercio cambia de taza a estrella y la URL no cambia, sus clientes
  // siguen viendo la taza hasta que a Google se le caiga el caché.
  return `${publicEnv.siteUrl}/api/hero/${serial}/${state}-${fotoVersion}.png?icon=${icon}`;
}
