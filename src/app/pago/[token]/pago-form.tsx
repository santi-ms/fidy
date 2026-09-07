"use client";

/**
 * Elegir plan, poner el correo, ir a Mercado Pago.
 *
 * Es la pantalla que decide si Santi cobra o no, así que no tiene ni una cosa
 * de más. Dos planes, un campo, un botón.
 *
 * El anual va segundo y no primero aunque sea el que más conviene vender: un
 * comercio que todavía no probó el sistema y ve un pago anual arriba de todo
 * lee "compromiso", no "descuento". El ahorro se muestra igual, en su renglón.
 */

import { useState } from "react";
import type { Plan } from "@/lib/plans";

const PESOS = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const pesos = (n: number) => "$" + PESOS.format(Math.round(n));

export function PagoForm({
  token,
  planes,
  waBase,
}: {
  token: string;
  /** Mensual y anual. El gratis no se cobra, así que no está. */
  planes: Plan[];
  waBase: string;
}) {
  const [elegido, setElegido] = useState<"mensual" | "anual">("mensual");
  const [email, setEmail] = useState("");
  const [yendo, setYendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ir(e: React.FormEvent) {
    e.preventDefault();
    if (yendo) return;
    setYendo(true);
    setError(null);

    try {
      const res = await fetch("/api/pago", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, plan: elegido, email: email.trim() }),
      });
      const data = (await res.json()) as { ok: boolean; initPoint?: string; error?: string };

      if (!data.ok || !data.initPoint) {
        setError(data.error ?? "No se pudo arrancar el pago.");
        setYendo(false);
        return;
      }
      // A Mercado Pago. Desde acá el dueño elige tarjeta y confirma; nosotros
      // nos enteramos por el webhook, no por su vuelta.
      window.location.href = data.initPoint;
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setYendo(false);
    }
  }

  return (
    <form onSubmit={ir} className="stack" style={{ gap: 22 }}>
      <fieldset className="pago-planes">
        <legend>Elegí cómo pagarlo</legend>
        {planes.map((p) => (
          <label key={p.id} className={`pago-plan${p.id === elegido ? " pago-plan-elegido" : ""}`}>
            <input
              type="radio"
              name="plan"
              value={p.id}
              checked={p.id === elegido}
              onChange={() => setElegido(p.id as "mensual" | "anual")}
            />
            <span>
              <b>{p.nombre}</b>
              <span className="pago-cifra">
                {pesos(p.porMes)} <span className="pago-unidad">por mes</span>
              </span>
              <span className="pago-detalle">
                {p.deUnaVez
                  ? `Se cobra una vez al año: ${pesos(p.deUnaVez)}.`
                  : "Se cobra todos los meses. Sin permanencia."}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="field">
        <label htmlFor="pago-email">Correo para la factura</label>
        <input
          id="pago-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="tunombre@gmail.com"
          required
        />
        <span className="hint">
          Es el correo con el que vas a entrar a Mercado Pago y donde te llega
          el comprobante de cada mes.
        </span>
      </div>

      {error && (
        <p className="reg-error" role="alert">
          {error}{" "}
          <a href={`${waBase}${encodeURIComponent("Hola! Tuve un problema para pagar Fidy.")}`}>
            Escribinos
          </a>
          .
        </p>
      )}

      <button type="submit" className="btn-ember btn-ember-ancho" disabled={yendo || !email.trim()}>
        {yendo ? "Abriendo Mercado Pago..." : "Ir a Mercado Pago"}
      </button>

      <p className="reg-letra-chica">
        El cobro lo hace Mercado Pago con tu tarjeta o tu saldo. Nosotros no
        vemos ni guardamos los datos de tu tarjeta en ningún momento. Podés dar
        de baja cuando quieras desde tu cuenta de Mercado Pago o pidiéndonoslo
        por WhatsApp: no hay permanencia.
      </p>
    </form>
  );
}
