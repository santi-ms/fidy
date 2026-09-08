"use client";

/**
 * Salir del panel.
 *
 * Discreto a propósito: es un botón que se usa una vez cada mucho, y ponerlo
 * grande al lado de las cosas que el dueño toca todos los días es pedir que
 * alguien se desloguee sin querer mientras carga un sello.
 */

import { useState } from "react";

export function SalirBoton() {
  const [saliendo, setSaliendo] = useState(false);

  async function salir() {
    if (saliendo) return;
    setSaliendo(true);
    try {
      await fetch("/api/panel/salir", { method: "POST" });
    } catch {
      // Da igual: si no llegó, la cookie sigue puesta y el dueño lo va a ver.
    }
    location.href = "/panel/entrar";
  }

  return (
    <button
      type="button"
      onClick={salir}
      disabled={saliendo}
      className="small muted"
      style={{
        background: "none",
        border: "none",
        padding: 0,
        cursor: "pointer",
        textDecoration: "underline",
        font: "inherit",
      }}
    >
      {saliendo ? "Saliendo..." : "Salir"}
    </button>
  );
}
