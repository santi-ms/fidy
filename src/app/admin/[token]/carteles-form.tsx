"use client";

/**
 * Los carteles con código propio: fabricar y repartir.
 *
 * Esta pantalla existe para una secuencia que pasa en el mundo físico y no en
 * la base: se manda a imprimir una tanda de acrílicos sin saber a quién van, se
 * los mete en el baúl, y se los asigna en el mostrador del comercio mientras el
 * dueño mira. Por eso el orden de la tabla pone arriba los que están sin dueño,
 * que son los que hay en el baúl.
 *
 * La columna que importa no es "escaneos": es escaneos contra altas. Cien
 * escaneos y tres altas no es un cartel que funciona, es un formulario que
 * espanta. Un escaneo y un alta tampoco dice nada. Están los dos al lado a
 * propósito.
 */

import { useState } from "react";
import { ArmarCarteles } from "./armar-carteles";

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

export interface CartelFila {
  codigo: string;
  business_id: string | null;
  nota: string | null;
  escaneos: number;
  ultimo_escaneo_at: string | null;
  slug: string | null;
  nombre: string | null;
  altas_desde: number;
}

export interface ComercioOpcion {
  id: string;
  name: string;
}

export function CartelesForm({
  token,
  carteles,
  comercios,
  siteUrl,
}: {
  token?: string;
  carteles: CartelFila[];
  comercios: ComercioOpcion[];
  siteUrl: string;
}) {
  const [cuantos, setCuantos] = useState("10");
  const [nota, setNota] = useState("");
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nuevos, setNuevos] = useState<string[]>([]);
  const [asignando, setAsignando] = useState<string | null>(null);

  const sinAsignar = carteles.filter((c) => !c.business_id).length;

  async function fabricar() {
    if (creando) return;
    const n = Number(cuantos);
    if (!Number.isFinite(n) || n < 1 || n > 200) {
      setError("Entre 1 y 200.");
      return;
    }
    setCreando(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/carteles", {
        method: "POST",
        headers: cabeceras(token),
        body: JSON.stringify({ cuantos: n, nota: nota.trim() || undefined }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; codigos?: string[] };
      if (!data.ok) {
        setError(data.error ?? "No se pudo.");
        setCreando(false);
        return;
      }
      setNuevos(data.codigos ?? []);
      setCreando(false);
    } catch {
      setError("Se cortó la conexión.");
      setCreando(false);
    }
  }

  async function asignar(codigo: string, businessId: string) {
    setAsignando(codigo);
    setError(null);
    try {
      const res = await fetch("/api/admin/carteles", {
        method: "PATCH",
        headers: cabeceras(token),
        body: JSON.stringify({ codigo, businessId: businessId || null }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo asignar.");
        setAsignando(null);
        return;
      }
      location.reload();
    } catch {
      setError("Se cortó la conexión.");
      setAsignando(null);
    }
  }

  return (
    <>
      <p className="muted small" style={{ maxWidth: "62ch" }}>
        Un cartel es una pieza física: el acrílico del mostrador y el sticker NFC
        pegado atrás, los dos con el mismo código. Se imprime la tanda sin dueño
        y se asigna cuando se vende. Si el local cierra, se lo saca de asignado y
        el acrílico sirve para el próximo.
      </p>

      {/* --- Armar los archivos para imprenta ----------------------------- */}

      <ArmarCarteles token={token} />

      {/* --- Fabricar sueltos --------------------------------------------- */}

      <details style={{ margin: "26px 0 0", paddingTop: 22, borderTop: "1px solid var(--linea, #e5e5e5)" }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>
          Generar códigos sueltos, sin armar el cartel
        </summary>
        <p className="muted small" style={{ maxWidth: "62ch" }}>
          Para cuando el arte lo arma otro, o para reponer un acrílico roto.
        </p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", margin: "16px 0" }}>
        <label style={{ display: "block" }}>
          <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
            Cuántos
          </span>
          <input
            type="number"
            min={1}
            max={200}
            value={cuantos}
            onChange={(e) => setCuantos(e.target.value)}
            style={{ width: 90 }}
          />
        </label>
        <label style={{ display: "block", flex: "1 1 220px" }}>
          <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
            Nota, para acordarte cuál es cuál
          </span>
          <input
            type="text"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="tanda de septiembre"
            maxLength={120}
          />
        </label>
        <button type="button" className="btn btn-accent" onClick={fabricar} disabled={creando}>
          {creando ? "Generando..." : "Generar códigos"}
        </button>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      </details>

      {nuevos.length > 0 && (
        <div
          style={{
            border: "1px solid var(--linea, #e5e5e5)",
            borderRadius: 8,
            padding: "14px 16px",
            margin: "0 0 18px",
          }}
        >
          <p style={{ margin: "0 0 8px", fontWeight: 600 }}>
            {nuevos.length} {nuevos.length === 1 ? "código nuevo" : "códigos nuevos"}
          </p>
          <p className="small muted" style={{ margin: "0 0 10px" }}>
            Para armar cada cartel, en tu máquina:
            <br />
            <code>npm run cartel:qr -- arte.png --codigo {nuevos[0]}</code>
          </p>
          <p className="mono small" style={{ margin: 0, wordBreak: "break-all" }}>
            {nuevos.join("  ·  ")}
          </p>
        </div>
      )}

      {/* --- Listado ----------------------------------------------------- */}

      {carteles.length === 0 ? (
        <p className="muted">Todavía no generaste ninguno.</p>
      ) : (
        <>
          <p className="small muted">
            {carteles.length} en total · {sinAsignar} sin asignar
          </p>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Comercio</th>
                  <th style={{ textAlign: "right" }}>Escaneos</th>
                  <th style={{ textAlign: "right" }}>Altas</th>
                  <th>Nota</th>
                </tr>
              </thead>
              <tbody>
                {carteles.map((c) => (
                  <tr key={c.codigo}>
                    <td className="mono">
                      <b>{c.codigo}</b>
                      <br />
                      <span className="small muted" style={{ wordBreak: "break-all" }}>
                        {siteUrl}/q/{c.codigo}
                      </span>
                    </td>
                    <td>
                      <select
                        value={c.business_id ?? ""}
                        disabled={asignando === c.codigo}
                        onChange={(e) => asignar(c.codigo, e.target.value)}
                      >
                        <option value="">Sin asignar</option>
                        {comercios.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ textAlign: "right" }}>{c.escaneos}</td>
                    <td style={{ textAlign: "right" }}>
                      {c.business_id ? c.altas_desde : "—"}
                    </td>
                    <td className="small muted">{c.nota ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
