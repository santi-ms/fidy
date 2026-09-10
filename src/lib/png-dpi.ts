/**
 * Escribirle los puntos por pulgada a un PNG.
 *
 * POR QUÉ HACE FALTA. El canvas del navegador exporta PNG sin decir a qué
 * tamaño físico va: quien lo abra asume 72 puntos por pulgada. Un cartel de
 * 1181 x 1772 píxeles pensado para 10 x 15 cm, leído a 72, mide 42 x 62 cm. La
 * imprenta lo achica para que entre, y con él achica el QR por debajo del
 * tamaño en que una cámara lo lee. El archivo se ve perfecto en pantalla y el
 * error aparece con los acrílicos ya armados.
 *
 * El dato va en un trozo llamado `pHYs`, que son nueve bytes: píxeles por metro
 * en x, en y, y una unidad. Se inserta antes de los datos de la imagen.
 *
 * Corre en el navegador, así que no puede usar nada de Node.
 */

/** Tabla del CRC-32 que pide el formato PNG. Se arma una sola vez. */
const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLA_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function u32(valor: number): Uint8Array {
  return new Uint8Array([(valor >>> 24) & 255, (valor >>> 16) & 255, (valor >>> 8) & 255, valor & 255]);
}

/**
 * Devuelve el mismo PNG con su densidad declarada.
 *
 * Si el archivo ya traía un `pHYs`, se reemplaza: dos trozos iguales hacen que
 * algunos lectores tomen el primero y otros el segundo, que es peor que
 * cualquiera de los dos.
 */
export function ponerDpi(png: Uint8Array, dpi: number): Uint8Array {
  const FIRMA = 8; // los ocho bytes que abren todo PNG
  const porMetro = Math.round(dpi / 0.0254);

  // El trozo entero: largo, tipo, datos, y el CRC sobre tipo + datos.
  const tipoYdatos = new Uint8Array(4 + 9);
  tipoYdatos.set([0x70, 0x48, 0x59, 0x73], 0); // "pHYs"
  tipoYdatos.set(u32(porMetro), 4);
  tipoYdatos.set(u32(porMetro), 8);
  tipoYdatos[12] = 1; // unidad: metros

  const trozo = new Uint8Array(4 + 4 + 9 + 4);
  trozo.set(u32(9), 0);
  trozo.set(tipoYdatos, 4);
  trozo.set(u32(crc32(tipoYdatos)), 17);

  // Recorrer los trozos: se copia todo salvo un pHYs viejo, y el nuevo se mete
  // justo antes del primer IDAT, que es donde el formato lo espera.
  const salida: Uint8Array[] = [png.subarray(0, FIRMA)];
  let i = FIRMA;
  let puesto = false;

  while (i + 8 <= png.length) {
    const largo = (png[i] << 24) | (png[i + 1] << 16) | (png[i + 2] << 8) | png[i + 3];
    const tipo = String.fromCharCode(png[i + 4], png[i + 5], png[i + 6], png[i + 7]);
    const finTrozo = i + 12 + largo;
    if (largo < 0 || finTrozo > png.length) break; // archivo raro: se devuelve como vino

    if (tipo === "pHYs") {
      i = finTrozo; // se descarta el viejo
      continue;
    }
    if (!puesto && (tipo === "IDAT" || tipo === "IEND")) {
      salida.push(trozo);
      puesto = true;
    }
    salida.push(png.subarray(i, finTrozo));
    i = finTrozo;
  }

  if (!puesto) return png; // no encontré dónde meterlo: mejor no tocar nada

  const total = salida.reduce((n, p) => n + p.length, 0);
  const final = new Uint8Array(total);
  let off = 0;
  for (const p of salida) {
    final.set(p, off);
    off += p.length;
  }
  return final;
}
