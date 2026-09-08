"use client";

/**
 * Cambiar cuántos sellos pide el premio.
 *
 * El formulario es un número. Todo lo demás de este archivo existe para que el
 * comercio sepa QUÉ LE PASA A SU GENTE antes de tocarlo, porque este cambio
 * alcanza a tarjetas que ya están en la calle:
 *
 *   · Si baja el número, hay clientes que ya lo superaron. A esos se les
 *     acredita el premio en el momento. Son premios que el comercio va a tener
 *     que entregar, así que el número aparece antes y en grande.
 *   · Si lo sube, el que estaba a un sello del premio queda a varios. No hay
 *     forma de arreglarlo, pero sí de que el dueño lo sepa antes y no se entere
 *     por un cliente enojado en el mostrador.
 *
 * Las cuentas se hacen acá con el reparto de sellos que manda el servidor: una
 * consulta agrupada, diez filas, y el comercio ve el efecto de cada número
 * mientras mueve el control, sin un viaje por cada tanteo.
 */

import { useState } from "react";

export function SellosForm({
  token,
  actual,
  reparto,
  premio,
}: {
  token: string;
  actual: number;
  /** Cuántas tarjetas activas hay en cada cantidad de sellos. */
  reparto: Array<{ sellos: number; tarjetas: number }>;
  premio: string;
}) {
  const [cantidad, setCantidad] = useState(actual);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);

  const cambio = cantidad !== actual;

  // A cuántos les queda un premio para reclamar en el momento.
  const ganan = reparto
    .filter((r) => r.sellos >= cantidad)
    .reduce((a, r) => a + r.tarjetas, 0);

  // A cuántos se les aleja el premio, y cuántos sellos de más van a necesitar.
  const seAlejan = cantidad > actual
    ? reparto.filter((r) => r.sellos > 0 && r.sellos < cantidad).reduce((a, r) => a + r.tarjetas, 0)
    : 0;

  const conTarjeta = reparto.reduce((a, r) => a + r.tarjetas, 0);

  async function guardar() {
    if (guardando || !cambio) return;
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/panel/${token}/sellos`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cantidad }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        premiosAcreditados?: number;
        aviso?: string | null;
      };
      if (!data.ok) {
        setError(data.error ?? "No se pudo guardar.");
        setGuardando(false);
        return;
      }
      if (data.premiosAcreditados && data.premiosAcreditados > 0) {
        // No se recarga de una: si acaba de deberle premios a diez personas,
        // tiene que leerlo antes de que la pantalla se le vaya.
        //
        // Y si el servidor mandó un aviso, gana el del servidor. El endpoint
        // sólo alcanza a notificar a las primeras sesenta tarjetas y lo dice
        // con todas las letras; esta pantalla escribía por su cuenta "les llegó
        // el aviso al celular" para las doscientas. El dueño preparaba
        // doscientos cafés de regalo y no aparecía nadie.
        setHecho(
          data.aviso ??
            `Listo. ${data.premiosAcreditados} ${
              data.premiosAcreditados === 1 ? "cliente ya tiene" : "clientes ya tienen"
            } su premio para reclamar, y les llegó el aviso al celular.`
        );
        setGuardando(false);
        return;
      }
      if (data.aviso) {
        setHecho(data.aviso);
        setGuardando(false);
        return;
      }
      location.reload();
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  if (hecho) {
    return (
      <section className="card" style={{ padding: 20, marginBottom: 24 }}>
        <h2 style={{ fontSize: 17, margin: "0 0 6px" }}>El premio</h2>
        <p style={{ margin: "0 0 14px" }}>{hecho}</p>
        <button type="button" className="btn" onClick={() => location.reload()}>
          Ver mi panel
        </button>
      </section>
    );
  }

  return (
    <section className="card" style={{ padding: 20, marginBottom: 24 }}>
      <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>Cuántos sellos pide el premio</h2>
      <p className="small muted" style={{ margin: "0 0 16px", maxWidth: "52ch" }}>
        Hoy tus clientes juntan <b>{actual}</b> sellos y se llevan {premio}. Si
        lo cambiás, cambia para todos: los que ya tienen tarjeta también.
      </p>

      <div className="sellos-control">
        <button
          type="button"
          className="sellos-boton"
          onClick={() => setCantidad((n) => Math.max(2, n - 1))}
          disabled={cantidad <= 2}
          aria-label="Uno menos"
        >
          −
        </button>
        <div className="sellos-numero">
          <b>{cantidad}</b>
          <span>sellos</span>
        </div>
        <button
          type="button"
          className="sellos-boton"
          onClick={() => setCantidad((n) => Math.min(40, n + 1))}
          disabled={cantidad >= 40}
          aria-label="Uno más"
        >
          +
        </button>
        <input
          type="range"
          min={2}
          max={40}
          value={cantidad}
          onChange={(e) => setCantidad(Number(e.target.value))}
          aria-label="Cuántos sellos pide el premio"
          className="sellos-rango"
        />
      </div>

      {/* El efecto, mientras mueve el control. */}
      {cambio && conTarjeta > 0 && (
        <div className="sellos-efecto">
          {ganan > 0 && (
            <p>
              <b>
                {ganan} de tus {conTarjeta} {conTarjeta === 1 ? "cliente" : "clientes"}
              </b>{" "}
              ya {ganan === 1 ? "llegó" : "llegaron"} a {cantidad} sellos. Apenas
              guardes, {ganan === 1 ? "tiene" : "tienen"} el premio para
              reclamar y le{ganan === 1 ? "" : "s"} va a llegar el aviso al
              celular.
            </p>
          )}
          {seAlejan > 0 && (
            <p>
              A <b>{seAlejan}</b> {seAlejan === 1 ? "cliente" : "clientes"} que
              venían juntando les va a faltar más que antes. Los sellos que
              tienen no se pierden, pero el premio les queda más lejos.
            </p>
          )}
          {ganan === 0 && seAlejan === 0 && (
            <p>Ninguno de tus clientes actuales se ve afectado por este cambio.</p>
          )}
        </div>
      )}

      {error && (
        <p className="error" style={{ marginTop: 12 }} role="alert">
          {error}
        </p>
      )}

      <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
        <button
          type="button"
          className="btn btn-accent"
          onClick={guardar}
          disabled={!cambio || guardando}
        >
          {guardando ? "Guardando..." : `Pedir ${cantidad} sellos`}
        </button>
        {cambio && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setCantidad(actual)}
            disabled={guardando}
          >
            Dejar en {actual}
          </button>
        )}
      </div>
    </section>
  );
}
