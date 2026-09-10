"use client";

/** Mail y contraseña para entrar al panel de agencia. */

import { useState } from "react";

export function EntrarForm() {
  const [mail, setMail] = useState("");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (entrando) return;
    setEntrando(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/entrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: mail, clave }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo entrar.");
        setEntrando(false);
        return;
      }
      // Recarga entera y no navegación del router: la sesión es una cookie
      // nueva y hay que rehacer el render del servidor con ella puesta.
      location.href = "/admin";
    } catch {
      setError("Se cortó la conexión.");
      setEntrando(false);
    }
  }

  return (
    <form onSubmit={entrar} style={{ display: "grid", gap: 14 }}>
      <label>
        <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
          Tu mail
        </span>
        <input
          type="email"
          value={mail}
          onChange={(e) => setMail(e.target.value)}
          autoComplete="username"
          autoFocus
          required
          style={{ width: "100%" }}
        />
      </label>

      <label>
        <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
          Tu contraseña
        </span>
        <input
          type={verClave ? "text" : "password"}
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          autoComplete="current-password"
          required
          style={{ width: "100%" }}
        />
        <button
          type="button"
          className="btn btn-ghost small"
          onClick={() => setVerClave((v) => !v)}
          style={{ marginTop: 6, padding: "4px 8px", fontSize: 13 }}
        >
          {verClave ? "Ocultar" : "Ver"} la contraseña
        </button>
      </label>

      {error && (
        <p className="error" role="alert" style={{ margin: 0 }}>
          {error}
        </p>
      )}

      <button type="submit" className="btn btn-accent" disabled={entrando}>
        {entrando ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}
