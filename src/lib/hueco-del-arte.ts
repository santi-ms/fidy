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
  /**
   * Cuánto se puede estirar la placa en cada dirección antes de tocar algo
   * dibujado, en píxeles.
   *
   * Hace falta porque la placa casi nunca mide lo mismo que el recuadro: el
   * código tiene un mínimo legible y el recuadro que dibujó el diseñador puede
   * ser más chico. Centrarla en el recuadro y dejarla crecer parejo la mete
   * dentro del título, que es lo que pasó con el primer cartel cuadrado.
   */
  libre: { arriba: number; abajo: number; izquierda: number; derecha: number };
  /**
   * Cuánto se agranda el rectángulo medido para llevarse las tapas
   * redondeadas. Se usa al borrar, no al dibujar la placa.
   */
  capa: number;
  /**
   * El color del fondo del arte, para poder BORRAR el recuadro en vez de
   * taparlo.
   *
   * Taparlo no alcanza: la placa nueva casi nunca cae exactamente encima —es
   * más grande, y se corre para no meterse en el título— así que siempre queda
   * un borde del recuadro viejo asomando por algún lado. Borrándolo primero no
   * queda nada que pueda asomar.
   */
  fondo: [number, number, number];
  /**
   * Si es seguro borrar con ese color plano.
   *
   * Sólo lo es cuando alrededor del recuadro hay fondo liso por los cuatro
   * lados. Sobre un degradado o una foto, un rectángulo de color plano se
   * notaría más que el borde que estamos tratando de esconder.
   */
  seguroBorrar: boolean;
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

  /*
   * El alto se mide siguiendo una columna pegada al borde izquierdo del
   * recuadro, donde no hay dibujo que interrumpa.
   *
   * Eso deja afuera las tapas redondeadas: en las últimas filas de arriba y de
   * abajo esa columna ya no es clara, así que el recuadro medido queda unos
   * píxeles más corto que el real. Es a propósito, porque medir por fila
   * —contando claros— se escapa hacia arriba y se come el renglón de texto.
   * La diferencia se compensa al borrar, con un margen generoso.
   */
  const columna = mejor.x0 + 2;
  let y0 = mejor.y;
  let y1 = mejor.y;
  while (y0 > 0 && claro(columna, y0 - 1)) y0--;
  while (y1 < alto - 1 && claro(columna, y1 + 1)) y1++;

  /*
   * OJO: el rectángulo que se devuelve es EL MEDIDO, sin agrandar.
   *
   * Es el recuadro que dibujó el diseñador, y la placa tiene que respetarlo tal
   * cual: agrandarla "un poco" le cambia la composición al cartel, que es
   * justamente lo que se quiere evitar. El agrandado sólo se usa para dos cosas
   * internas —medir el aire de alrededor y borrar— y viaja aparte, en `capa`.
   *
   * Se agranda un poco el rectángulo antes de seguir.
   *
   * Lo medido por corrida y por columna deja afuera las cuatro tapas
   * redondeadas: en las filas de arriba y de abajo el recuadro es más angosto,
   * y en las columnas de los costados es más bajo. Medido sobre el arte de
   * Fidy, el recuadro real iba de la fila 694 a la 1054 y lo detectado de la
   * 712 a la 1036: dieciocho píxeles por lado, que son un cinco por ciento.
   *
   * No es un detalle cosmético. Esos restos quedaban PEGADOS AL BORDE del
   * rectángulo, así que el chequeo de "¿hay fondo liso alrededor?" los veía
   * como contenido, daba cero por los cuatro lados, y el borrado se
   * consideraba inseguro y no corría. El recuadro viejo sobrevivía entero y
   * asomaba arriba de la placa nueva.
   */
  const capa = Math.round(Math.max(mejor.x1 - mejor.x0, y1 - y0) * 0.08);
  // Los bordes agrandados, sólo para mirar alrededor y para borrar.
  const ax0 = Math.max(0, mejor.x0 - capa);
  const ax1 = Math.min(ancho - 1, mejor.x1 + capa);
  const ay0 = Math.max(0, y0 - capa);
  const ay1 = Math.min(alto - 1, y1 + capa);

  const w = mejor.x1 - mejor.x0 + 1;
  const h = y1 - y0 + 1;

  // Tiene que parecerse a un cuadrado. Un QR lo es, y esto descarta franjas
  // horizontales como una barra de título sobre fondo claro.
  const proporcion = w / h;
  if (proporcion < 0.6 || proporcion > 1.7) return null;

  /*
   * Cuánto aire hay alrededor antes de chocar con algo dibujado.
   *
   * "Algo dibujado" es todo lo que se aparta del color de fondo, y el fondo se
   * toma de las cuatro esquinas de la imagen: es donde ningún diseño pone
   * contenido. Sirve para negro sobre el que flota un título blanco y para
   * blanco con texto oscuro, que son los dos casos que aparecen.
   */
  const fondo = colorDeFondo(pixeles, ancho, alto, canales);
  const contenido = (x: number, y: number) => {
    const i = (y * ancho + x) * canales;
    return (
      Math.abs(pixeles[i] - fondo[0]) +
        Math.abs(pixeles[i + 1] - fondo[1]) +
        Math.abs(pixeles[i + 2] - fondo[2]) >
      90
    );
  };

  const filaLibre = (y: number) => {
    for (let x = ax0; x <= ax1; x++) if (contenido(x, y)) return false;
    return true;
  };
  const columnaLibre = (x: number) => {
    for (let y = ay0; y <= ay1; y++) if (contenido(x, y)) return false;
    return true;
  };

  // Se cuenta desde los bordes agrandados: si se contara desde los medidos, las
  // tapas redondeadas del propio recuadro contarían como contenido pegado y
  // daría cero aire por los cuatro lados.
  let arriba = capa;
  while (ay0 - (arriba - capa) - 1 >= 0 && filaLibre(ay0 - (arriba - capa) - 1)) arriba++;
  let abajo = capa;
  while (ay1 + (abajo - capa) + 1 < alto && filaLibre(ay1 + (abajo - capa) + 1)) abajo++;
  let izquierda = capa;
  while (ax0 - (izquierda - capa) - 1 >= 0 && columnaLibre(ax0 - (izquierda - capa) - 1)) izquierda++;
  let derecha = capa;
  while (ax1 + (derecha - capa) + 1 < ancho && columnaLibre(ax1 + (derecha - capa) + 1)) derecha++;

  return {
    x: mejor.x0,
    y: y0,
    capa,
    ancho: w,
    alto: h,
    centro: { x: (mejor.x0 + w / 2) / ancho, y: (y0 + h / 2) / alto },
    libre: { arriba, abajo, izquierda, derecha },
    fondo,
    // Un par de píxeles de fondo liso de cada lado alcanzan como prueba: si
    // alrededor hubiera un degradado o una foto, `contenido` los habría marcado
    // y alguno de estos cuatro daría cero.
    seguroBorrar: arriba > 1 && abajo > 1 && izquierda > 1 && derecha > 1,
  };
}

/** El color del fondo, tomado de las cuatro esquinas. */
function colorDeFondo(
  pixeles: Uint8Array | Uint8ClampedArray,
  ancho: number,
  alto: number,
  canales: number,
): [number, number, number] {
  const esquinas = [
    [2, 2],
    [ancho - 3, 2],
    [2, alto - 3],
    [ancho - 3, alto - 3],
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  for (const [x, y] of esquinas) {
    const i = (y * ancho + x) * canales;
    r += pixeles[i];
    g += pixeles[i + 1];
    b += pixeles[i + 2];
  }
  return [r / 4, g / 4, b / 4];
}

/**
 * Dónde poner una placa de `lado` píxeles para que tape el recuadro sin
 * meterse en lo que hay alrededor.
 *
 * Cuando la placa es más grande que el recuadro —y suele serlo, porque el
 * código tiene un mínimo legible— el sobrante tiene que ir donde haya lugar,
 * no repartido en partes iguales. Este arte tenía once píxeles de aire arriba
 * y ciento dieciocho abajo: centrarla la metía en el título.
 */
export function ubicarPlaca(
  hueco: Hueco,
  lado: number,
  ancho: number,
  alto: number,
): { left: number; top: number } {
  // No se consume todo el aire disponible: se deja un respiro para que la
  // placa no quede pegada al texto. Sin esto el borde de arriba tocaba la
  // última fila del título, que técnicamente no lo pisa pero se ve apretado.
  const respiro = Math.round(lado * 0.04);

  const acomodar = (inicio: number, largoHueco: number, libreAntes: number, libreDespues: number, limite: number) => {
    const sobra = lado - largoHueco;
    if (sobra <= 0) {
      // La placa entra adentro del recuadro: se centra y listo.
      return Math.round(inicio + (largoHueco - lado) / 2);
    }
    const cabeAntes = Math.max(0, libreAntes - respiro);
    const cabeDespues = Math.max(0, libreDespues - respiro);
    // Se reparte a la mitad, pero sin pasarse del aire que hay de cada lado.
    // Lo que no entra de un lado se le suma al otro.
    const antes = Math.min(cabeAntes, Math.round(sobra / 2));
    const despues = Math.min(cabeDespues, sobra - antes);
    const faltan = sobra - antes - despues;
    const inicioFinal = inicio - antes - Math.min(faltan, cabeAntes - antes);
    return Math.min(limite - lado, Math.max(0, Math.round(inicioFinal)));
  };

  return {
    left: acomodar(hueco.x, hueco.ancho, hueco.libre.izquierda, hueco.libre.derecha, ancho),
    top: acomodar(hueco.y, hueco.alto, hueco.libre.arriba, hueco.libre.abajo, alto),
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
