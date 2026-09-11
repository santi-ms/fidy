"use client";

/**
 * Borrarle la contraseña a un comercio que se quedó afuera.
 *
 * Pide confirmar con el nombre adelante. Es una fila entre muchas en una tabla
 * apretada, y apretar el botón de la fila de al lado le sacaría la contraseña a
 * un comercio que estaba entrando bien.
 *
 * Al destrabar, el link del panel CAMBIA (ver /api/admin/destrabar). Por eso
 * el botón no dice "destrabado" y listo: muestra el link nuevo con un botón
 * para copiarlo, porque ese link es lo único que hay que mandarle al dueño y
 * el viejo, el que tiene guardado, ya no abre nada.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";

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
  const router = useRouter();
  const [estado, setEstado] = useState<"quieto" | "yendo" | "listo" | "error">("quieto");
  const [linkNuevo, setLinkNuevo] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  if (!tieneClave) {
    return (
      <span className="muted" title="Todavía no creó su acceso: el link le alcanza.">
        sin clave
      </span>
    );
  }

  if (estado === "listo" && linkNuevo) {
    return (
      <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span className="muted">destrabado · mandale el link nuevo:</span>
        <button
          type="button"
          className="btn btn-ghost"
          style={{ padding: "2px 8px", fontSize: 12 }}
          onClick={() => {
            navigator.clipboard?.writeText(linkNuevo);
            setCopiado(true);
          }}
        >
          {copiado ? "copiado" : "copiar link"}
        </button>
      </span>
    );
  }

  async function destrabar() {
    if (estado === "yendo") return;
    if (
      !confirm(
        `¿Borrarle la contraseña a ${nombre}?\n\n` +
          `Le cambia el link del panel: el que tiene guardado deja de servir y hay que mandarle el nuevo. ` +
          `Con ese link elige una contraseña nueva.`,
      )
    ) {
      return;
    }
    setEstado("yendo");
    try {
      const res = await fetch("/api/admin/destrabar", {
        method: "POST",
        headers: cabeceras(token),
        body: JSON.stringify({ businessId }),
      });
      const data = (await res.json()) as { ok: boolean; panel_token?: string };
      if (data.ok && data.panel_token) {
        setLinkNuevo(`${window.location.origin}/panel/${data.panel_token}`);
        setEstado("listo");
        // La columna "Panel" de la tabla todavía muestra el link viejo.
        router.refresh();
      } else {
        setEstado("error");
      }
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
