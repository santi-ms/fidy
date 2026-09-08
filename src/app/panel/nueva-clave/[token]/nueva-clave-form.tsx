"use client";

import { useState } from "react";

export function NuevaClaveForm({ token }: { token: string }) {
  const [clave, setClave] = useState("");
  const [repetida, setRepetida] = useState("");
  const [ver, setVer] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const corta = clave.length > 0 && clave.length < 8;
  const noCoinciden = repetida.length > 0 && clave !== repetida;
  const listo = clave.length >= 8 && clave === repetida;

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando || !listo) return;
    setEnviando(true);
    setError(null);

    try {
      const res = await fetch("/api/panel/nueva-clave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, clave }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo guardar.");
        setEnviando(false);
        return;
      }
      location.href = "/panel/entrar";
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="ajuste">
      <div className="field">
        <label htmlFor="nc-clave">Contraseña nueva</label>
        <input
          id="nc-clave"
          type={ver ? "text" : "password"}
          autoComplete="new-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          aria-invalid={corta || undefined}
          required
          autoFocus
        />
        <span className="hint">
          {corta ? `Te faltan ${8 - clave.length} caracteres.` : "Al menos 8 caracteres."}
        </span>
      </div>

      <div className="field">
        <label htmlFor="nc-repetida">Repetila</label>
        <input
          id="nc-repetida"
          type={ver ? "text" : "password"}
          autoComplete="new-password"
          value={repetida}
          onChange={(e) => setRepetida(e.target.value)}
          aria-invalid={noCoinciden || undefined}
          required
        />
        {noCoinciden && <span className="hint">Las dos no son iguales.</span>}
      </div>

      <label
        style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, margin: "0 0 16px" }}
      >
        <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} />
        Mostrar la contraseña
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn btn-accent" disabled={!listo || enviando}>
        {enviando ? "Guardando..." : "Guardar y entrar"}
      </button>
    </form>
  );
}
