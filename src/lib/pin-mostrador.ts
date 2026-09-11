/**
 * El PIN del mostrador, con freno.
 *
 * El PIN son cuatro dígitos y se manda en cada venta desde /scan, que es una
 * página pública: cualquiera con el código de una tarjeta —o sea, cualquier
 * cliente del local, porque el código es su QR— podía probar los diez mil PIN
 * desde su casa en un minuto, sin que nada lo frenara, y con el PIN en la mano
 * cargar sellos o vaciar una gift card desde el sillón.
 *
 * Lo que hace: cinco PIN equivocados seguidos en un comercio y ese comercio no
 * acepta más PIN por quince minutos. Es el mismo freno, la misma tabla y las
 * mismas ventanas que ya usa el login del panel, así que se comporta igual: la
 * cuenta vuelve a cero cuando vence el bloqueo o cuando pasa una hora sin
 * intentos, y un PIN correcto la borra.
 *
 * SE CUENTA POR COMERCIO, no por dirección de red. Es la misma decisión que
 * tomó el login del panel: en Argentina medio país sale a internet por la
 * misma IP del proveedor, y contar por IP frenaría a un local por los intentos
 * de otro. El costo es que un cliente con mala leche puede dejar al mostrador
 * sin PIN quince minutos a propósito. Es una molestia rara y se ve —el
 * empleado lee "demasiados intentos"—, mientras que la fuerza bruta es
 * silenciosa y es plata.
 *
 * Vive acá y no adentro de /api/scan porque la usan dos rutas, vender y
 * entregar un premio, y el freno tiene que ser uno solo: si entregar no lo
 * contara, por ahí se adivinaría el PIN igual.
 */

import { findStaffByPin } from "./db";
import { frenoDe, anotarFallo, limpiarFallos } from "./panel-auth";

export type ResultadoDelPin =
  | { ok: true; staffId: string }
  | { ok: false; status: number; error: string; reason: "pin_frenado" | "bad_pin" };

/** La clave del freno: una por comercio. */
const clave = (businessId: string) => `pin:${businessId}`;

export async function validarPinDelMostrador(
  businessId: string,
  pin: string,
): Promise<ResultadoDelPin> {
  const freno = await frenoDe(clave(businessId));
  if (freno.frenado) {
    return {
      ok: false,
      status: 429,
      reason: "pin_frenado",
      error: `Demasiados PIN equivocados en este local. Esperá ${freno.minutos} ${
        freno.minutos === 1 ? "minuto" : "minutos"
      } y volvé a probar.`,
    };
  }

  const staff = await findStaffByPin(businessId, pin);
  if (!staff) {
    await anotarFallo(clave(businessId));
    return {
      ok: false,
      status: 403,
      reason: "bad_pin",
      error: "Ese PIN no es de nadie del local.",
    };
  }

  // Acertó. Si venía errando, la cuenta se borra: el que se equivocó dos veces
  // y después acertó no es un ataque. Sólo si hay algo que borrar, para no
  // gastar una consulta más en cada venta normal.
  if (freno.fallidos > 0) await limpiarFallos(clave(businessId));
  return { ok: true, staffId: staff.id };
}
