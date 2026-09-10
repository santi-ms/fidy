/**
 * Qué pasó, en el idioma del mostrador y no en el de la base.
 *
 * Vive acá y no adentro de una pantalla porque ahora lo usan dos: la lista de
 * últimos movimientos del local y el historial de un cliente. Tenerlo dos veces
 * garantizaba que una de las copias se quedara vieja, y el texto de un
 * movimiento es justo lo que un comercio lee y compara.
 *
 * EL TEXTO SALE DEL TIPO DE PROGRAMA, no del `kind` de la fila, y ahí estaba el
 * error original: cuatro programas distintos —puntos, descuento, cashback y
 * abono— comparten el `kind` "points", porque los cuatro registran una visita.
 * Lo que cambia es qué significa esa visita. Escribirlo desde el kind hacía que
 * un programa de puntos mostrara "+50 sellos", una palabra que ese comercio no
 * usa nunca.
 */

import type { ProgramType } from "./db";

const NUM = new Intl.NumberFormat("es-AR");
const NUM1 = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/**
 * Lo mínimo que hace falta para escribir un movimiento.
 *
 * Es a propósito más chico que cualquiera de las dos filas que lo usan: así
 * las dos consultas pueden traer lo que necesiten sin que este texto dependa de
 * columnas que a la otra no le sirven.
 */
export interface MovimientoLegible {
  kind: string;
  /** Las unidades del programa: sellos, o puntos según el tipo. */
  delta_stamps: number | null;
  amount_ars: number | null;
}

export function movimientoTexto(m: MovimientoLegible, tipo: ProgramType): string {
  const plata = (n: number) => `$${NUM.format(Math.round(n))}`;
  const unidades = m.delta_stamps ?? 0;

  switch (m.kind) {
    case "stamp":
      return unidades === 1 ? "+1 sello" : `+${unidades} sellos`;

    case "redeem":
      return "Premio entregado";

    case "enroll":
      return "Se sumó";

    case "points":
      if (tipo === "points" && unidades > 0) {
        const n = NUM1.format(unidades).replace(",0", "");
        return unidades === 1 ? "+1 punto" : `+${n} puntos`;
      }
      if (tipo === "membership") return "Usó un consumo del mes";
      // En descuento y cashback lo que importa no es la visita sino cuánto
      // gastó: es el número del que sale el beneficio.
      if (m.amount_ars) return `Compró ${plata(m.amount_ars)}`;
      return "Visita registrada";

    case "topup":
      return m.amount_ars ? `Cargó ${plata(m.amount_ars)}` : "Cargó saldo";

    case "spend":
      return m.amount_ars ? `Usó ${plata(m.amount_ars)}` : "Usó saldo";

    default:
      return "Ajuste";
  }
}
