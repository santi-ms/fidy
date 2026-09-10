/**
 * Pega el QR de verdad encima de un arte hecho afuera.
 *
 *   npm run cartel:qr -- arte.png --codigo K7M3PQ      (reasignable: lo normal)
 *   npm run cartel:qr -- arte.png cafe-martinez        (fijo a ese comercio)
 *
 * CUÁL DE LOS DOS. Con --codigo, adentro del QR va /q/K7M3PQ, que es un cartel
 * sin dueño: se le asigna un comercio desde el panel de agencia DESPUÉS de
 * imprimir, y se le cambia cuando haga falta. Es lo que permite mandar a
 * imprimir una tanda antes de tener vendidos los locales, y recuperar el
 * acrílico de uno que cierra. Con el slug va /alta/{slug} directo, que queda
 * casado con ese comercio para siempre: sirve para el cartel que el propio
 * comercio imprime en papel.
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
 *   · Que el código salga intacto Y SE LEA. Compara el cuadrado pegado contra
 *     el original píxel por píxel, y después lo DECODIFICA con un lector de
 *     verdad: a tamaño completo, y bajando por una escalera de reducciones
 *     hasta ver dónde deja de leerse. Si no lee, corta, en vez de dejarte un
 *     cartel que parece bien.
 *   · Que el destino exista. Un código o un slug mal tipeado da un cartel
 *     impecable que lleva a una página en blanco.
 *
 * NO HACE FALTA QUE EL ARTE VENGA EN LA MEDIDA JUSTA: se recorta y se escala a
 * la medida del atril tapando el rectángulo, que es como se manda a imprimir.
 * La orientación sale del arte: si viene más alto que ancho, el cartel es
 * vertical.
 */

import "./_env";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { basename, extname, join, dirname } from "node:path";
import sharp from "sharp";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { sql } from "../src/lib/db";
import { crearCarteles } from "../src/lib/carteles";
import { buscarHueco, radioDePlaca, ubicarPlaca } from "../src/lib/hueco-del-arte";
import {
  DPI,
  FORMATOS,
  QR_MM,
  QR_MM_MINIMO,
  formatoQueMejorCalza,
  medidaCartel,
  medirQR,
  medirQRaCaja,
  mmApx,
  type FormatoId,
} from "../src/lib/qr-medidas";

/** Blanco extra alrededor del código, además de la zona de silencio. */
const AIRE_MM = 3;

/* -------------------------------------------------------------------------- */
/*  Medidas                                                                    */
/* -------------------------------------------------------------------------- */

/*
 * Las medidas viven en src/lib/qr-medidas.ts, compartidas con el panel de
 * agencia. Estuvieron duplicadas acá y no puede volver a pasar: dos copias de
 * una cuenta terminan siendo dos cuentas distintas, y eso se descubre con
 * carteles de dos tamaños ya impresos.
 */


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

function ubicar(pos: Pos, ladoPx: number, W: number, H: number) {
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
  /** El comercio, cuando el cartel nace casado con uno. */
  slug?: string;
  /** El código del cartel, cuando nace sin dueño y se asigna después. */
  codigo?: string;
  /** Cuántos carteles nuevos fabricar de una, cada uno con su propio código. */
  tanda?: number;
  /** Nota para acordarse de la tanda: "los del lote de septiembre". */
  nota?: string;
  pos: Pos;
  /** True si la posición la pidió el usuario, en vez de venir por defecto. */
  posExplicita: boolean;
  qrMm: number;
  /** Los milímetros que se pidieron a mano, si se pidieron. */
  qrMmExplicito?: number;
  /** Medida del cartel. Si no se pide, se propone la que le calza al arte. */
  formato?: FormatoId;
  salida?: string;
  /** Blanco extra alrededor, en mm. Sin pedir, depende de si el arte trae recuadro. */
  aire?: number;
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
  const codigo = flags.codigo;
  const tanda = flags.tanda !== undefined ? Number(flags.tanda) : undefined;

  const formato = flags.formato as FormatoId | undefined;
  if (formato !== undefined && !(formato in FORMATOS)) {
    throw new Error(
      `No conozco la medida "${formato}". Las que hay: ${Object.keys(FORMATOS).join(", ")}.`,
    );
  }

  const elegidos = [slug, codigo, tanda].filter((x) => x !== undefined && x !== "").length;
  if (elegidos > 1) {
    throw new Error(
      "Elegí uno solo: el slug del comercio, --codigo, o --tanda. Son tres direcciones " +
        "distintas y adentro del QR entra una.",
    );
  }

  if (tanda !== undefined && (!Number.isInteger(tanda) || tanda < 1 || tanda > 200)) {
    throw new Error("La tanda va de 1 a 200 carteles.");
  }

  if (tanda !== undefined && flags.salida) {
    throw new Error(
      "Con --tanda no va --salida: cada cartel necesita su propio archivo, porque cada uno " +
        "lleva un código distinto. Los nombres salen del código.",
    );
  }

  if (!arte || (!slug && !codigo && tanda === undefined)) {
    throw new Error(
      "Faltan datos.\n\n" +
        "  npm run cartel:qr -- <imagen> --codigo K7M3PQ     (cartel reasignable)\n" +
        "  npm run cartel:qr -- <imagen> cafe-martinez       (cartel de ese comercio)\n\n" +
        "Con --codigo el QR apunta a /q/{codigo}, que se puede reasignar desde el panel de\n" +
        "agencia después de imprimir. Con el slug apunta a /alta/{slug} y queda fijo.\n\n" +
        "Opciones:\n" +
        `  --pos     dónde va el QR: ${POSICIONES.join(", ")}. Por defecto abajo-derecha.\n` +
        "  --qr      milímetros del símbolo, sin el blanco. Por defecto 40. Nunca menos de 30.\n" +
        "  --x --y   en vez de --pos, la esquina superior izquierda de la placa, en mm.\n" +
        "  --aire    blanco extra alrededor, en mm. Por defecto 3. Bajalo si el arte ya\n" +
        "            trae su propio recuadro blanco.\n" +
        "  --salida  dónde escribir. Por defecto, al lado del original con -listo.png.",
    );
  }

  const pos = (flags.pos ?? "abajo-derecha") as Pos;
  const posExplicita = flags.pos !== undefined;
  if (!POSICIONES.includes(pos)) {
    throw new Error(`No conozco la posición "${pos}". Las que hay: ${POSICIONES.join(", ")}.`);
  }

  const qrMm = flags.qr ? Number(flags.qr) : QR_MM;
  if (!Number.isFinite(qrMm) || qrMm < 26) {
    throw new Error(
      `Un QR de ${flags.qr} mm no se lee a la distancia de un mostrador. El piso son 30 mm y lo ` +
        "recomendado son 40. Si de verdad lo necesitás más chico, cambiá el piso en este archivo " +
        "y hacé una prueba impresa antes de mandar a imprimir la tanda.",
    );
  }

  return {
    arte,
    slug,
    codigo,
    tanda,
    formato,
    nota: flags.nota,
    pos,
    posExplicita,
    qrMm,
    qrMmExplicito: flags.qr !== undefined ? qrMm : undefined,
    salida: flags.salida,
    aire: flags.aire !== undefined ? Number(flags.aire) : undefined,
    x: flags.x !== undefined ? Number(flags.x) : undefined,
    y: flags.y !== undefined ? Number(flags.y) : undefined,
  };
}

/* -------------------------------------------------------------------------- */

async function main() {
  const o = leerArgumentos(process.argv.slice(2));

  if (!existsSync(o.arte)) throw new Error(`No encuentro la imagen: ${o.arte}`);

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://fidy.com.ar").replace(/\/$/, "");

  interface Trabajo {
    destino: string;
    rotulo: string;
    salida: string;
  }

  const carpeta = o.salida ? dirname(o.salida) : dirname(o.arte);
  const base = basename(o.arte, extname(o.arte));

  /*
   * Qué carteles hay que armar.
   *
   * UN CARTEL ES UNA PIEZA, NO UN DISEÑO. Cada acrílico lleva su propio código
   * adentro del QR, así que imprimir veinte copias del mismo archivo da veinte
   * acrílicos que mandan al mismo comercio: exactamente lo que estábamos
   * evitando al sacar el slug del código. Por eso `--tanda 20` fabrica veinte
   * códigos y escribe veinte archivos, uno por pieza.
   *
   * Antes de generar nada se comprueba que el destino exista, porque el error
   * más caro es el que no se ve: un código o un slug mal tipeado da un cartel
   * impecable, que decodifica impecable, y lleva a una página en blanco. Eso se
   * descubre con los acrílicos ya repartidos.
   */
  const trabajos: Trabajo[] = [];

  if (o.tanda) {
    const codigos = await crearCarteles(o.tanda, o.nota);
    for (const cod of codigos) {
      trabajos.push({
        destino: `${siteUrl}/q/${cod}`,
        rotulo: `cartel ${cod}, sin asignar todavía`,
        salida: join(carpeta, `${base}-${cod}.png`),
      });
    }
    console.log(`Fabriqué ${codigos.length} códigos nuevos, todos sin asignar.\n`);
  } else if (o.codigo) {
    const cod = o.codigo.trim().toUpperCase();
    const filas = (await sql()`
      select c.codigo, b.name as nombre
        from carteles c
        left join businesses b on b.id = c.business_id
       where c.codigo = ${cod}
       limit 1
    `) as Array<{ codigo: string; nombre: string | null }>;
    if (filas.length === 0) {
      throw new Error(
        `No existe el cartel "${cod}". Los códigos se generan con --tanda, o en el panel de ` +
          "agencia, en Carteles y stickers. Imprimir uno inventado da un acrílico que no " +
          "lleva a ningún lado.",
      );
    }
    // Sin asignar NO es un error: es el caso normal cuando se imprime la tanda
    // antes de venderla.
    trabajos.push({
      destino: `${siteUrl}/q/${cod}`,
      rotulo: filas[0].nombre
        ? `cartel ${cod}, hoy asignado a ${filas[0].nombre}`
        : `cartel ${cod}, todavía sin asignar`,
      salida: o.salida ?? join(carpeta, `${base}-${cod}.png`),
    });
  } else {
    const encontrados = (await sql()`
      select name from businesses where slug = ${o.slug} limit 1
    `) as Array<{ name: string }>;
    if (encontrados.length === 0) {
      const otros = (await sql()`
        select slug from businesses order by created_at desc limit 12
      `) as Array<{ slug: string }>;
      const lista = otros.map((b) => `  ${b.slug}`).join("\n");
      throw new Error(
        `No hay ningún comercio con el slug "${o.slug}", así que ese cartel llevaría a una ` +
          `página que no existe.\n\nLos que hay:\n${lista}`,
      );
    }
    trabajos.push({
      destino: `${siteUrl}/alta/${o.slug}`,
      rotulo: `${encontrados[0].name} (fijo, no se puede reasignar)`,
      salida: o.salida ?? join(carpeta, `${base}-listo.png`),
    });
  }

  /* --- La medida del cartel ---------------------------------------------- */

  const meta = await sharp(readFileSync(o.arte)).metadata();
  if (!meta.width || !meta.height) throw new Error("No pude leer el tamaño de esa imagen.");

  // Si no se pidió una, se propone la que mejor le calza al arte. Es una
  // sugerencia: el que manda es el atril que está sobre la mesa, y eso la
  // imagen no lo sabe.
  const formato = o.formato ?? formatoQueMejorCalza(meta.width, meta.height);
  const CARTEL_MM = medidaCartel(formato);

  const W = mmApx(CARTEL_MM.ancho);
  const H = mmApx(CARTEL_MM.alto);

  /*
   * El arte casi siempre trae un recuadro donde va el código: un QR falso, o un
   * cuadrado blanco vacío. Se lo busca UNA vez, sobre el arte ya llevado a la
   * medida del cartel, para taparlo entero. Si la placa que pegamos no coincide
   * con la que trae el arte, asoma un borde y se ve como un parche pegado
   * encima, que es exactamente el problema que esto resuelve.
   */
  const arteEnMedida = await sharp(readFileSync(o.arte))
    .resize(W, H, { fit: "cover", position: "centre" })
    .flatten({ background: "#FFFFFF" })
    .toBuffer();
  const crudo = await sharp(arteEnMedida).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const hueco = buscarHueco(crudo.data, crudo.info.width, crudo.info.height, crudo.info.channels);

  /*
   * El aire por defecto depende de si el arte ya trae su recuadro.
   *
   * Cuando lo trae, el diseño ya reservó el blanco y midió el hueco entre el
   * texto y el borde: sumarle tres milímetros más por lado engorda la placa
   * hasta pisar el título. Cuando no lo trae, el código cae sobre el fondo
   * pelado y ese aire es lo que lo despega. Se puede forzar con --aire.
   */
  const aireMm = o.aire ?? (hueco ? 0 : AIRE_MM);
  const airePx = mmApx(aireMm);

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
  for (const t of trabajos) {
    const grilla = QRCode.create(t.destino, { errorCorrectionLevel: "H" });

    /*
     * Cuánto mide el código, si no lo pidieron a mano.
     *
     * Cuando el arte trae recuadro, la placa mide EXACTAMENTE ese recuadro. El
     * diseñador ya decidió el tamaño y el lugar; agrandarla le cambia la
     * composición al cartel. Antes el tamaño por defecto era 40 mm fijos y por
     * dos décimas de milímetro —el recuadro daba 29,8 y el piso eran 30— la
     * placa se agrandaba un veinte por ciento y arruinaba el diseño.
     *
     * El piso sigue existiendo, pero como aviso y no como ley: entre 26 y 30 mm
     * se avisa y se sigue, porque quien decide de verdad es la prueba de
     * lectura del final. Por debajo de 26 se corta.
     */
    const medida =
      o.qrMmExplicito === undefined && hueco
        ? // El lado mayor, no el menor: el ancho sale de la corrida más larga y
          // es exacto, mientras que el alto se sigue por una columna del borde
          // y queda corto por las tapas redondeadas. En este arte el recuadro
          // es de 437 x 432 y se medía 437 x 381; tomar el menor daba un
          // símbolo de 25 mm en vez de 30,7.
          medirQRaCaja(grilla.modules.size, Math.max(hueco.ancho, hueco.alto))
        : medirQR(grilla.modules.size, o.qrMmExplicito ?? o.qrMm);
    const qrPx = medida.imagenPx;
    const escala = medida.escala;
    const qrMmReal = medida.imagenMm; // la imagen entera, con el blanco
    const simboloMm = medida.simboloMm; // el dibujo, que es lo que se mide

    if (simboloMm < 26) {
      throw new Error(
        `Con esa medida el símbolo impreso queda en ${simboloMm.toFixed(1)} mm y no se lee a la ` +
          `distancia de un mostrador. Lo recomendado son ${QR_MM_MINIMO}.`,
      );
    }
    const apretado = simboloMm < QR_MM_MINIMO;

    // La placa: lo que necesita el código, pero nunca más chica que el recuadro
    // que ya trae el arte. Si fuera más chica quedaría un anillo del recuadro
    // viejo asomando alrededor.
    const minimoPorElArte = hueco ? Math.max(hueco.ancho, hueco.alto) : 0;
    const ladoPx = Math.max(qrPx + airePx * 2, minimoPorElArte);
    const qrDentro = Math.round((ladoPx - qrPx) / 2);

    /* --- 1. El arte, llevado a la medida del atril ------------------------- */

    const proporcionArte = meta.width / meta.height;
    const proporcionCartel = CARTEL_MM.ancho / CARTEL_MM.alto;
    const recorte = Math.abs(proporcionArte - proporcionCartel) > 0.02;

    // Aplanado contra blanco. Un archivo que va a imprenta no lleva
    // transparencia: la máquina no sabe qué poner debajo y cada RIP decide algo
    // distinto. Además, si el fondo conserva el canal alfa, el archivo final
    // sale con cuatro canales y la comprobación del final compararía tres contra
    // cuatro, o sea correría los valores y daría distinto siempre.
    const fondo = arteEnMedida;

    /* --- 2. El código, generado acá, nunca reescalado ---------------------- */

    // Sin canal alfa, y por eso el `flatten`. El PNG que devuelve la librería
    // trae transparencia; al pegarlo, sharp mezcla cada píxel con lo que hay
    // abajo, y un negro con alfa parcial termina siendo gris. Aplanándolo contra
    // blanco acá, lo que se pega es exactamente lo que se comparó después.
    const qr = await sharp(
      await QRCode.toBuffer(t.destino, {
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

    /*
     * La tarjeta blanca, con las esquinas redondeadas.
     *
     * El blanco es lo que hace que no importe qué hay atrás: la zona de
     * silencio queda aunque el arte sea negro. El redondeo es lo que hace que
     * no parezca pegada. Los modelos de imágenes dibujan el recuadro del QR con
     * las esquinas redondeadas, así que una placa cuadrada encima deja las
     * cuatro puntas del recuadro viejo asomando y se ve el parche. Con el mismo
     * redondeo, la placa pasa por parte del diseño.
     *
     * Va por SVG porque necesita alfa: las esquinas tienen que quedar
     * transparentes para que se vea el arte debajo.
     */
    /*
     * La tarjeta blanca, con las esquinas redondeadas.
     *
     * El blanco es lo que hace que no importe qué hay atrás: la zona de
     * silencio queda aunque el arte sea negro. El redondeo es lo que hace que
     * no parezca pegada: los modelos de imágenes dibujan el recuadro del QR con
     * las esquinas redondeadas, y una placa cuadrada encima deja las cuatro
     * puntas del recuadro viejo asomando. Con el mismo redondeo pasa por parte
     * del diseño.
     *
     * EL RECORTE VA AL FINAL, sobre el conjunto, y no sobre el fondo. Primero
     * lo hice al revés —fondo redondeado y el QR encima— y no se veía nada: sin
     * aire extra el QR mide lo mismo que la placa y su propio blanco tapaba las
     * esquinas recortadas. `dest-in` recorta el alfa de todo lo que ya está
     * compuesto.
     *
     * Y el radio no puede pasarse del blanco que rodea al dibujo, o el recorte
     * empezaría a comerse módulos del código.
     */
    const margenBlanco = qrDentro + 4 * escala;
    const radio = Math.min(radioDePlaca(ladoPx), margenBlanco);

    const cuadrada = await sharp({
      create: { width: ladoPx, height: ladoPx, channels: 4, background: "#ffffff" },
    })
      .composite([{ input: qr, left: qrDentro, top: qrDentro }])
      .png()
      .toBuffer();

    const mascara = Buffer.from(
      `<svg width="${ladoPx}" height="${ladoPx}" xmlns="http://www.w3.org/2000/svg">` +
        `<rect width="${ladoPx}" height="${ladoPx}" rx="${radio}" ry="${radio}" fill="#ffffff"/></svg>`,
    );

    const placa = await sharp(cuadrada)
      .composite([{ input: mascara, blend: "dest-in" }])
      .png()
      .toBuffer();

    /* --- 3. Borrar el recuadro viejo --------------------------------------- */

    /*
     * Antes de poner la placa, se borra el recuadro que traía el arte.
     *
     * Taparlo no alcanza y ya lo probé dos veces: la placa nueva es más grande
     * y además se corre para no meterse en el título, así que siempre queda un
     * borde del recuadro viejo asomando por algún lado. Se pinta con el color
     * del fondo, un poco más grande que el recuadro para llevarse también el
     * borde suavizado.
     */
    let lienzo = fondo;
    if (hueco?.seguroBorrar) {
      /*
       * El margen del borrado se limita al aire que hay de cada lado.
       *
       * El rectángulo ya viene agrandado para llevarse las tapas redondeadas,
       * así que acá sólo hace falta un poco más por el borde suavizado. Y
       * nunca más que `libre`, porque más allá de eso empieza el diseño: con un
       * margen fijo del doce por ciento le corté la mitad de abajo al título.
       */
      const extra = hueco.capa + 4;
      const arriba = Math.min(extra, hueco.libre.arriba);
      const abajo = Math.min(extra, hueco.libre.abajo);
      const izq = Math.min(extra, hueco.libre.izquierda);
      const der = Math.min(extra, hueco.libre.derecha);
      const bx = Math.max(0, hueco.x - izq);
      const by = Math.max(0, hueco.y - arriba);
      const bw = Math.min(W - bx, hueco.ancho + izq + der);
      const bh = Math.min(H - by, hueco.alto + arriba + abajo);
      const [r, g, b] = hueco.fondo.map((n) => Math.round(n));
      lienzo = await sharp(lienzo)
        .composite([
          {
            input: Buffer.from(
              `<svg width="${bw}" height="${bh}" xmlns="http://www.w3.org/2000/svg">` +
                `<rect width="${bw}" height="${bh}" fill="rgb(${r},${g},${b})"/></svg>`,
            ),
            left: bx,
            top: by,
          },
        ])
        .png()
        .toBuffer();
    }

    /* --- 4. Dónde --------------------------------------------------------- */

    let sitio: { left: number; top: number };
    if (o.x !== undefined && o.y !== undefined) {
      sitio = { left: mmApx(o.x), top: mmApx(o.y) };
    } else if (hueco && !o.posExplicita) {
      // Sobre el recuadro que ya trae el arte, y creciendo hacia donde hay
      // lugar. Centrarla y dejarla crecer parejo la metía adentro del título.
      sitio = ubicarPlaca(hueco, ladoPx, W, H);
    } else {
      sitio = ubicar(o.pos, ladoPx, W, H);
    }
    // Que no se salga del cartel aunque el recuadro estuviera contra un borde.
    sitio = {
      left: Math.min(W - ladoPx, Math.max(0, sitio.left)),
      top: Math.min(H - ladoPx, Math.max(0, sitio.top)),
    };

    if (sitio.left < 0 || sitio.top < 0 || sitio.left + ladoPx > W || sitio.top + ladoPx > H) {
      throw new Error(
        `Con ${qrMmReal.toFixed(1)} mm de código, la placa mide ` +
          `${(qrMmReal + AIRE_MM * 2).toFixed(0)} mm y no entra ahí adentro. ` +
          `El cartel son ${CARTEL_MM.ancho} x ${CARTEL_MM.alto} mm.`,
      );
    }

    /* --- 5. Pegar y escribir ---------------------------------------------- */

    const salida = t.salida;

    const final = await sharp(lienzo)
      .composite([{ input: placa, left: sitio.left, top: sitio.top }])
      .withMetadata({ density: DPI })
      .png()
      .toBuffer();

    writeFileSync(salida, final);

    /* --- 6. Comprobar que el código salió intacto -------------------------- */

    // Se recorta del archivo final el mismo cuadrado y se compara contra el
    // original. Si coincide píxel por píxel, lo que se imprime decodifica igual
    // que lo que sirve el sitio. Si no, algo lo tocó y hay que enterarse ahora.
    /*
     * Se compara EL SÍMBOLO, no la imagen entera del código.
     *
     * La imagen incluye los cuatro módulos de zona de silencio, y a esos el
     * redondeo de la placa les recorta las puntas a propósito. El dibujo en sí
     * —lo que la cámara decodifica— no puede cambiar ni un píxel, y eso es lo
     * que se mira acá. Que la zona de silencio siga alcanzando lo prueba el
     * paso siguiente, que decodifica de verdad.
     */
    const ladoSimbolo = grilla.modules.size * escala;
    const desdeElBorde = 4 * escala;

    const pegado = await sharp(final)
      .extract({
        left: sitio.left + qrDentro + desdeElBorde,
        top: sitio.top + qrDentro + desdeElBorde,
        width: ladoSimbolo,
        height: ladoSimbolo,
      })
      .removeAlpha()
      .raw()
      .toBuffer();

    const patron = await sharp(qr)
      .extract({ left: desdeElBorde, top: desdeElBorde, width: ladoSimbolo, height: ladoSimbolo })
      .removeAlpha()
      .raw()
      .toBuffer();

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
        `El dibujo del código quedó alterado en ${distintos} de ${patron.length} valores. No lo ` +
          "mandes a imprimir así. Suele pasar cuando el tamaño pedido obliga a interpolar.",
      );
    }

    /* --- 7. Leerlo, como lo va a leer un cliente --------------------------- */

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
    if (leidoGrande !== t.destino) {
      throw new Error(
        leidoGrande === null
          ? "El código del archivo terminado NO se puede leer. No lo mandes a imprimir."
          : `El código lee "${leidoGrande}" en vez de "${t.destino}".`,
      );
    }

    /*
     * Cuánto aguanta achicándose.
     *
     * NO se prueba un solo ancho, y aprendí por qué de la peor manera: el primer
     * intento medía a 900 píxeles y clavados, y un cartel perfectamente legible
     * dio "no se lee" ahí y sí a 800, 700, 600, 500 y 400. No era el código: era
     * el remuestreo cayendo justo mal en esa escala. Una alarma falsa que dice
     * "no imprimas" cuesta igual que no avisar, porque manda a rehacer el arte
     * por nada.
     *
     * Se baja por una escalera y se informa el escalón más chico donde todavía
     * lee. Ese número es además lo que se quería saber: cuánto margen hay antes
     * de que el cartel deje de servir de lejos.
     */
    const ESCALERA = [1000, 800, 700, 600, 500, 400, 320, 260];
    const anchosQueLeen: number[] = [];
    for (const w of ESCALERA) {
      if ((await leer(final, w)) === t.destino) anchosQueLeen.push(w);
    }
    const masChico = anchosQueLeen.length > 0 ? Math.min(...anchosQueLeen) : null;
    // Un cartel sano lee en casi toda la escalera. Si falla en la mitad o más,
    // el código está de verdad al límite y conviene agrandarlo.
    const aguantaLejos = anchosQueLeen.length >= ESCALERA.length - 2;

    /* --- 8. Contar qué pasó ----------------------------------------------- */

    const donde =
      o.x !== undefined
        ? `x=${o.x} mm, y=${o.y} mm`
        : hueco && !o.posExplicita
          ? "sobre el recuadro del arte"
          : o.pos;

    console.log(`
  Listo: ${salida}

    Cartel        ${FORMATOS[formato].nombre} (${CARTEL_MM.ancho} x ${CARTEL_MM.alto} mm) a ${DPI} ppp
    Código        ${simboloMm.toFixed(1)} mm de símbolo${apretado ? ` (por debajo de los ${QR_MM_MINIMO} recomendados; mirá la prueba de lectura)` : ""}, en ${donde}${
      Math.abs(simboloMm - o.qrMm) > 0.1 ? `  (pediste ${o.qrMm}; se ajustó a módulos de ${escala} píxeles enteros)` : ""
    }
    Placa blanca  ${((ladoPx / DPI) * 25.4).toFixed(1)} mm, redondeada${hueco ? ", tapando el recuadro que traía el arte" : ""}
    Destino       ${t.rotulo}
    Apunta a      ${t.destino}
    Verificado    idéntico al que sirve el sitio, y decodificado: lee la dirección correcta
    A distancia   ${
      aguantaLejos
        ? `sigue leyendo con el cartel achicado hasta ${masChico} px de ancho (${anchosQueLeen.length} de ${ESCALERA.length} escalones)`
        : `SOLO lee en ${anchosQueLeen.length} de ${ESCALERA.length} escalones. Está al límite: agrandalo con --qr 46`
    }
  ${recorte ? `
    OJO: el arte venía en otra proporción y se recortó centrado para llegar a
    ${CARTEL_MM.ancho} x ${CARTEL_MM.alto}. Mirá que no se haya comido nada importante de los bordes.` : ""}
  `);
  }

  console.log(`
  ${trabajos.length === 1 ? "Ese archivo ya se puede mandar a imprenta." : `Esos ${trabajos.length} archivos ya se pueden mandar a imprenta.`}
  Cada uno lleva su propio código: NO fotocopies uno para hacer los otros, o
  todos los acrílicos van a llevar al mismo comercio.

  Antes de mandar la tanda entera, imprimí uno y escanealo con un Android y con
  un iPhone, a 40 cm, con la luz que hay en el mostrador.
`);
}

main().catch((e) => {
  console.error(`\n${e.message ?? e}\n`);
  process.exit(1);
});
