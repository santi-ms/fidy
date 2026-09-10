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

/** El atril de mostrador: 15 x 10 cm. La orientación la decide el arte. */
export const LADOS_MM = { largo: 150, corto: 100 };

/** Milímetros del símbolo por defecto. El piso para que se lea son 30. */
export const QR_MM = 40;

/** El piso real. Por debajo de esto una cámara no engancha a un brazo de distancia. */
export const QR_MM_MINIMO = 30;

export const mmApx = (mm: number, dpi = DPI) => Math.round((mm / 25.4) * dpi);
export const pxAmm = (px: number, dpi = DPI) => (px / dpi) * 25.4;

export function medidaCartel(vertical: boolean) {
  return vertical
    ? { ancho: LADOS_MM.corto, alto: LADOS_MM.largo }
    : { ancho: LADOS_MM.largo, alto: LADOS_MM.corto };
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
