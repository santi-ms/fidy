"use client";

/**
 * "Deshacer", en la fila del movimiento.
 *
 * Va chiquito y sin color de alerta. Es una corrección, no una emergencia, y un
 * botón rojo al lado de cada venta invita a apretarlo por las dudas.
 *
 * Pide confirmar con lo que se va a dar de baja escrito adentro —"1 sello de
 * Ana"— porque en un celular las filas están a cinco milímetros y el dueño lo
 * está apretando con el cliente adelante, apurado.
 */

import { useState } from "react";

export function DeshacerBoton({
  token,
  serial,
  cliente,
  queDice,
}: {
  token: string;
  serial: string;
  cliente: string;
  /** Lo que dice la fila: "+1 sello", "Compró $4.200". */
  queDice: string;
}) {
  const [estado, setEstado] = useState<"quieto" | "yendo" | "listo">("quieto");
  const [error, setError] = useState<string | null>(null);

  if (estado === "listo") {
    return <span className="muted small">dado de baja</span>;
  }

  async function deshacer() {
    if (estado === "yendo") return;
    if (!confirm(`¿Dar de baja "${queDice}" de ${cliente}?\n\nLa tarjeta vuelve a como estaba. Queda registrado que se dio de baja.`)) {
      return;
    }
    setEstado("yendo");
    setError(null);
    try {
      const res = await fetch(`/api/panel/${token}/deshacer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serial }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; aviso?: string | null };
      if (!data.ok) {
        setError(data.error ?? "No se pudo deshacer.");
        setEstado("quieto");
        return;
      }
      if (data.aviso) {
        alert(data.aviso);
      }
      // Recarga: el movimiento nuevo, el saldo de la tarjeta y los contadores
      // de arriba cambian todos, y los tres se leen del servidor.
      location.reload();
    } catch {
      setError("Se cortó la conexión.");
      setEstado("quieto");
    }
  }

  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
      <button
        type="button"
        onClick={deshacer}
        disabled={estado === "yendo"}
        className="small muted"
        style={{
          background: "none",
          border: "none",
          padding: 0,
          cursor: "pointer",
          textDecoration: "underline",
          font: "inherit",
          textAlign: "left",
        }}
      >
        {estado === "yendo" ? "..." : "Deshacer"}
      </button>
      {error && (
        <span className="small" style={{ color: "var(--rojo, #c0392b)", maxWidth: "22ch" }}>
          {error}
        </span>
      )}
    </span>
  );
}
