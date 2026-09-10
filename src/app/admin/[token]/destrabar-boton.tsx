"use client";

/**
 * Borrarle la contraseña a un comercio que se quedó afuera.
 *
 * Pide confirmar con el nombre adelante. Es una fila entre muchas en una tabla
 * apretada, y apretar el botón de la fila de al lado le sacaría la contraseña a
 * un comercio que estaba entrando bien.
 */

import { useState } from "react";

/**
 * Las cabeceras de una petición al panel de agencia.
 *
 * El token sólo existe cuando se entró por la llave de emergencia. Por la
 * puerta de todos los días no hay token: la sesión viaja en la cookie, que el
 * navegador manda sola por ser el mismo origen.
 */
function cabeceras(token?: string): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

export function DestrabarBoton({
  token,
  businessId,
  nombre,
  tieneClave,
}: {
  token?: string;
  businessId: string;
  nombre: string;
  tieneClave: boolean;
}) {
  const [estado, setEstado] = useState<"quieto" | "yendo" | "listo" | "error">("quieto");

  if (!tieneClave) {
    return (
      <span className="muted" title="Todavía no creó su acceso: el link le alcanza.">
        sin clave
      </span>
    );
  }

  if (estado === "listo") {
    return <span className="muted">destrabado</span>;
  }

  async function destrabar() {
    if (estado === "yendo") return;
    if (!confirm(`¿Borrarle la contraseña a ${nombre}?\n\nCon el link de siempre va a poder elegir una nueva.`)) {
      return;
    }
    setEstado("yendo");
    try {
      const res = await fetch("/api/admin/destrabar", {
        method: "POST",
        headers: cabeceras(token),
        body: JSON.stringify({ businessId }),
      });
      const data = (await res.json()) as { ok: boolean };
      setEstado(data.ok ? "listo" : "error");
    } catch {
      setEstado("error");
    }
  }

  return (
    <button
      type="button"
      onClick={destrabar}
      disabled={estado === "yendo"}
      style={{
        background: "none",
        border: "none",
        padding: 0,
        cursor: "pointer",
        textDecoration: "underline",
        font: "inherit",
        color: estado === "error" ? "var(--rojo, #c0392b)" : "inherit",
      }}
      title="Le borra la contraseña para que pueda elegir una nueva con su link"
    >
      {estado === "yendo" ? "..." : estado === "error" ? "falló" : "Destrabar"}
    </button>
  );
}
