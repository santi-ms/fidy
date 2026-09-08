"use client";

/**
 * Elegir el color de la tarjeta, desde el panel.
 *
 * Un solo control: el fondo. El texto se calcula y se muestra, no se elige.
 * El porqué está en `src/lib/colores.ts`.
 *
 * La vista previa se actualiza al tocar, ANTES de guardar. Es la diferencia
 * entre elegir un color y elegir una tarjeta: un cuadradito bordó no dice nada,
 * la tarjeta entera en bordó con el nombre del local sí. Y como el texto se
 * calcula solo, el comercio ve en el momento que al pasar de un fondo oscuro a
 * uno claro las letras se le dan vuelta, sin que nadie se lo explique.
 */

import { useState } from "react";
import { Aviso, guardadoConAviso } from "./aviso";
import {
  SUGERIDOS,
  textoLegible,
  normalizarHex,
  sePierdeEnLaLista,
  contrasteSuficiente,
  corregirContraste,
} from "@/lib/colores";

export function ColoresForm({
  token,
  colorActual,
  nombre,
  etiqueta,
  valor,
}: {
  token: string;
  colorActual: string;
  nombre: string;
  /** "SELLOS", "PUNTOS"... lo que va arriba a la derecha en la tarjeta real. */
  etiqueta: string;
  /** "3 de 10", "$1.500"... el valor de esa etiqueta. */
  valor: string;
}) {
  const [color, setColor] = useState(colorActual);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const texto = textoLegible(color);
  const cambio = color.toUpperCase() !== colorActual.toUpperCase();
  const claro = sePierdeEnLaLista(color);
  // Hay una franja de tonos medios donde ni el blanco ni el negro llegan al
  // mínimo legible. No se corrige solo: ese color puede ser el de su cartel y
  // el de sus bolsas, así que se le avisa y se le ofrece el más parecido que sí
  // cumple.
  const flojo = !contrasteSuficiente(color);
  const sugerido = flojo ? corregirContraste(color) : null;

  function elegir(hex: string) {
    const n = normalizarHex(hex);
    if (n) {
      setColor(n);
      setError(null);
    }
  }

  async function guardar() {
    if (guardando || !cambio) return;
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/panel/${token}/colores`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ color }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo guardar.");
        setGuardando(false);
        return;
      }
      // Recarga: el color lo tienen que mostrar el panel, el cartel y la vista
      // previa de la tarjeta, y todos lo leen del servidor.
      if (guardadoConAviso(data as { aviso?: string | null }, setAviso)) setGuardando(false);
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <section className="card" style={{ padding: 20, marginBottom: 24 }}>
      <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>El color de tu tarjeta</h2>
      <p className="small muted" style={{ margin: "0 0 16px", maxWidth: "52ch" }}>
        Elegís el fondo y listo. El color de las letras lo calculamos nosotros
        para que siempre se lea, en el celular y bajo la luz del mostrador.
      </p>

      {/* La tarjeta entera, no una muestra de color. */}
      <div
        className="color-previa"
        style={{ background: color, color: texto }}
        aria-label="Vista previa de la tarjeta"
      >
        <div className="color-previa-fila">
          <strong>{nombre}</strong>
          <div style={{ textAlign: "right" }}>
            <div className="color-previa-etiqueta">{etiqueta}</div>
            <div className="color-previa-valor">{valor}</div>
          </div>
        </div>
        <div className="color-previa-fila color-previa-pie">
          <div>
            <div className="color-previa-etiqueta">CLIENTE</div>
            <div>Ana Gómez</div>
          </div>
        </div>
      </div>

      <div className="color-grilla" role="group" aria-label="Colores sugeridos">
        {SUGERIDOS.map((c) => (
          <button
            key={c.hex}
            type="button"
            className={`color-ficha${c.hex === color.toUpperCase() ? " color-ficha-elegida" : ""}`}
            style={{ background: c.hex }}
            title={c.nombre}
            aria-label={c.nombre}
            aria-pressed={c.hex === color.toUpperCase()}
            onClick={() => elegir(c.hex)}
          />
        ))}

        {/* El selector del sistema, para el que tiene su color de marca exacto.
            Un comercio con identidad propia no va a aceptar "el bordó que más
            se le parezca". */}
        <label className="color-ficha color-ficha-propio" title="Elegir otro color">
          <input
            type="color"
            value={color}
            onChange={(e) => elegir(e.target.value)}
            aria-label="Elegir otro color"
          />
          <span aria-hidden="true">+</span>
        </label>
      </div>

      <p className="hint" style={{ marginTop: 10 }}>
        Tu color es <span className="mono">{color}</span> y las letras van en{" "}
        {texto === "#FFFFFF" ? "blanco" : "negro"}.
      </p>

      {claro && (
        <p className="hint" style={{ marginTop: 8 }}>
          Ojo: es un color muy claro. Se lee bien, pero en la lista de tarjetas
          del celular —que es blanca— tu tarjeta va a quedar casi sin borde y
          cuesta encontrarla entre las otras.
        </p>
      )}

      {flojo && sugerido && (
        <p className="hint" style={{ marginTop: 8 }}>
          Con este color las letras chicas de la tarjeta quedan justas de
          contraste. Se ve, pero cuesta leerlo de lejos o con el brillo bajo.{" "}
          <button
            type="button"
            className="link-boton"
            onClick={() => setColor(sugerido)}
          >
            Probá este otro
          </button>
          , que es casi el mismo y se lee bien.{" "}
          <span
            aria-hidden="true"
            style={{
              display: "inline-block",
              width: 14,
              height: 14,
              borderRadius: 4,
              background: sugerido,
              verticalAlign: "-2px",
              boxShadow: "inset 0 0 0 1px rgba(0,0,0,.2)",
            }}
          />
        </p>
      )}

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
          {guardando ? "Guardando..." : "Usar este color"}
        </button>
        {cambio && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setColor(colorActual)}
            disabled={guardando}
          >
            Volver al de antes
          </button>
        )}
      </div>
    </section>
  );
}
