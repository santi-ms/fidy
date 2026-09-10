/**
 * Encontrar el recuadro claro que el arte dejó para el QR.
 *
 * POR QUÉ. El arte lo genera ChatGPT, y ChatGPT siempre dibuja algo donde va el
 * código: un QR falso, o un recuadro blanco vacío. Ese algo hay que taparlo. Si
 * la placa que le pegamos encima no coincide con la que trae el arte, asoma un
 * borde por un lado y se ve exactamente como lo que es, un parche. Santi lo dijo
 * mirando el primero: "no queda bien pegándolo arriba del otro".
 *
 * Entonces no se adivina la posición: se busca el recuadro claro más grande y se
 * lo usa como blanco, tapándolo entero.
 *
 * Es una heurística sobre una imagen, así que puede no encontrar nada, y eso no
 * es un error: hay artes sin recuadro. Cuando no encuentra, devuelve null y
 * quien llama decide dónde poner el código.
 *
 * Trabaja sobre píxeles crudos y no depende de sharp ni del canvas, porque la
 * usan los dos: el script en Node y el panel en el navegador.
 */

export interface Hueco {
  /** Borde izquierdo, en píxeles de la imagen original. */
  x: number;
  y: number;
  ancho: number;
  alto: number;
  /** El centro, en fracción de la imagen (0 a 1). Es lo que consume la interfaz. */
  centro: { x: number; y: number };
}

/**
 * Busca el rectángulo claro más grande.
 *
 * El método es simple a propósito: por cada fila, la corrida más larga de
 * píxeles claros; se toma la más larga de todas y se estira para arriba y para
 * abajo mientras el borde siga claro. Un QR falso tiene filas enteras claras
 * (el margen de arriba y de abajo del recuadro), así que la corrida más larga
 * cae dentro del recuadro y no en el dibujo.
 *
 * Se mide por el BORDE y no por el centro al estirar: por el centro se
 * tropieza con el primer módulo negro del QR falso y el rectángulo queda
 * cortado a la altura de la primera fila del dibujo, que fue el primer error
 * que tuvo esto.
 */
export function buscarHueco(
  pixeles: Uint8Array | Uint8ClampedArray,
  ancho: number,
  alto: number,
  canales: number,
): Hueco | null {
  const claro = (x: number, y: number) => {
    const i = (y * ancho + x) * canales;
    return pixeles[i] > 200 && pixeles[i + 1] > 200 && pixeles[i + 2] > 200;
  };

  let mejor = { largo: 0, y: 0, x0: 0, x1: 0 };
  // De a dos filas: la mitad del trabajo y en un recuadro de cientos de píxeles
  // no cambia el resultado.
  for (let y = 0; y < alto; y += 2) {
    let corrida = 0;
    let inicio = 0;
    for (let x = 0; x < ancho; x++) {
      if (claro(x, y)) {
        if (corrida === 0) inicio = x;
        corrida++;
        if (corrida > mejor.largo) mejor = { largo: corrida, y, x0: inicio, x1: x };
      } else {
        corrida = 0;
      }
    }
  }

  // Un recuadro para un QR nunca es una franja finita ni media imagen. Los
  // topes descartan el borde blanco de una foto y una línea decorativa.
  if (mejor.largo < ancho * 0.08 || mejor.largo > ancho * 0.9) return null;

  const columna = mejor.x0 + 2; // pegado al borde, donde no hay dibujo
  let y0 = mejor.y;
  let y1 = mejor.y;
  while (y0 > 0 && claro(columna, y0 - 1)) y0--;
  while (y1 < alto - 1 && claro(columna, y1 + 1)) y1++;

  const w = mejor.x1 - mejor.x0 + 1;
  const h = y1 - y0 + 1;

  // Tiene que parecerse a un cuadrado. Un QR lo es, y esto descarta franjas
  // horizontales como una barra de título sobre fondo claro.
  const proporcion = w / h;
  if (proporcion < 0.6 || proporcion > 1.7) return null;

  return {
    x: mejor.x0,
    y: y0,
    ancho: w,
    alto: h,
    centro: { x: (mejor.x0 + w / 2) / ancho, y: (y0 + h / 2) / alto },
  };
}

/**
 * El camino de una placa de esquinas redondeadas, como SVG.
 *
 * El radio va proporcional al lado, un 9 %, que es más o menos lo que dibujan
 * los modelos de imágenes cuando les pedís un recuadro para el QR. Una placa
 * cuadrada sobre un recuadro redondeado se nota; con el mismo redondeo, la
 * placa parece parte del diseño.
 */
export function radioDePlaca(lado: number): number {
  return Math.round(lado * 0.09);
}
