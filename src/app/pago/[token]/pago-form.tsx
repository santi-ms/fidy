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
 *
 * LOS DATOS DE LA FACTURA SE PIDEN ACÁ, y no después. La portada promete
 * factura A o B a nombre del CUIT del comercio, todos los meses. Pedirlos
 * después es salir a buscarlos por WhatsApp uno por uno, y el que paga y no
 * recibe factura la primera semana ya empezó mal. Son tres campos y están
 * abajo del pago, para que la decisión de pagar no se tome mirando un
 * formulario de AFIP.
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
  const [cuit, setCuit] = useState("");
  const [razonSocial, setRazonSocial] = useState("");
  const [iva, setIva] = useState<"responsable_inscripto" | "monotributista" | "consumidor_final">(
    "monotributista",
  );
  const [yendo, setYendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Sólo dígitos, hasta once. Se acepta con o sin guiones al pegarlo. */
  const cuitLimpio = cuit.replace(/\D/g, "").slice(0, 11);

  async function ir(e: React.FormEvent) {
    e.preventDefault();
    if (yendo) return;
    setYendo(true);
    setError(null);

    try {
      const res = await fetch("/api/pago", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          plan: elegido,
          email: email.trim(),
          cuit: cuitLimpio,
          razonSocial: razonSocial.trim(),
          iva,
        }),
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
          el comprobante y la factura de cada mes.
        </span>
      </div>

      <fieldset className="pago-factura">
        <legend>Para la factura</legend>
        <div className="field">
          <label htmlFor="pago-iva">Condición frente al IVA</label>
          <select id="pago-iva" value={iva} onChange={(e) => setIva(e.target.value as typeof iva)}>
            <option value="monotributista">Monotributista (factura B)</option>
            <option value="responsable_inscripto">Responsable inscripto (factura A)</option>
            <option value="consumidor_final">Consumidor final (factura B)</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="pago-cuit">CUIT</label>
          <input
            id="pago-cuit"
            inputMode="numeric"
            autoComplete="off"
            value={cuit}
            onChange={(e) => setCuit(e.target.value)}
            placeholder="20-12345678-9"
            required
          />
          {cuit && cuitLimpio.length !== 11 && (
            <span className="error">Son once números.</span>
          )}
        </div>
        <div className="field">
          <label htmlFor="pago-razon">Razón social o nombre</label>
          <input
            id="pago-razon"
            autoComplete="organization"
            value={razonSocial}
            onChange={(e) => setRazonSocial(e.target.value)}
            placeholder="Como figura en AFIP"
            required
            maxLength={120}
          />
        </div>
      </fieldset>

      {error && (
        <p className="reg-error" role="alert">
          {error}{" "}
          <a href={`${waBase}${encodeURIComponent("Hola! Tuve un problema para pagar Fidy.")}`}>
            Escribinos
          </a>
          .
        </p>
      )}

      <button
        type="submit"
        className="btn-ember btn-ember-ancho"
        disabled={yendo || !email.trim() || cuitLimpio.length !== 11 || !razonSocial.trim()}
      >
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
