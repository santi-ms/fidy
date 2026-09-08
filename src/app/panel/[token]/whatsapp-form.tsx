"use client";

/**
 * El WhatsApp del local.
 *
 * Un campo y un tilde, y el tilde es lo importante: ese número tiene dos usos
 * que no son el mismo, y hasta ahora sólo existía el primero.
 *
 *   · Siempre — es por donde le escribimos nosotros al dueño.
 *   · Si lo publica — aparece como contacto en la tarjeta de cada cliente.
 *
 * Arranca apagado incluso para los comercios que ya tienen el número cargado.
 * Que esté en nuestra base no significa que su dueño lo haya querido en la
 * billetera de doscientas personas, y es su celular personal en la mayoría de
 * los casos.
 */

import { useState } from "react";
import { Aviso, guardadoConAviso } from "./aviso";

export function WhatsappForm({
  token,
  actual,
  publicoActual,
}: {
  token: string;
  /** Ya formateado para leer, o vacío. */
  actual: string;
  publicoActual: boolean;
}) {
  const [telefono, setTelefono] = useState(actual);
  const [publico, setPublico] = useState(publicoActual);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cambio = telefono.trim() !== actual.trim() || publico !== publicoActual;

  async function guardar() {
    if (guardando || !cambio) return;
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/panel/${token}/whatsapp`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telefono: telefono.trim(), publico }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo guardar.");
        setGuardando(false);
        return;
      }
      if (guardadoConAviso(data as { aviso?: string | null }, setAviso)) setGuardando(false);
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <div className="ajuste">
      <h3>Tu WhatsApp</h3>

      <div className="field">
        <label htmlFor="wa-numero">El número</label>
        <input
          id="wa-numero"
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          placeholder="376 15 123-4567"
          inputMode="tel"
          autoComplete="tel"
        />
        <span className="hint">Es por donde te escribimos nosotros.</span>
      </div>

      <label className="checkbox" style={{ marginTop: 10 }}>
        <input
          type="checkbox"
          checked={publico}
          onChange={(e) => setPublico(e.target.checked)}
        />
        <span>
          Mostrarlo en la tarjeta de mis clientes
          <br />
          <span className="hint">
            Les aparece un botón para escribirte desde su billetera. Si es tu
            celular personal, pensalo: lo van a ver todos.
          </span>
        </span>
      </label>

      <Aviso texto={aviso} />
      {error && (
        <p className="error" style={{ marginTop: 10 }} role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        className="btn btn-accent"
        onClick={guardar}
        disabled={!cambio || guardando}
        style={{ marginTop: 12 }}
      >
        {guardando ? "Guardando..." : "Guardar"}
      </button>
    </div>
  );
}
