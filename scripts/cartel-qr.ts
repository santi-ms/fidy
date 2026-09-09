/**
 * Pega el QR de verdad encima de un arte hecho afuera.
 *
 *   npx tsx --env-file=.env.local scripts/cartel-qr.ts arte.png cafe-martinez
 *   npx tsx --env-file=.env.local scripts/cartel-qr.ts arte.png cafe-martinez --pos abajo-derecha --qr 42
 *
 * POR QUÉ EXISTE.
 *
 * El arte del cartel se diseña afuera, con ChatGPT o con quien sea, y ahí
 * aparece el problema: un modelo de imágenes NO puede dibujar un código QR que
 * funcione. Dibuja algo que se parece —cuadraditos, tres ojos en las esquinas—
 * y no decodifica, porque un QR no es un dibujo sino un cálculo: máscara,
 * corrección Reed-Solomon y patrones de alineación. Se ve perfecto y ninguna
 * cámara lo lee. Y eso se descubre con doscientos carteles impresos.
 *
 * Entonces el arte se genera con un hueco y acá se le pega el código real, el
 * mismo que sirve /api/qr/{slug}.
 *
 * LO QUE ESTE SCRIPT GARANTIZA, Y QUE A MANO SE PIERDE.
 *
 *   · La zona de silencio. La norma pide cuatro módulos en blanco alrededor.
 *     Acá siempre se dibuja una tarjeta blanca abajo del código, así que no
 *     importa qué tan oscuro sea el fondo del arte: el borde queda.
 *   · El tamaño impreso. Se pide en milímetros, no en píxeles, porque lo que
 *     decide si una cámara lee es cuántos milímetros mide el módulo en el
 *     papel. Por defecto 40 mm de lado en un cartel de 15 x 10.
 *   · Los 300 puntos por pulgada, escritos en el archivo. Sin eso la imprenta
 *     lo interpreta a 72 y te lo imprime tres veces más grande o te avisa que
 *     "está en baja".
 *   · Que el código salga intacto. Compara el cuadrado pegado contra el
 *     original píxel por píxel, y después lo DECODIFICA con un lector, dos
 *     veces: en el archivo grande y achicado a lo que ve una cámara a 40 cm.
 *     Si no lee, corta, en vez de dejarte un cartel que parece bien.
 *   · Que el comercio exista. Un slug mal tipeado da un cartel impecable que
 *     lleva a una página en blanco.
 *
 * NO HACE FALTA QUE EL ARTE VENGA EN LA MEDIDA JUSTA: se recorta y se escala
 * a 150 x 100 mm tapando el rectángulo, que es como se manda a imprimir.
 */

import "./_env";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { basename, extname, join, dirname } from "node:path";
import sharp from "sharp";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { sql } from "../src/lib/db";

/* -------------------------------------------------------------------------- */
/*  Medidas                                                                    */
/* -------------------------------------------------------------------------- */

/** Puntos por pulgada del archivo final. 300 es lo que pide cualquier imprenta. */
const DPI = 300;

/** El cartel de mostrador: 150 x 100 mm, la medida del atril de acrílico. */
const CARTEL_MM = { ancho: 150, alto: 100 };

/**
 * Cuánto mide el QR impreso, de lado, sin contar el blanco.
 *
 * El piso para que una cámara enganche a la distancia de un brazo son 30 mm.
 * Se usan 40 porque el acrílico brilla y porque el cliente está apurado.
 */
const QR_MM = 40;

/** El blanco que rodea al código, además de la zona de silencio que ya trae. */
const AIRE_MM = 3;

const mmApx = (mm: number) => Math.round((mm / 25.4) * DPI);

/* -------------------------------------------------------------------------- */
/*  Dónde va                                                                   */
/* -------------------------------------------------------------------------- */

type Pos = "abajo-derecha" | "abajo-izquierda" | "arriba-derecha" | "arriba-izquierda" | "derecha" | "izquierda" | "centro";

const POSICIONES: Pos[] = [
  "abajo-derecha", "abajo-izquierda", "arriba-derecha", "arriba-izquierda",
  "derecha", "izquierda", "centro",
];

/** Margen desde el borde del cartel. Menos de esto se lo come el atril. */
const MARGEN_MM = 8;

function ubicar(pos: Pos, ladoPx: number) {
  const W = mmApx(CARTEL_MM.ancho);
  const H = mmApx(CARTEL_MM.alto);
  const m = mmApx(MARGEN_MM);
  const centroX = Math.round((W - ladoPx) / 2);
  const centroY = Math.round((H - ladoPx) / 2);
  const der = W - ladoPx - m;
  const abajo = H - ladoPx - m;

  switch (pos) {
    case "abajo-derecha": return { left: der, top: abajo };
    case "abajo-izquierda": return { left: m, top: abajo };
    case "arriba-derecha": return { left: der, top: m };
    case "arriba-izquierda": return { left: m, top: m };
    case "derecha": return { left: der, top: centroY };
    case "izquierda": return { left: m, top: centroY };
    case "centro": return { left: centroX, top: centroY };
  }
}

/* -------------------------------------------------------------------------- */
/*  Argumentos                                                                 */
/* -------------------------------------------------------------------------- */

interface Opciones {
  arte: string;
  slug: string;
  pos: Pos;
  qrMm: number;
  salida?: string;
  /** Coordenadas explícitas del borde superior izquierdo del blanco, en mm. */
  x?: number;
  y?: number;
}

function leerArgumentos(argv: string[]): Opciones {
  const libres: string[] = [];
  const flags: Record<string, string> = {};

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const nombre = a.slice(2);
      const valor = argv[i + 1];
      if (valor === undefined || valor.startsWith("--")) {
        throw new Error(`A la opción --${nombre} le falta el valor.`);
      }
      flags[nombre] = valor;
      i++;
    } else {
      libres.push(a);
    }
  }

  const [arte, slug] = libres;
  if (!arte || !slug) {
    throw new Error(
      "Faltan datos.\n\n" +
        "  npx tsx --env-file=.env.local scripts/cartel-qr.ts <imagen> <slug> [opciones]\n\n" +
        "Opciones:\n" +
        `  --pos     dónde va el QR: ${POSICIONES.join(", ")}. Por defecto abajo-derecha.\n` +
        "  --qr      cuántos milímetros mide el código de lado. Por defecto 40. Nunca menos de 30.\n" +
        "  --x --y   en vez de --pos, la esquina superior izquierda del blanco, en mm desde el borde.\n" +
        "  --salida  dónde escribir. Por defecto, al lado del original con -listo.png.",
    );
  }

  const pos = (flags.pos ?? "abajo-derecha") as Pos;
  if (!POSICIONES.includes(pos)) {
    throw new Error(`No conozco la posición "${pos}". Las que hay: ${POSICIONES.join(", ")}.`);
  }

  const qrMm = flags.qr ? Number(flags.qr) : QR_MM;
  if (!Number.isFinite(qrMm) || qrMm < 30) {
    throw new Error(
      `Un QR de ${flags.qr} mm no se lee a la distancia de un mostrador. El piso son 30 mm y lo ` +
        "recomendado son 40. Si de verdad lo necesitás más chico, cambiá el piso en este archivo " +
        "y hacé una prueba impresa antes de mandar a imprimir la tanda.",
    );
  }

  return {
    arte,
    slug,
    pos,
    qrMm,
    salida: flags.salida,
    x: flags.x !== undefined ? Number(flags.x) : undefined,
    y: flags.y !== undefined ? Number(flags.y) : undefined,
  };
}

/* -------------------------------------------------------------------------- */

async function main() {
  const o = leerArgumentos(process.argv.slice(2));

  if (!existsSync(o.arte)) throw new Error(`No encuentro la imagen: ${o.arte}`);

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://fidy.com.ar").replace(/\/$/, "");
  const destino = `${siteUrl}/alta/${o.slug}`;

  /*
   * Que el comercio exista. Es una consulta de sólo lectura y evita el error
   * más caro de todos: un slug con un error de tipeo genera un cartel que se
   * ve perfecto, decodifica perfecto, y lleva a una página que no existe. Eso
   * no se descubre hasta que hay doscientos acrílicos en mostradores.
   */
  const encontrados = (await sql()`
    select name from businesses where slug = ${o.slug} limit 1
  `) as Array<{ name: string }>;
  const comercio = encontrados[0];
  if (!comercio) {
    const otros = (await sql()`
      select slug from businesses order by created_at desc limit 12
    `) as Array<{ slug: string }>;
    const lista = otros.map((b) => `  ${b.slug}`).join("\n");
    throw new Error(
      `No hay ningún comercio con el slug "${o.slug}", así que ese cartel llevaría a una ` +
        `página que no existe.\n\nLos que hay:\n${lista}`,
    );
  }

  const W = mmApx(CARTEL_MM.ancho);
  const H = mmApx(CARTEL_MM.alto);
  const airePx = mmApx(AIRE_MM);

  /*
   * El tamaño del código NO es el que se pidió: es el múltiplo entero del
   * módulo más cercano.
   *
   * Un QR es una grilla. Si el ancho en píxeles no es múltiplo de la cantidad
   * de módulos, cada módulo cae en 10,49 píxeles y los bordes salen grises por
   * interpolación. En pantalla no se nota; impreso, la cámara duda en cada
   * transición y la lectura empieza a fallar con poca luz. Pedir 40 mm a 300
   * ppp da 472 píxeles y 472 no es múltiplo de 45, así que se corre a 495, que
   * son 41,9 mm. Un milímetro y medio de más no le molesta a nadie y el dibujo
   * queda con los bordes limpios.
   *
   * La cantidad de módulos depende del largo de la dirección, o sea del slug,
   * así que se le pregunta a la librería en vez de darla por sabida.
   */
  const grilla = QRCode.create(destino, { errorCorrectionLevel: "H" });
  const modulos = grilla.modules.size + 4 * 2; // el dibujo más la zona de silencio
  const objetivoPx = mmApx(o.qrMm);
  // Se redondea para arriba, nunca para abajo: un código un milímetro más
  // grande que el pedido no le molesta a nadie, y uno más chico se paga en
  // lecturas fallidas contra el mostrador.
  const escala = Math.max(1, Math.ceil(objetivoPx / modulos));
  const qrPx = escala * modulos;
  const qrMmReal = (qrPx / DPI) * 25.4;

  if (qrMmReal < 30) {
    throw new Error(
      `Con esa medida el código impreso queda en ${qrMmReal.toFixed(1)} mm y no se lee a la ` +
        "distancia de un mostrador. Pedí 40.",
    );
  }

  const ladoPx = qrPx + airePx * 2;

  /* --- 1. El arte, llevado a la medida del atril ------------------------- */

  const original = sharp(readFileSync(o.arte));
  const meta = await original.metadata();
  if (!meta.width || !meta.height) throw new Error("No pude leer el tamaño de esa imagen.");

  const proporcionArte = meta.width / meta.height;
  const proporcionCartel = CARTEL_MM.ancho / CARTEL_MM.alto;
  const recorte = Math.abs(proporcionArte - proporcionCartel) > 0.02;

  // Aplanado contra blanco. Un archivo que va a imprenta no lleva
  // transparencia: la máquina no sabe qué poner debajo y cada RIP decide algo
  // distinto. Además, si el fondo conserva el canal alfa, el archivo final
  // sale con cuatro canales y la comprobación del final compararía tres contra
  // cuatro, o sea correría los valores y daría distinto siempre.
  const fondo = await sharp(readFileSync(o.arte))
    .resize(W, H, { fit: "cover", position: "centre" })
    .flatten({ background: "#FFFFFF" })
    .toBuffer();

  /* --- 2. El código, generado acá, nunca reescalado ---------------------- */

  // Sin canal alfa, y por eso el `flatten`. El PNG que devuelve la librería
  // trae transparencia; al pegarlo, sharp mezcla cada píxel con lo que hay
  // abajo, y un negro con alfa parcial termina siendo gris. Aplanándolo contra
  // blanco acá, lo que se pega es exactamente lo que se comparó después.
  const qr = await sharp(
    await QRCode.toBuffer(destino, {
      type: "png",
      width: qrPx,
      margin: 4, // la zona de silencio de la norma, además del blanco de abajo
      errorCorrectionLevel: "H",
      color: { dark: "#000000", light: "#FFFFFF" },
    }),
  )
    .flatten({ background: "#FFFFFF" })
    .png()
    .toBuffer();

  // La tarjeta blanca. Es lo que hace que no importe qué hay atrás.
  const blanco = await sharp({
    create: { width: ladoPx, height: ladoPx, channels: 3, background: "#FFFFFF" },
  })
    .png()
    .toBuffer();

  const placa = await sharp(blanco)
    .composite([{ input: qr, left: airePx, top: airePx }])
    .png()
    .toBuffer();

  /* --- 3. Dónde --------------------------------------------------------- */

  let sitio: { left: number; top: number };
  if (o.x !== undefined && o.y !== undefined) {
    sitio = { left: mmApx(o.x), top: mmApx(o.y) };
  } else {
    sitio = ubicar(o.pos, ladoPx);
  }

  if (sitio.left < 0 || sitio.top < 0 || sitio.left + ladoPx > W || sitio.top + ladoPx > H) {
    throw new Error(
      `Con ${qrMmReal.toFixed(1)} mm de código, la placa mide ` +
        `${(qrMmReal + AIRE_MM * 2).toFixed(0)} mm y no entra ahí adentro. ` +
        `El cartel son ${CARTEL_MM.ancho} x ${CARTEL_MM.alto} mm.`,
    );
  }

  /* --- 4. Pegar y escribir ---------------------------------------------- */

  const salida =
    o.salida ??
    join(dirname(o.arte), `${basename(o.arte, extname(o.arte))}-listo.png`);

  const final = await sharp(fondo)
    .composite([{ input: placa, left: sitio.left, top: sitio.top }])
    .withMetadata({ density: DPI })
    .png()
    .toBuffer();

  writeFileSync(salida, final);

  /* --- 5. Comprobar que el código salió intacto -------------------------- */

  // Se recorta del archivo final el mismo cuadrado y se compara contra el
  // original. Si coincide píxel por píxel, lo que se imprime decodifica igual
  // que lo que sirve el sitio. Si no, algo lo tocó y hay que enterarse ahora.
  const pegado = await sharp(final)
    .extract({ left: sitio.left + airePx, top: sitio.top + airePx, width: qrPx, height: qrPx })
    .removeAlpha()
    .raw()
    .toBuffer();

  const patron = await sharp(qr).removeAlpha().raw().toBuffer();

  if (pegado.length !== patron.length) {
    throw new Error(
      `La comprobación no puede correr: el recorte tiene ${pegado.length} valores y el patrón ` +
        `${patron.length}. Son distinta cantidad de canales, así que compararlos daría cualquier cosa.`,
    );
  }

  let distintos = 0;
  for (let i = 0; i < patron.length; i++) {
    if (pegado[i] !== patron[i]) distintos++;
  }
  if (distintos > 0) {
    throw new Error(
      `El código quedó alterado en ${distintos} de ${patron.length} valores. No lo mandes a ` +
        "imprimir así. Suele pasar cuando el tamaño pedido obliga a interpolar.",
    );
  }

  /* --- 6. Leerlo, como lo va a leer un cliente --------------------------- */

  /*
   * Comparar píxeles prueba que el dibujo no se tocó, pero no prueba que se
   * lea. Son cosas distintas: un código puede estar intacto y aun así apuntar
   * a otro lado, o haber quedado tapado. Acá se decodifica de verdad, con el
   * mismo tipo de lector que tiene un celular.
   *
   * Y se hace dos veces. La segunda achica el archivo hasta donde lo ve una
   * cámara común a la distancia de un brazo: si a esa resolución todavía se
   * lee, el cartel aguanta el mostrador. Si sólo se lee en el archivo grande,
   * el código está al límite y conviene agrandarlo antes de gastar la
   * impresión.
   */
  async function leer(imagen: Buffer, ancho?: number): Promise<string | null> {
    const s = ancho ? sharp(imagen).resize({ width: ancho }) : sharp(imagen);
    const { data, info } = await s.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const r = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    return r ? r.data : null;
  }

  const leidoGrande = await leer(final);
  if (leidoGrande !== destino) {
    throw new Error(
      leidoGrande === null
        ? "El código del archivo terminado NO se puede leer. No lo mandes a imprimir."
        : `El código lee "${leidoGrande}" en vez de "${destino}".`,
    );
  }

  // Una cámara de celular a 40 cm ve el cartel de 150 mm con más o menos 900
  // píxeles de ancho. Es una aproximación, no una medición: sirve para
  // detectar el código que está al filo, no para reemplazar la prueba impresa.
  const leidoChico = await leer(final, 900);
  const aguantaLejos = leidoChico === destino;

  /* --- 7. Contar qué pasó ----------------------------------------------- */

  const donde = o.x !== undefined ? `x=${o.x} mm, y=${o.y} mm` : o.pos;

  console.log(`
Listo: ${salida}

  Cartel        ${CARTEL_MM.ancho} x ${CARTEL_MM.alto} mm a ${DPI} ppp  (${W} x ${H} px)
  Código        ${qrMmReal.toFixed(1)} mm de lado, en ${donde}${
    Math.abs(qrMmReal - o.qrMm) > 0.1
      ? `  (pediste ${o.qrMm}; subió para que cada módulo caiga en ${escala} píxeles enteros)`
      : ""
  }
  Blanco        ${AIRE_MM} mm alrededor, más los 4 módulos de la norma
  Comercio      ${comercio.name}
  Apunta a      ${destino}
  Verificado    idéntico al que sirve el sitio, y decodificado: lee la dirección correcta
  A distancia   ${aguantaLejos ? "se lee también achicado a 900 px, como lo ve una cámara a 40 cm" : "NO se lee achicado. Está al filo: subilo con --qr 46 antes de imprimir"}
${recorte ? `
  OJO: el arte venía en otra proporción y se recortó centrado para llegar a
  ${CARTEL_MM.ancho} x ${CARTEL_MM.alto}. Mirá que no se haya comido nada importante de los bordes.` : ""}
  Antes de mandar la tanda a imprimir, imprimí uno y escanealo con un Android
  y con un iPhone, a 40 cm, con la luz que hay en el mostrador.
`);
}

main().catch((e) => {
  console.error(`\n${e.message ?? e}\n`);
  process.exit(1);
});
