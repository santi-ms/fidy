"use client";

/**
 * Quién puede entrar al panel de agencia.
 *
 * Es la pantalla que reemplaza al link secreto. Con dos socios y una cartera de
 * comercios, hace falta poder darle acceso a uno y sacárselo al otro sin que el
 * cambio afecte a nadie más, y saber en cualquier momento quién tiene la llave.
 *
 * El formulario sirve para dar de alta y también para cambiarle la clave a
 * alguien que ya está: es la misma operación desde la base, y separarlas en dos
 * pantallas sólo agregaría una decisión antes de empezar a escribir.
 */

import { useState } from "react";

export interface UsuarioFila {
  id: string;
  email: string;
  nombre: string;
  tieneClave: boolean;
  activo: boolean;
  ultimoAcceso: string | null;
}

export function AccesosForm({
  token,
  usuarios,
  yo,
}: {
  /** Sólo viene por el camino de emergencia. */
  token?: string;
  usuarios: UsuarioFila[];
  /** El mail de quien está mirando, para no dejarlo sacarse el acceso solo. */
  yo?: string;
}) {
  const [nombre, setNombre] = useState("");
  const [mail, setMail] = useState("");
  const [clave, setClave] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);

  const activos = usuarios.filter((u) => u.activo && u.tieneClave).length;

  function cabecera(): HeadersInit {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (token) h.Authorization = `Bearer ${token}`;
    return h;
  }

  async function guardar() {
    if (guardando) return;
    setGuardando(true);
    setError(null);
    setListo(null);
    try {
      const res = await fetch("/api/admin/accesos", {
        method: "POST",
        headers: cabecera(),
        body: JSON.stringify({ nombre, email: mail, clave }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo.");
        setGuardando(false);
        return;
      }
      setListo(`Listo. ${mail} ya puede entrar en fidy.com.ar/admin`);
      setNombre("");
      setMail("");
      setClave("");
      setGuardando(false);
      setTimeout(() => location.reload(), 1200);
    } catch {
      setError("Se cortó la conexión.");
      setGuardando(false);
    }
  }

  async function quitar(u: UsuarioFila) {
    if (!confirm(`¿Sacarle el acceso a ${u.nombre}? Se le cierran las sesiones abiertas.`)) return;
    setError(null);
    const res = await fetch("/api/admin/accesos", {
      method: "PATCH",
      headers: cabecera(),
      body: JSON.stringify({ id: u.id }),
    });
    const data = (await res.json()) as { ok: boolean; error?: string };
    if (!data.ok) {
      setError(data.error ?? "No se pudo.");
      return;
    }
    location.reload();
  }

  return (
    <>
      <p className="muted small" style={{ maxWidth: "62ch" }}>
        Cada uno entra con su mail y su contraseña en <b>fidy.com.ar/admin</b>. El
        link con el código largo sigue funcionando como llave de emergencia, para
        cuando alguien se queda afuera.
      </p>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", margin: "16px 0" }}>
        <label style={{ flex: "1 1 140px" }}>
          <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
            Nombre
          </span>
          <input
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Santiago"
            maxLength={80}
            style={{ width: "100%" }}
          />
        </label>
        <label style={{ flex: "1 1 200px" }}>
          <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
            Mail
          </span>
          <input
            type="email"
            value={mail}
            onChange={(e) => setMail(e.target.value)}
            autoComplete="off"
            style={{ width: "100%" }}
          />
        </label>
        <label style={{ flex: "1 1 160px" }}>
          <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
            Contraseña
          </span>
          <input
            type="password"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            autoComplete="new-password"
            style={{ width: "100%" }}
          />
        </label>
        <button type="button" className="btn btn-accent" onClick={guardar} disabled={guardando}>
          {guardando ? "Guardando..." : "Dar acceso"}
        </button>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {listo && <p className="small" style={{ color: "var(--verde, #1f7a4d)" }}>{listo}</p>}

      {usuarios.length === 0 ? (
        <p className="muted small">
          Todavía no hay ningún acceso. Creá el tuyo con el formulario de arriba.
        </p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Quién</th>
                <th>Estado</th>
                <th>Último acceso</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <td>
                    <b>{u.nombre}</b>
                    <br />
                    <span className="small muted">{u.email}</span>
                  </td>
                  <td className="small">
                    {!u.activo
                      ? "sin acceso"
                      : u.tieneClave
                        ? "activo"
                        : "falta que elija su contraseña"}
                  </td>
                  <td className="small muted">{u.ultimoAcceso ?? "nunca entró"}</td>
                  <td>
                    {u.activo && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => quitar(u)}
                        // No dejarse afuera a uno mismo, ni dejar la cuenta sin
                        // nadie que pueda entrar sin la llave de emergencia.
                        disabled={u.email === yo || (u.tieneClave && activos <= 1)}
                        title={
                          u.email === yo
                            ? "No te podés sacar el acceso a vos mismo"
                            : activos <= 1
                              ? "Es el único acceso que queda"
                              : undefined
                        }
                      >
                        Sacar acceso
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
