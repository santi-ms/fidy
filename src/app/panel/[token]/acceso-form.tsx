"use client";

/**
 * Tu acceso: contraseña, mail y sesiones abiertas.
 *
 * Lo pliega el grupo que lo envuelve en la página, como el resto de los
 * ajustes. Un dueño toca esto tres veces por año; abierto le empujaría hacia
 * abajo las secciones que mira todos los días.
 */

import { useState } from "react";
import type { SesionAbierta } from "@/lib/panel-auth";

// Acá no se formatea ninguna fecha, a propósito. Los dos textos —"hace 3 horas"
// y la fecha de entrada— vienen ya escritos desde el servidor. Calcular la hora
// o correr un Intl.DateTimeFormat en un componente de cliente da un resultado
// apenas distinto al del HTML del servidor, y React tira un error de hidratación
// en cada carga del panel. Costó encontrarlo: el texto se ve bien igual.

export function AccesoForm({
  token,
  mailActual,
  sesiones,
}: {
  token: string;
  mailActual: string | null;
  sesiones: SesionAbierta[];
}) {
  return (
    <div className="ajuste" style={{ display: "grid", gap: 32 }}>
      <Clave token={token} />
      <Mail token={token} mailActual={mailActual} />
      <Sesiones token={token} sesiones={sesiones} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Clave({ token }: { token: string }) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetida, setRepetida] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);

  const corta = nueva.length > 0 && nueva.length < 8;
  const noCoinciden = repetida.length > 0 && nueva !== repetida;
  const puede = actual.length > 0 && nueva.length >= 8 && nueva === repetida;

  async function guardar() {
    if (guardando || !puede) return;
    setGuardando(true);
    setError(null);
    setListo(null);
    try {
      const res = await fetch(`/api/panel/${token}/clave`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claveActual: actual, claveNueva: nueva }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; cerradas?: number };
      if (!data.ok) {
        setError(data.error ?? "No se pudo guardar.");
        setGuardando(false);
        return;
      }
      setActual("");
      setNueva("");
      setRepetida("");
      setListo(
        data.cerradas
          ? `Listo. Cerré ${data.cerradas} ${data.cerradas === 1 ? "sesión" : "sesiones"} en otros aparatos.`
          : "Listo, ya la cambiaste.",
      );
      setGuardando(false);
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <div>
      <h4 style={{ margin: "0 0 4px", fontSize: 15 }}>Cambiar la contraseña</h4>
      <p className="small muted" style={{ margin: "0 0 14px", maxWidth: "48ch" }}>
        Al cambiarla se cierran las sesiones abiertas en otros aparatos. La de esta
        pantalla queda.
      </p>

      <div className="field">
        <label htmlFor="ac-actual">La de ahora</label>
        <input
          id="ac-actual"
          type="password"
          autoComplete="current-password"
          value={actual}
          onChange={(e) => setActual(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="ac-nueva">La nueva</label>
        <input
          id="ac-nueva"
          type="password"
          autoComplete="new-password"
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          aria-invalid={corta || undefined}
        />
        <span className="hint">
          {corta ? `Te faltan ${8 - nueva.length} caracteres.` : "Al menos 8 caracteres."}
        </span>
      </div>
      <div className="field">
        <label htmlFor="ac-repetida">Repetila</label>
        <input
          id="ac-repetida"
          type="password"
          autoComplete="new-password"
          value={repetida}
          onChange={(e) => setRepetida(e.target.value)}
          aria-invalid={noCoinciden || undefined}
        />
        {noCoinciden && <span className="hint">Las dos no son iguales.</span>}
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {listo && <p className="small" style={{ color: "var(--ok, #2d7d46)" }}>{listo}</p>}

      <button
        type="button"
        className="btn btn-accent"
        onClick={guardar}
        disabled={!puede || guardando}
      >
        {guardando ? "Guardando..." : "Cambiar la contraseña"}
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Mail({ token, mailActual }: { token: string; mailActual: string | null }) {
  const [mail, setMail] = useState(mailActual ?? "");
  const [clave, setClave] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);

  const valido = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail.trim());
  const cambio = mail.trim().toLowerCase() !== (mailActual ?? "").toLowerCase();
  const puede = valido && cambio && clave.length > 0;

  async function guardar() {
    if (guardando || !puede) return;
    setGuardando(true);
    setError(null);
    setListo(false);
    try {
      const res = await fetch(`/api/panel/${token}/mail`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clave, mail: mail.trim() }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo guardar.");
        setGuardando(false);
        return;
      }
      setClave("");
      setListo(true);
      setGuardando(false);
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <div>
      <h4 style={{ margin: "0 0 4px", fontSize: 15 }}>Tu mail</h4>
      <p className="small muted" style={{ margin: "0 0 14px", maxWidth: "48ch" }}>
        Con este entrás, y es a donde te llega el link si te olvidás la contraseña.
      </p>

      <div className="field">
        <label htmlFor="ac-mail">Mail</label>
        <input
          id="ac-mail"
          type="email"
          inputMode="email"
          value={mail}
          onChange={(e) => setMail(e.target.value)}
        />
      </div>
      {cambio && (
        <div className="field">
          <label htmlFor="ac-clave-mail">Tu contraseña, para confirmar</label>
          <input
            id="ac-clave-mail"
            type="password"
            autoComplete="current-password"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
          />
        </div>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {listo && <p className="small" style={{ color: "var(--ok, #2d7d46)" }}>Listo, mail cambiado.</p>}

      <button
        type="button"
        className="btn btn-accent"
        onClick={guardar}
        disabled={!puede || guardando}
      >
        {guardando ? "Guardando..." : "Cambiar el mail"}
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Sesiones({ token, sesiones }: { token: string; sesiones: SesionAbierta[] }) {
  const [cerrando, setCerrando] = useState(false);
  const [cerradas, setCerradas] = useState<number | null>(null);
  const otras = sesiones.filter((s) => !s.esta);

  async function cerrar() {
    if (cerrando) return;
    if (!confirm("¿Cerrar las sesiones de los otros aparatos?\n\nVan a tener que entrar de nuevo con tu mail y contraseña.")) return;
    setCerrando(true);
    try {
      const res = await fetch(`/api/panel/${token}/sesiones`, { method: "DELETE" });
      const data = (await res.json()) as { ok: boolean; cerradas?: number };
      setCerradas(data.ok ? (data.cerradas ?? 0) : null);
    } catch {
      setCerradas(null);
    }
    setCerrando(false);
  }

  return (
    <div>
      <h4 style={{ margin: "0 0 4px", fontSize: 15 }}>Dónde está abierto tu panel</h4>
      <p className="small muted" style={{ margin: "0 0 14px", maxWidth: "48ch" }}>
        Si ves algo que no reconocés, o perdiste un celular, cerralas.
      </p>

      <ul style={{ listStyle: "none", padding: 0, margin: "0 0 14px", display: "grid", gap: 8 }}>
        {sesiones.map((s) => (
          <li
            key={s.id}
            className="small"
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
              padding: "8px 12px",
              border: "1px solid var(--linea, #e5e5e5)",
              borderRadius: 8,
            }}
          >
            <span>
              <b>{s.aparato}</b>
              {s.esta && <span className="muted"> · este</span>}
            </span>
            <span className="muted" title={`Entró el ${s.desdeTexto}`}>
              {s.cuando}
            </span>
          </li>
        ))}
      </ul>

      {cerradas !== null && (
        <p className="small" style={{ color: "var(--ok, #2d7d46)" }}>
          {cerradas === 0
            ? "No había otras abiertas."
            : `Listo, cerré ${cerradas}. Recargá para verlo.`}
        </p>
      )}

      <button type="button" className="btn" onClick={cerrar} disabled={cerrando || otras.length === 0}>
        {cerrando
          ? "Cerrando..."
          : otras.length === 0
            ? "No hay otras abiertas"
            : `Cerrar las otras ${otras.length}`}
      </button>
    </div>
  );
}
