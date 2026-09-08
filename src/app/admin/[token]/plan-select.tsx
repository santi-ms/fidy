"use client";

/**
 * El plan de un comercio, en la tabla del panel de agencia.
 *
 * Es un `select` y no un botón de "pasar a pago": los tres estados existen y se
 * va en las dos direcciones. Alguien deja de pagar, alguien pasa de mensual a
 * anual, a alguien se le regala un mes. Un botón obligaría a inventar tres.
 *
 * No pide confirmar. Cambiar el plan no borra nada: sube o baja un tope, y se
 * arregla eligiendo de nuevo.
 */

import { useState } from "react";

const PLANES = [
  { id: "free", nombre: "Gratis (tope 10)" },
  { id: "mensual", nombre: "Mensual" },
  { id: "anual", nombre: "Anual" },
];

export function PlanSelect({
  token,
  businessId,
  actual,
}: {
  token: string;
  businessId: string;
  actual: string;
}) {
  const [plan, setPlan] = useState(actual);
  const [estado, setEstado] = useState<"quieto" | "yendo" | "listo" | "error">("quieto");

  async function cambiar(nuevo: string) {
    const antes = plan;
    setPlan(nuevo);
    setEstado("yendo");
    try {
      const res = await fetch("/api/admin/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ businessId, plan: nuevo }),
      });
      const data = (await res.json()) as { ok: boolean };
      if (!data.ok) {
        setPlan(antes);
        setEstado("error");
        return;
      }
      setEstado("listo");
    } catch {
      setPlan(antes);
      setEstado("error");
    }
  }

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <select
        value={plan}
        onChange={(e) => cambiar(e.target.value)}
        disabled={estado === "yendo"}
        aria-label="Plan del comercio"
        style={{ font: "inherit", fontSize: 13, padding: "2px 4px" }}
      >
        {PLANES.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nombre}
          </option>
        ))}
      </select>
      {estado === "listo" && <span className="muted small">✓</span>}
      {estado === "error" && <span className="small" style={{ color: "#c0392b" }}>falló</span>}
    </span>
  );
}
