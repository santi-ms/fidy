"use client";

/**
 * Lo que ve un cliente cuando el local llegó al tope de su plan.
 *
 * Antes no veía nada: llenaba nombre, teléfono, cumpleaños y consentimiento
 * parado en el mostrador, apretaba, y recién ahí le decían que no entraba. Con
 * el mozo esperando y la fila atrás, esa es la peor forma posible de descubrir
 * que había un límite.
 *
 * DOS DECISIONES SOBRE EL TEXTO, y las dos son sobre a quién se expone.
 *
 * No dice "el local llegó a su límite de plan". Al cliente no le importa el
 * plan de nadie y al comercio lo deja en ridículo delante de su propio cliente,
 * que es exactamente lo que no puede hacer una herramienta que el comercio
 * mostró con orgullo.
 *
 * Y no promete nada que dependa de un tercero. Antes el error decía "avisale en
 * la caja: con un toque lo amplía", y eso hoy es falso: el cobro está apagado,
 * así que el comercio no tiene ningún botón que apretar. Prometer una solución
 * de un toque le pasa el problema al empleado, que queda mintiendo sin saberlo.
 *
 * El formulario sigue estando, escondido detrás de un click, porque el tope
 * NO frena a quien ya tiene tarjeta acá: alguien que se anotó hace un mes y
 * vuelve a escanear el QR entra siempre. Si esta pantalla lo dejara afuera, le
 * romperíamos el programa a un cliente que ya era del comercio.
 */

import { useState } from "react";

export function CupoLleno({ negocio, children }: { negocio: string; children: React.ReactNode }) {
  const [igual, setIgual] = useState(false);

  if (igual) return <>{children}</>;

  return (
    <div className="card" style={{ padding: 24 }}>
      <p style={{ margin: "0 0 10px", fontWeight: 600 }}>
        Ahora mismo no puedo hacerte la tarjeta.
      </p>
      <p className="muted" style={{ margin: "0 0 18px" }}>
        {negocio} está terminando de acomodar su programa de fidelidad. Mostrale
        esta pantalla a quien te atiende y lo resuelven en el momento.
      </p>

      <button type="button" className="btn btn-ghost" onClick={() => setIgual(true)}>
        Ya tengo tarjeta acá
      </button>
      <p className="small muted" style={{ margin: "10px 0 0" }}>
        Si ya te habías anotado antes, entrá por acá y volvés a tu tarjeta.
      </p>
    </div>
  );
}
