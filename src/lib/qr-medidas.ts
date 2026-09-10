/**
 * Cuánto mide un QR impreso, en píxeles y en milímetros.
 *
 * Vive acá y no adentro del script del cartel porque ahora hay dos lugares que
 * necesitan exactamente la misma cuenta: el script de la terminal y el panel de
 * agencia. Si cada uno hiciera la suya, el día que se corrija una se corrige
 * una sola, y los carteles salen de dos tamaños distintos sin que nadie lo note
 * hasta tenerlos impresos.
 */

/** Puntos por pulgada del archivo final. 300 es lo que pide cualquier imprenta. */
export const DPI = 300;

/**
 * Los tamaños de cartel que se pueden armar.
 *
 * No hay uno solo porque los atriles de acrílico no vienen en una sola medida:
 * Santi compró los de 10 x 10 después de que esto asumiera 15 x 10, y un arte
 * cuadrado forzado a 15 x 10 pierde los costados. La medida se elige, y se
 * propone la que le queda mejor al arte.
 *
 * Las medidas son las del inserto, en milímetros, no el nombre comercial del
 * atril. Un "10 x 10" es exactamente eso; un A6 NO es un 15 x 10, son 148 x 105
 * y por eso está aparte.
 */
export const FORMATOS = {
  "10x10": { nombre: "10 × 10 cm, cuadrado", ancho: 100, alto: 100 },
  "15x10": { nombre: "15 × 10 cm, apaisado", ancho: 150, alto: 100 },
  "10x15": { nombre: "10 × 15 cm, vertical", ancho: 100, alto: 150 },
  a6: { nombre: "A6 vertical", ancho: 105, alto: 148 },
  a5: { nombre: "A5 vertical", ancho: 148, alto: 210 },
  a4: { nombre: "A4 vertical", ancho: 210, alto: 297 },
} as const;

export type FormatoId = keyof typeof FORMATOS;

export const FORMATO_POR_DEFECTO: FormatoId = "10x10";

/**
 * Qué formato le queda mejor a un arte, por su proporción.
 *
 * Es una sugerencia, no una decisión: el que manda es el atril que Santi tiene
 * en la mano, y eso no lo sabe la imagen. Sirve para que abrir la pantalla con
 * un arte cuadrado no proponga recortarle los costados.
 */
export function formatoQueMejorCalza(ancho: number, alto: number): FormatoId {
  const proporcion = ancho / alto;
  let mejor: FormatoId = FORMATO_POR_DEFECTO;
  let distancia = Infinity;
  for (const [id, f] of Object.entries(FORMATOS) as Array<[FormatoId, { ancho: number; alto: number }]>) {
    const d = Math.abs(f.ancho / f.alto - proporcion);
    if (d < distancia) {
      distancia = d;
      mejor = id;
    }
  }
  return mejor;
}

/** Milímetros del símbolo por defecto. El piso para que se lea son 30. */
export const QR_MM = 40;

/** El piso real. Por debajo de esto una cámara no engancha a un brazo de distancia. */
export const QR_MM_MINIMO = 30;

export const mmApx = (mm: number, dpi = DPI) => Math.round((mm / 25.4) * dpi);
export const pxAmm = (px: number, dpi = DPI) => (px / dpi) * 25.4;

export function medidaCartel(formato: FormatoId) {
  return FORMATOS[formato] ?? FORMATOS[FORMATO_POR_DEFECTO];
}

export interface MedidaQR {
  /** Ancho en píxeles de la imagen entera del código, con su zona de silencio. */
  imagenPx: number;
  /** Cuántos píxeles mide cada módulo. Siempre entero. */
  escala: number;
  /** Milímetros del símbolo, o sea del dibujo sin el blanco. Es la medida que se cita. */
  simboloMm: number;
  /** Milímetros de la imagen entera. */
  imagenMm: number;
  /** Módulos del símbolo. */
  simboloModulos: number;
}

/**
 * De milímetros deseados a píxeles exactos.
 *
 * Dos cosas que no son obvias y que ya costaron caro:
 *
 * 1. `simboloModulos` es el dibujo SIN la zona de silencio, y es la medida de
 *    la que hablan las guías de impresión. La imagen que devuelve la librería
 *    trae además 4 módulos de blanco por lado, así que medir la imagen entera
 *    infla el número un 22 %. Contar mal para ese lado deja un cartel más chico
 *    de lo que uno cree, y eso impreso no se arregla.
 *
 * 2. El resultado se redondea al múltiplo entero del módulo, PARA ARRIBA. Si el
 *    ancho en píxeles no es múltiplo de la cantidad de módulos, cada módulo cae
 *    en 10,49 píxeles y los bordes salen grises por interpolación: en pantalla
 *    no se nota, impreso la cámara duda en cada transición. Y para arriba
 *    porque un código un milímetro más grande no le molesta a nadie, mientras
 *    que uno más chico se paga en lecturas fallidas contra el mostrador.
 */
export function medirQR(simboloModulos: number, mm: number, dpi = DPI): MedidaQR {
  const modulos = simboloModulos + 4 * 2; // el dibujo más la zona de silencio
  const objetivoPx = mmApx((mm * modulos) / simboloModulos, dpi);
  const escala = Math.max(1, Math.ceil(objetivoPx / modulos));
  const imagenPx = escala * modulos;
  return {
    imagenPx,
    escala,
    simboloMm: pxAmm(escala * simboloModulos, dpi),
    imagenMm: pxAmm(imagenPx, dpi),
    simboloModulos,
  };
}

/**
 * La medida que mejor calza dentro de un recuadro dado, en píxeles.
 *
 * Es la hermana de `medirQR` para cuando el tamaño no lo pide una persona en
 * milímetros sino el recuadro que el arte ya reservó. La diferencia está en el
 * redondeo: acá se redondea AL MÁS CERCANO y no para arriba.
 *
 * Suena a detalle y no lo es. Contra un recuadro de 437 píxeles y 41 módulos,
 * redondear para abajo da módulos de 10 píxeles y un símbolo de 27,9 mm;
 * redondear al más cercano da 11 y un símbolo de 30,7. La imagen se pasa del
 * recuadro un tres por ciento, medio milímetro por lado, que nadie ve, y el
 * código gana casi tres milímetros, que sí se notan cuando alguien lo escanea
 * de lejos.
 */
export function medirQRaCaja(simboloModulos: number, cajaPx: number, dpi = DPI): MedidaQR {
  const modulos = simboloModulos + 4 * 2;
  const escala = Math.max(1, Math.round(cajaPx / modulos));
  const imagenPx = escala * modulos;
  return {
    imagenPx,
    escala,
    simboloMm: pxAmm(escala * simboloModulos, dpi),
    imagenMm: pxAmm(imagenPx, dpi),
    simboloModulos,
  };
}
