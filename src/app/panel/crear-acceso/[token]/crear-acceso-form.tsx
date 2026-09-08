"use client";

/**
 * Mail y contraseña, la primera vez.
 *
 * El aviso de qué anda mal aparece mientras escribe y no al apretar el botón.
 * Enterarse de que la contraseña era corta después de haberla escrito dos
 * veces es la forma más rápida de que alguien elija "12345678" en el segundo
 * intento, que es exactamente lo que no queremos.
 */

import { useState } from "react";

export function CrearAccesoForm({
  token,
  porMail,
}: {
  token: string;
  /** Si el envío de mails está prendido. Decide qué se le puede prometer. */
  porMail: boolean;
}) {
  const [mail, setMail] = useState("");
  const [clave, setClave] = useState("");
  const [repetida, setRepetida] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail.trim());
  const cortaAun = clave.length > 0 && clave.length < 8;
  const noCoinciden = repetida.length > 0 && clave !== repetida;
  const listo = mailOk && clave.length >= 8 && clave === repetida;

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando || !listo) return;
    setEnviando(true);
    setError(null);

    try {
      const res = await fetch("/api/panel/crear-acceso", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, mail: mail.trim(), clave }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; volver?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo guardar.");
        setEnviando(false);
        return;
      }
      // Queda la sesión abierta: crear el acceso y tener que entrar de nuevo
      // sería pedirle la contraseña a alguien que la acaba de elegir.
      location.href = data.volver ?? `/panel/${token}`;
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="ajuste">
      <div className="field">
        <label htmlFor="ca-mail">Tu mail</label>
        <input
          id="ca-mail"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={mail}
          onChange={(e) => setMail(e.target.value)}
          placeholder="vos@tucomercio.com.ar"
          required
        />
        <span className="hint">
          {porMail
            ? "Con este mail vas a entrar de ahora en más, y es a donde te mandamos el link si te olvidás la contraseña."
            : "Con este mail vas a entrar de ahora en más. Anotá la contraseña en algún lado: todavía no mandamos mails de recuperación, así que si te la olvidás hay que escribirnos por WhatsApp para destrabarte."}
        </span>
      </div>

      <div className="field">
        <label htmlFor="ca-clave">Una contraseña</label>
        <input
          id="ca-clave"
          type={verClave ? "text" : "password"}
          autoComplete="new-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          aria-invalid={cortaAun || undefined}
          required
        />
        <span className="hint">
          {cortaAun
            ? `Te faltan ${8 - clave.length} caracteres.`
            : "Al menos 8 caracteres. Una frase que te acuerdes sirve más que algo corto y raro."}
        </span>
      </div>

      <div className="field">
        <label htmlFor="ca-repetida">Repetila</label>
        <input
          id="ca-repetida"
          type={verClave ? "text" : "password"}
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
        <input
          type="checkbox"
          checked={verClave}
          onChange={(e) => setVerClave(e.target.checked)}
        />
        Mostrar la contraseña
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn btn-accent" disabled={!listo || enviando}>
        {enviando ? "Guardando..." : "Crear mi acceso"}
      </button>
    </form>
  );
}
