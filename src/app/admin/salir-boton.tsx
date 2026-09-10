"use client";

/** Cerrar la sesión de agencia. */

import { useState } from "react";

export function SalirBoton() {
  const [saliendo, setSaliendo] = useState(false);

  async function salir() {
    if (saliendo) return;
    setSaliendo(true);
    await fetch("/api/admin/salir", { method: "POST" }).catch(() => {});
    // A la pantalla de entrar y no a la portada: casi siempre uno sale para
    // entrar con la otra cuenta.
    location.href = "/admin/entrar";
  }

  return (
    <button type="button" className="btn btn-ghost" onClick={salir} disabled={saliendo}>
      {saliendo ? "Saliendo..." : "Salir"}
    </button>
  );
}
