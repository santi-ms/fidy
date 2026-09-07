"use client";

/**
 * Subir la franja del comercio, desde el panel.
 *
 * Dos cosas que parecen de más y no lo son:
 *
 *   · La vista previa sale del archivo elegido, ANTES de subirlo. La foto se
 *     recorta a 3:1, que es una franja muy angosta, y sin ver el recorte el
 *     comercio sube una foto vertical de su vidriera y descubre después que en
 *     la tarjeta se le ve una puerta cortada. Con la previa lo ve en el momento
 *     y elige otra.
 *   · Se avisa que puede tardar. Procesar una foto de 8 MB con sharp son unos
 *     segundos, y un botón que no hace nada durante cinco segundos se aprieta
 *     de nuevo.
 */

import { useRef, useState } from "react";

export function FotoForm({
  token,
  urlActual,
  nombre,
  esSellos,
}: {
  token: string;
  /** La foto que ya tiene, si subió alguna. */
  urlActual: string | null;
  nombre: string;
  /**
   * En sellos la franja de la tarjeta la ocupa la grilla, así que la foto se ve
   * en otros lados. Decirlo de frente evita el reclamo de "subí la foto y no
   * aparece".
   */
  esSellos: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    setError(null);
    setAviso(null);
    if (!f) {
      setPrevia(null);
      return;
    }
    if (f.size > 8 * 1024 * 1024) {
      setError("La foto pesa más de 8 MB. Elegí otra o sacala con menos calidad.");
      setPrevia(null);
      return;
    }
    setPrevia(URL.createObjectURL(f));
  }

  async function subir() {
    const f = inputRef.current?.files?.[0];
    if (!f || subiendo) return;

    setSubiendo(true);
    setError(null);
    setAviso(null);

    const form = new FormData();
    form.append("foto", f);

    try {
      const res = await fetch(`/api/panel/${token}/foto`, { method: "POST", body: form });
      const data = (await res.json()) as { ok: boolean; error?: string; aviso?: string | null };
      if (!data.ok) {
        setError(data.error ?? "No se pudo subir la foto.");
        setSubiendo(false);
        return;
      }
      if (data.aviso) setAviso(data.aviso);
      // Recarga en vez de actualizar el estado a mano: la foto nueva la tienen
      // que mostrar el panel, la vista previa de la tarjeta y el cartel, y
      // todos la piden por una dirección nueva.
      location.reload();
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setSubiendo(false);
    }
  }

  async function quitar() {
    if (subiendo) return;
    setSubiendo(true);
    try {
      await fetch(`/api/panel/${token}/foto`, { method: "DELETE" });
      location.reload();
    } catch {
      setError("No se pudo quitar. Probá de nuevo.");
      setSubiendo(false);
    }
  }

  const aMostrar = previa ?? urlActual;

  return (
    <section className="card" style={{ padding: 20, marginBottom: 24 }}>
      <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>La foto de tu tarjeta</h2>
      <p className="small muted" style={{ margin: "0 0 14px", maxWidth: "52ch" }}>
        {esSellos
          ? `La franja del medio de la tarjeta la ocupan tus sellos, así que la foto de ${nombre} se ve en el detalle de la tarjeta y en la página donde tus clientes se anotan.`
          : `Es la franja que tus clientes ven en el medio de la tarjeta, arriba de su nombre. Poné el frente de ${nombre}, tu mostrador o tu producto.`}
      </p>

      {/* La previa siempre con la proporción final. Un recuadro de 3:1 es la
          única forma de que el comercio entienda el recorte antes de subir. */}
      <div className="foto-marco" aria-hidden={!aMostrar}>
        {aMostrar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={aMostrar} alt="" className="foto-previa" />
        ) : (
          <span className="foto-vacia">Todavía no subiste ninguna</span>
        )}
      </div>

      <p className="hint" style={{ marginTop: 8 }}>
        Se recorta sola a la forma de la franja. Sacala apaisada, no parada.
      </p>

      {error && (
        <p className="error" style={{ marginTop: 10 }} role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="hint" style={{ marginTop: 10 }} role="status">
          {aviso}
        </p>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={elegir}
          id="foto-input"
          style={{ display: "none" }}
        />
        <label htmlFor="foto-input" className="btn btn-ghost" style={{ cursor: "pointer" }}>
          {urlActual ? "Elegir otra foto" : "Elegir una foto"}
        </label>

        {previa && (
          <button type="button" className="btn btn-accent" onClick={subir} disabled={subiendo}>
            {subiendo ? "Subiendo, aguantá..." : "Usar esta foto"}
          </button>
        )}

        {urlActual && !previa && (
          <button type="button" className="btn btn-ghost" onClick={quitar} disabled={subiendo}>
            Quitarla
          </button>
        )}
      </div>
    </section>
  );
}
