"use client";

import { useState } from "react";

export function EntrarForm({ destino }: { destino: string | null }) {
  const [mail, setMail] = useState("");
  const [clave, setClave] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando || !mail.trim() || !clave) return;
    setEnviando(true);
    setError(null);

    try {
      const res = await fetch("/api/panel/entrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mail: mail.trim(), clave, destino }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; volver?: string };
      if (!data.ok) {
        setError(data.error ?? "No pudimos entrar.");
        setClave("");
        setEnviando(false);
        return;
      }
      location.href = data.volver ?? "/";
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={entrar} className="ajuste">
      <div className="field">
        <label htmlFor="en-mail">Mail</label>
        <input
          id="en-mail"
          type="email"
          autoComplete="username"
          inputMode="email"
          value={mail}
          onChange={(e) => setMail(e.target.value)}
          required
          autoFocus
        />
      </div>

      <div className="field">
        <label htmlFor="en-clave">Contraseña</label>
        <input
          id="en-clave"
          type="password"
          autoComplete="current-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          required
        />
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="btn btn-accent"
        disabled={enviando || !mail.trim() || !clave}
      >
        {enviando ? "Entrando..." : "Entrar"}
      </button>

      <p className="small muted" style={{ marginTop: 20 }}>
        <a href="/panel/olvide">Me olvidé la contraseña</a>
      </p>
    </form>
  );
}
