"use client";

/**
 * El mensaje de "listo" es el mismo exista o no ese mail.
 *
 * Si dijéramos "ese mail no está registrado", cualquiera podría averiguar qué
 * comercios usan Fidy probando direcciones. La respuesta siempre igual cuesta
 * un poco de claridad y evita eso.
 */

import { useState } from "react";

export function OlvideForm() {
  const [mail, setMail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pedir(e: React.FormEvent) {
    e.preventDefault();
    if (enviando || !mail.trim()) return;
    setEnviando(true);
    setError(null);

    try {
      const res = await fetch("/api/panel/olvide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mail: mail.trim() }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo enviar.");
        setEnviando(false);
        return;
      }
      setListo(true);
      setEnviando(false);
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setEnviando(false);
    }
  }

  if (listo) {
    return (
      <div className="ajuste">
        <p style={{ fontSize: 16, margin: 0 }}>
          Si <b>{mail.trim()}</b> es el mail de un local, ya salió el link para
          elegir una contraseña nueva.
        </p>
        <p className="small muted" style={{ marginTop: 12 }}>
          Vale por dos horas. Si no lo ves, mirá en correo no deseado.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={pedir} className="ajuste">
      <div className="field">
        <label htmlFor="ol-mail">Tu mail</label>
        <input
          id="ol-mail"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={mail}
          onChange={(e) => setMail(e.target.value)}
          required
          autoFocus
        />
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn btn-accent" disabled={enviando || !mail.trim()}>
        {enviando ? "Enviando..." : "Mandame el link"}
      </button>
    </form>
  );
}
