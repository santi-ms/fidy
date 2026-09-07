"use client";

/**
 * Cambiar el nombre del local.
 *
 * Lo que hay que comunicar bien acá no es cómo se cambia el nombre —es un
 * campo— sino qué NO cambia con él.
 *
 * El link del alta y el QR del cartel salen del `slug`, que se calculó una vez
 * y no se toca. Un comercio que se renombra y ve que su link sigue diciendo
 * "cafe-rivadavia" va a pensar que quedó a medias, así que se le explica antes
 * de que lo note: ese link está en los carteles que ya imprimió y colgó, y en
 * las tarjetas que ya repartió. Cambiarlo no sería arreglar nada, sería dejarle
 * todo el material impreso apuntando a ninguna parte.
 */

import { useState } from "react";

export function NombreForm({
  token,
  actual,
  slug,
  colorTarjeta,
  textoTarjeta,
  programa,
}: {
  token: string;
  actual: string;
  slug: string;
  colorTarjeta: string;
  textoTarjeta: string;
  programa: string;
}) {
  const [nombre, setNombre] = useState(actual);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const limpio = nombre.trim();
  const cambio = limpio !== actual.trim();
  const valido = limpio.length >= 2 && limpio.length <= 60;

  async function guardar() {
    if (guardando || !cambio || !valido) return;
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/panel/${token}/nombre`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: limpio }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo guardar.");
        setGuardando(false);
        return;
      }
      location.reload();
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <section className="card" style={{ padding: 20, marginBottom: 24 }}>
      <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>El nombre de tu local</h2>
      <p className="small muted" style={{ margin: "0 0 14px", maxWidth: "52ch" }}>
        Es lo que tus clientes ven arriba de todo en su tarjeta, y también quien
        figura como emisor en la billetera.
      </p>

      <div className="programa-previa" style={{ background: colorTarjeta, color: textoTarjeta }}>
        <strong>{limpio || "Tu local"}</strong>
        <span>{programa}</span>
      </div>

      <div className="field" style={{ marginTop: 14 }}>
        <label htmlFor="local-nombre">Cómo se llama</label>
        <input
          id="local-nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={60}
          placeholder="Café Rivadavia"
          autoComplete="organization"
        />
      </div>

      {/* Lo que no cambia. Va siempre visible y no sólo cuando escribe: es una
          pregunta que el comercio se hace antes de tocar el campo. */}
      <div className="nombre-aviso">
        <p>
          <b>Tu link y tu QR no cambian.</b> Siguen siendo{" "}
          <span className="mono">/alta/{slug}</span>, que es lo que está impreso
          en tu cartel y grabado en tus tarjetas. Si cambiara, todo eso dejaría
          de funcionar.
        </p>
      </div>

      {error && (
        <p className="error" style={{ marginTop: 10 }} role="alert">
          {error}
        </p>
      )}

      <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
        <button
          type="button"
          className="btn btn-accent"
          onClick={guardar}
          disabled={!cambio || !valido || guardando}
        >
          {guardando ? "Guardando..." : "Usar este nombre"}
        </button>
        {cambio && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setNombre(actual)}
            disabled={guardando}
          >
            Volver a «{actual}»
          </button>
        )}
      </div>
    </section>
  );
}
