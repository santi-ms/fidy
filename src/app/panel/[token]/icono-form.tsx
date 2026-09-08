"use client";

/**
 * Elegir el sello, desde el panel.
 *
 * El selector dibuja los seis sellos EXACTAMENTE como se imprimen: círculo
 * relleno con el trazo calado adentro, en los colores de este comercio. Los
 * trazos salen de `stamp-image.ts`, que es el archivo que genera la imagen que
 * termina en la billetera.
 *
 * Es la diferencia entre elegir de una lista de nombres —"taza, estrella,
 * corazón"— y elegir viendo el sello. Con nombres, el dueño de la peluquería
 * elige "corazón" imaginando uno y le sale otro.
 *
 * Y se muestran en su color, no en negro sobre blanco: un sello violeta calado
 * sobre blanco se ve distinto que el mismo sello sobre crema, y esa diferencia
 * es justo la que decide si le gusta.
 */

import { useState } from "react";
import { Aviso, guardadoConAviso } from "./aviso";
import { ICON_PATHS, type StampIcon } from "@/lib/sellos";
import { textoLegible } from "@/lib/colores";

const SELLOS: Array<{ id: StampIcon; nombre: string; para: string }> = [
  { id: "circle", nombre: "Círculo", para: "sirve para todo" },
  { id: "coffee", nombre: "Taza", para: "cafeterías, bares" },
  { id: "star", nombre: "Estrella", para: "kioscos, indumentaria" },
  { id: "heart", nombre: "Corazón", para: "peluquerías, estética" },
  { id: "check", nombre: "Tilde", para: "lavaderos, servicios" },
  { id: "paw", nombre: "Huella", para: "veterinarias, pet shops" },
];

/**
 * Un sello, dibujado con el mismo trazo que usa el servidor.
 *
 * El vacío va como círculo punteado y NO como un relleno transparente. Un
 * transparente sobre la tarjeta es literalmente nada: en una tarjeta oscura el
 * comercio vería tres sellos y dos agujeros, cuando lo que tiene que ver es
 * tres dados y dos por dar.
 */
function Sello({
  icono,
  relleno,
  calado,
  vacio = false,
  lado = 46,
}: {
  icono: StampIcon;
  relleno: string;
  calado: string;
  vacio?: boolean;
  lado?: number;
}) {
  if (vacio) {
    return (
      <svg width={lado} height={lado} viewBox="0 0 24 24" aria-hidden="true">
        <circle
          cx="12"
          cy="12"
          r="11"
          fill={relleno}
          fillOpacity={0.14}
          stroke={relleno}
          strokeOpacity={0.5}
          strokeWidth="1.1"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  return (
    <svg width={lado} height={lado} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill={relleno} />
      {icono !== "circle" && (
        <g transform="translate(3.6 3.6) scale(0.7)">
          <path d={ICON_PATHS[icono]} fill={calado} />
        </g>
      )}
    </svg>
  );
}

export function IconoForm({
  token,
  iconoActual,
  colorTarjeta,
}: {
  token: string;
  iconoActual: StampIcon;
  colorTarjeta: string;
}) {
  const [icono, setIcono] = useState<StampIcon>(iconoActual);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // El sello relleno se dibuja con el color que contrasta contra la tarjeta, y
  // el trazo se cala con el color de la tarjeta: es el mismo criterio que usa
  // el servidor, así que lo que se ve acá es lo que se imprime.
  const relleno = textoLegible(colorTarjeta);
  const calado = colorTarjeta;

  const cambio = icono !== iconoActual;

  async function guardar() {
    if (guardando || !cambio) return;
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/panel/${token}/icono`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ icono }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo guardar.");
        setGuardando(false);
        return;
      }
      if (guardadoConAviso(data as { aviso?: string | null }, setAviso)) setGuardando(false);
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <section className="card" style={{ padding: 20, marginBottom: 24 }}>
      <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>Tu sello</h2>
      <p className="small muted" style={{ margin: "0 0 16px", maxWidth: "52ch" }}>
        Es el dibujo que queda adentro de cada sello que le das a un cliente.
        Están en los colores de tu tarjeta, así que lo que ves acá es lo que va
        a ver él.
      </p>

      {/* Una fila con el sello elegido repetido, que es como se ve de verdad:
          nadie ve un sello suelto, ve la fila. */}
      <div className="sello-fila" style={{ background: colorTarjeta }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Sello key={i} icono={icono} relleno={relleno} calado={calado} vacio={i >= 3} lado={40} />
        ))}
      </div>

      <div className="sello-grilla" role="group" aria-label="Sellos">
        {SELLOS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`sello-opcion${s.id === icono ? " sello-opcion-elegida" : ""}`}
            style={{ background: colorTarjeta }}
            onClick={() => setIcono(s.id)}
            aria-pressed={s.id === icono}
          >
            <Sello icono={s.id} relleno={relleno} calado={calado} />
            <b style={{ color: relleno }}>{s.nombre}</b>
            <span style={{ color: relleno, opacity: 0.7 }}>{s.para}</span>
          </button>
        ))}
      </div>

      <Aviso texto={aviso} />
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
          disabled={!cambio || guardando}
        >
          {guardando ? "Guardando..." : "Usar este sello"}
        </button>
        {cambio && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setIcono(iconoActual)}
            disabled={guardando}
          >
            Volver al de antes
          </button>
        )}
      </div>
    </section>
  );
}
