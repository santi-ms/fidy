"use client";

/**
 * El PIN del mostrador: verlo y cambiarlo.
 *
 * Es el número que teclea quien atiende antes de cargar un sello, y hasta hoy
 * se mostraba una sola vez, cuando se daba de alta el local. Si el cajero lo
 * olvidaba, el mostrador quedaba sin poder cargar nada: no había pantalla que
 * lo dijera, ni forma de cambiarlo, y había que ir a buscarlo a la base de
 * datos. Un local parado en la hora pico por un número de cuatro dígitos.
 *
 * Arranca tapado. No porque sea un secreto —cuatro dígitos no lo son— sino
 * porque este panel se abre en el mostrador con gente del otro lado del
 * mostrador, y no hay razón para que el número quede a la vista de todos
 * mientras el dueño mira otra cosa.
 */

import { useState } from "react";
import { Aviso, guardadoConAviso } from "./aviso";

export interface Persona {
  id: string;
  nombre: string;
  pin: string | null;
  activo: boolean;
}

export function PinForm({ token, gente }: { token: string; gente: Persona[] }) {
  const [verlos, setVerlos] = useState(false);

  return (
    <div className="ajuste">
      <h3>El PIN del mostrador</h3>
      <p className="small muted" style={{ margin: "0 0 14px", maxWidth: "52ch" }}>
        Es el número que pone quien atiende, en su celular, antes de cargar un
        sello. Sirve para saber quién cargó cada venta.
      </p>

      {gente.length === 0 ? (
        <p className="small muted">
          Tu local todavía no tiene a nadie cargado en el mostrador. Escribinos y
          lo resolvemos.
        </p>
      ) : (
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setVerlos((v) => !v)}
            style={{ marginBottom: 14 }}
          >
            {verlos ? "Ocultar" : "Ver el PIN"}
          </button>

          <div style={{ display: "grid", gap: 14 }}>
            {gente
              .filter((p) => p.activo)
              .map((p) => (
                <Fila key={p.id} token={token} persona={p} verlos={verlos} />
              ))}
          </div>
        </>
      )}
    </div>
  );
}

function Fila({
  token,
  persona,
  verlos,
}: {
  token: string;
  persona: Persona;
  verlos: boolean;
}) {
  const [cambiando, setCambiando] = useState(false);
  const [nuevo, setNuevo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function guardar() {
    if (guardando) return;
    if (!/^\d{4,6}$/.test(nuevo)) {
      setError("El PIN son 4 a 6 números.");
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/panel/${token}/pin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId: persona.id, pin: nuevo }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; aviso?: string | null };
      if (!data.ok) {
        setError(data.error ?? "No se pudo cambiar.");
        setGuardando(false);
        return;
      }
      if (guardadoConAviso(data, setAviso)) setGuardando(false);
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <div
      style={{
        border: "1px solid var(--linea, #e5e5e5)",
        borderRadius: 8,
        padding: "12px 14px",
      }}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontWeight: 600 }}>{persona.nombre}</span>
        <span
          className="mono"
          style={{ fontSize: 20, letterSpacing: ".18em", flex: "1 1 auto" }}
        >
          {persona.pin ? (verlos ? persona.pin : "••••") : "sin PIN"}
        </span>
        {!cambiando && (
          <button type="button" className="btn btn-ghost" onClick={() => setCambiando(true)}>
            Cambiarlo
          </button>
        )}
      </div>

      {cambiando && (
        <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
          <label>
            <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
              El PIN nuevo
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={nuevo}
              onChange={(e) => setNuevo(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="4 a 6 números"
              style={{ width: 140 }}
              autoFocus
            />
          </label>
          <button type="button" className="btn btn-accent" onClick={guardar} disabled={guardando}>
            {guardando ? "Guardando..." : "Guardar"}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setCambiando(false);
              setNuevo("");
              setError(null);
            }}
          >
            Cancelar
          </button>
        </div>
      )}

      {error && (
        <p className="error" role="alert" style={{ marginBottom: 0 }}>
          {error}
        </p>
      )}
      <Aviso texto={aviso} />

      {cambiando && (
        <p className="small muted" style={{ margin: "10px 0 0", maxWidth: "48ch" }}>
          Avisale al que atiende antes de cambiarlo: con el PIN viejo el escáner
          deja de andar en el acto.
        </p>
      )}
    </div>
  );
}
