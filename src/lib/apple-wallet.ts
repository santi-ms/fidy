/**
 * Apple Wallet · generación y firma de tarjetas .pkpass.
 *
 * Decisiones que no son obvias y conviene no revertir sin leer el porqué:
 *
 * 1. Un solo campo lleva `changeMessage`, y su valor es la frase completa del
 *    último movimiento. Apple dispara la notificación comparando VALORES DE
 *    CAMPO entre la tarjeta vieja y la nueva, así que un cambio de imagen no
 *    avisa nada; pero además, si cambian DOS campos con mensaje a la vez, iOS
 *    descarta los dos y muestra su texto genérico. Ver novedadField().
 *
 * 2. `primaryFields` va vacío. En una storeCard los campos primarios se dibujan
 *    ENCIMA de la imagen del strip, o sea encima de la grilla de sellos.
 *
 * 3. Los colores van en formato `rgb(r, g, b)`. El hexadecimal no está
 *    documentado: algunas versiones de iOS lo toleran y otras no.
 *
 * 4. El certificado intermedio tiene que ser el WWDR **G4**. El viejo venció en
 *    febrero de 2023, y firmar con él produce un archivo que se arma bien, se
 *    descarga bien, y el iPhone se niega a abrir sin decir por qué. Es la causa
 *    número uno de "no me abre la tarjeta".
 *
 * 5. `sharingProhibited: true`. Sin esto, un cliente con 9 de 10 sellos le pasa
 *    la tarjeta a cinco amigos por AirDrop.
 */

import { PKPass } from "passkit-generator";
import { serverEnv } from "./env";
import type { CardContext } from "./db";
import { usadosDelMes } from "./db";
import { cardFace } from "./loyalty";
import { leerFoto, derivar } from "./foto";
import { textoLegible, aRgb } from "./colores";
import {
  stampGridForApple,
  stampGridSobreFoto,
  STRIP_APPLE_3X,
  type StampIcon,
} from "./stamp-image";

/* -------------------------------------------------------------------------- */
/*  Certificados                                                               */
/* -------------------------------------------------------------------------- */

function certificates() {
  return {
    wwdr: serverEnv.appleWwdrPem,
    signerCert: serverEnv.appleCertPem,
    signerKey: serverEnv.appleKeyPem,
    signerKeyPassphrase: serverEnv.appleKeyPassphrase || undefined,
  };
}

/* -------------------------------------------------------------------------- */
/*  Color                                                                      */
/* -------------------------------------------------------------------------- */

/** #1C1A17 → "rgb(28, 26, 23)". Apple no documenta el formato hexadecimal. */
export function toRgbString(hex: string): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Blanco o negro, el que contraste con el fondo. */
/**
 * Apple pide los colores en `rgb(r, g, b)` y no en hexadecimal.
 *
 * El cálculo NO vive acá: sale de `textoLegible`, que es el mismo que usan el
 * panel, el cartel y la página de la tarjeta. Antes había dos fórmulas
 * parecidas —una acá y otra en el color guardado en la base— y un comercio con
 * fondo claro terminaba con letras blancas en la web y negras en el iPhone.
 */
function readableOn(hex: string): string {
  const { r, g, b } = aRgb(textoLegible(hex));
  return `rgb(${r}, ${g}, ${b})`;
}

/* -------------------------------------------------------------------------- */
/*  Imágenes del bundle                                                        */
/* -------------------------------------------------------------------------- */

export interface PassImages {
  /** Obligatoria. Sin icon.png el iPhone no abre la tarjeta y no explica nada. */
  icon: Buffer;
  icon2x?: Buffer;
  icon3x?: Buffer;
  logo?: Buffer;
  logo2x?: Buffer;
  logo3x?: Buffer;
  /** Grilla de sellos, 1125x369 para storeCard con campos abajo. */
  strip3x?: Buffer;
}

/* -------------------------------------------------------------------------- */
/*  Construcción del pase                                                      */
/* -------------------------------------------------------------------------- */

export interface BuildPassOptions {
  ctx: CardContext;
  images: PassImages;
  /** Base del web service, sin barra final. Debe ser HTTPS en producción. */
  webServiceUrl: string;
  /** Ícono de los sellos. */
  stampIcon?: StampIcon;
}

/**
 * Arma y firma el .pkpass. Devuelve el archivo listo para servir.
 */
export async function buildPass(opts: BuildPassOptions): Promise<Buffer> {
  const { ctx, images, webServiceUrl } = opts;
  const { card, program, customer, business } = ctx;

  // Apple exige que el token tenga al menos 16 caracteres, y si no lo cumple
  // rechaza el pase con un error que no menciona el largo por ningún lado.
  // Se comprueba acá para que el problema se lea de una en los registros, en
  // vez de aparecer como "falta el tipo de pase" tres capas más abajo.
  if (!card.auth_token || card.auth_token.length < 16) {
    throw new Error(
      `La tarjeta ${card.serial} tiene un token de ${card.auth_token?.length ?? 0} ` +
        `caracteres y Apple exige 16 como mínimo. Regeneralo antes de emitir.`
    );
  }

  const face = cardFace(card, program, await usadosDelMes(program, card.id));
  const bg = business.brand_color || "#111111";

  const passJson: Record<string, unknown> = {
    formatVersion: 1,
    passTypeIdentifier: serverEnv.applePassTypeId,
    teamIdentifier: serverEnv.appleTeamId,
    // Tiene que ser string. Si va como número, falla en silencio.
    serialNumber: String(card.serial),

    organizationName: business.name,
    description: `Tarjeta de fidelidad de ${business.name}`,
    logoText: business.name,

    backgroundColor: toRgbString(bg),
    foregroundColor: readableOn(bg),
    labelColor: readableOn(bg),

    sharingProhibited: true,
    suppressStripShine: true,

    webServiceURL: webServiceUrl,
    authenticationToken: card.auth_token,

    barcodes: [
      {
        format: "PKBarcodeFormatQR",
        message: card.serial,
        messageEncoding: "iso-8859-1",
        altText: card.serial,
      },
    ],

    storeCard: {
      // El contador va acá: es lo que se ve en la pila colapsada de Wallet,
      // y es el campo cuyo cambio dispara la notificación.
      headerFields: [
        {
          key: "counter",
          label: face.primaryLabel.toUpperCase(),
          value: face.primaryValue,
          textAlignment: "PKTextAlignmentRight",
        },
      ],
      // Vacío a propósito: se dibujarían encima de la grilla de sellos.
      primaryFields: [],
      secondaryFields: [
        {
          key: "member",
          label: "CLIENTE",
          value: firstName(customer.name),
        },
      ],
      auxiliaryFields: [
        {
          key: "status",
          label: face.secondaryLabel.toUpperCase(),
          value: face.secondaryValue,
        },
      ],
      backFields: backFields(ctx),
    },
  };

  // Geo-notificaciones. Tope duro de 10 ubicaciones por tarjeta.
  const locations: Array<Record<string, unknown>> = [];
  if (business.lat != null && business.lng != null) {
    locations.push({
      latitude: business.lat,
      longitude: business.lng,
      relevantText: `Estás cerca de ${business.name}`,
    });
  }
  if (locations.length) {
    passJson.locations = locations.slice(0, 10);
    passJson.maxDistance = 150;
  }

  /* --- Bundle ----------------------------------------------------------- */

  const files: Record<string, Buffer> = {
    "pass.json": Buffer.from(JSON.stringify(passJson), "utf8"),
    "icon.png": images.icon,
  };

  if (images.icon2x) files["icon@2x.png"] = images.icon2x;
  if (images.icon3x) files["icon@3x.png"] = images.icon3x;
  if (images.logo) files["logo.png"] = images.logo;
  if (images.logo2x) files["logo@2x.png"] = images.logo2x;
  if (images.logo3x) files["logo@3x.png"] = images.logo3x;
  if (images.strip3x) files["strip@3x.png"] = images.strip3x;

  const pass = new PKPass(files, certificates());
  return pass.getAsBuffer();
}

/* -------------------------------------------------------------------------- */
/*  Textos                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * El texto que lee el cliente cuando la tarjeta cambia.
 *
 * Es el ÚNICO campo del pase con `changeMessage`, y eso no es una preferencia
 * de diseño: cuando cambian dos campos con mensaje a la vez, iOS descarta los
 * dos y muestra su propio texto genérico, "La tarjeta de tienda cambió". Antes
 * el contador y el campo de abajo tenían mensaje, y como los dos se calculan a
 * partir de la misma variable era imposible que cambiara uno solo. El mensaje
 * propio no se mostraba nunca.
 *
 * Además, al ser el valor del campo y no una plantilla fija, la frase puede
 * cambiar según lo que pasó: sumar un sello y ganar el premio ya no comparten
 * texto.
 */
function novedadField(card: CardContext["card"]): Record<string, unknown> {
  return {
    key: "novedad",
    label: "Última novedad",
    value: card.last_message ?? "Tu tarjeta está activa.",
    changeMessage: "%@",
  };
}

function firstName(full: string): string {
  const parts = full.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 16);
  return `${parts[0]} ${parts[1][0]}.`.slice(0, 16);
}

function backFields(ctx: CardContext): Array<Record<string, unknown>> {
  const { program, business, card } = ctx;
  const fields: Array<Record<string, unknown>> = [novedadField(card)];

  if (program.type === "stamps" && program.stamps_required) {
    fields.push({
      key: "howto",
      label: "Cómo funciona",
      value:
        `Sumá un sello por cada compra. Al llegar a ${program.stamps_required}, ` +
        `${program.reward_text ?? "te llevás tu premio"}. ` +
        `Mostrá el código QR en la caja.`,
    });
  } else if (program.description) {
    fields.push({ key: "howto", label: "Cómo funciona", value: program.description });
  }

  fields.push({ key: "code", label: "Tu código", value: card.serial });

  if (business.address) {
    fields.push({
      key: "address",
      label: "Dónde",
      value: [business.address, business.city].filter(Boolean).join(", "),
    });
  }

  if (business.phone) {
    fields.push({
      key: "phone",
      label: "Contacto",
      value: business.phone,
      dataDetectorTypes: ["PKDataDetectorTypePhoneNumber"],
    });
  }

  fields.push({
    key: "privacy",
    label: "Tus datos",
    value:
      "Tus datos se usan solo para este programa de fidelidad. " +
      "Podés pedir la baja o la eliminación de tus datos cuando quieras " +
      "escribiéndole al comercio. Ley 25.326 de Protección de Datos Personales.",
  });

  return fields;
}

/* -------------------------------------------------------------------------- */
/*  Grilla de sellos para el strip                                             */
/* -------------------------------------------------------------------------- */

/**
 * La franja del pase.
 *
 * Tres casos, y el primero es el que importa:
 *
 *   · Sellos CON foto — la foto va de fondo y los sellos encima, con un velo
 *     negro en el medio. Es la única forma de tener las dos cosas: la franja de
 *     una tarjeta de sellos es el producto —el cliente la abre para ver cuántos
 *     le faltan— así que tapar los sellos con la foto sería cambiar la única
 *     información útil por decoración. Con el velo se leen las dos.
 *   · Sellos sin foto — la grilla sobre el color de la marca, como siempre.
 *   · Los otros cinco tipos — la foto sola. No hay grilla que dibujar, así que
 *     esa franja estaba vacía.
 */
export async function stripFor(
  ctx: CardContext,
  icon?: StampIcon
): Promise<Buffer | undefined> {
  const foto = await leerFoto(ctx.business.slug);

  if (ctx.program.type === "stamps") {
    const grilla = {
      earned: ctx.card.stamps,
      total: ctx.program.stamps_required ?? 10,
      background: ctx.business.brand_color || "#111111",
      icon: icon ?? ctx.program.stamp_icon,
    };
    return foto
      ? stampGridSobreFoto({ ...grilla, ...STRIP_APPLE_3X, foto: foto.blob })
      : stampGridForApple(grilla);
  }

  if (!foto) return undefined;
  // El pase se arma con la medida 3x: el iPhone la baja de escala solo, y al
  // revés se ve borrosa en las pantallas buenas.
  return derivar(foto.blob, "apple3x");
}
