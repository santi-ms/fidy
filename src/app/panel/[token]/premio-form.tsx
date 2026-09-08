"use client";

/**
 * Cambiar qué se lleva el cliente.
 *
 * El campo es uno solo; lo que hace el trabajo es la previa.
 *
 * El texto no se muestra suelto en ningún lado: viaja adentro de frases que
 * arma el sistema —"y llevate ___", "¡Ganaste ___!"—. Un dueño que escribe
 * "CAFÉ GRATIS" en un campo vacío no tiene forma de saber que en el cartel de
 * su mostrador va a leerse "y llevate CAFÉ GRATIS". Mostrándole las dos frases
 * mientras escribe, lo corrige solo en dos segundos y sin que nadie le explique
 * ninguna regla.
 */

import { useState } from "react";
import type { ProgramType } from "@/lib/db";
import { Aviso, guardadoConAviso } from "./aviso";

/** Lo que ya escribieron otros comercios del mismo rubro. */
const EJEMPLOS = [
  "un café de regalo",
  "una docena de facturas",
  "un corte gratis",
  "el lavado completo",
  "un 2x1 en cualquier trago",
];

export function PremioForm({
  token,
  actual,
  cuantos,
  tipo,
}: {
  token: string;
  actual: string;
  /** Cuántos sellos pide el premio, para armar la frase del cartel. */
  cuantos: number;
  /**
   * El tipo de programa, y no un `esSellos` booleano.
   *
   * La previa decía "En la cara de la tarjeta · PREMIO · un cucurucho" para los
   * cinco tipos que no son sellos, y eso es cierto en uno solo. `cardFace` en
   * loyalty.ts pone `reward_text` en la cara únicamente en puntos: cashback y
   * descuento muestran el nivel, gift card el saldo, abono los consumos. El
   * dueño de la heladería escribía su premio, veía la previa, abría su propia
   * tarjeta para chequear, y no lo encontraba por ningún lado.
   */
  tipo: ProgramType;
}) {
  const esSellos = tipo === "stamps";
  const enLaCara = tipo === "points";
  const [texto, setTexto] = useState(actual);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const limpio = texto.trim();
  const cambio = limpio !== actual.trim();
  const valido = limpio.length >= 2 && limpio.length <= 80;

  // Dos señales suaves, no reglas. Un texto que empieza en mayúscula o termina
  // en punto queda raro adentro de la frase, pero es su premio y su local.
  const raro = /^[A-ZÁÉÍÓÚÑ]{2,}/.test(limpio) || /[.!]$/.test(limpio);

  async function guardar() {
    if (guardando || !cambio || !valido) return;
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/panel/${token}/premio`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: limpio }),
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

  const muestra = limpio || "tu premio";

  return (
    <section className="card" style={{ padding: 20, marginBottom: 24 }}>
      <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>Qué se lleva tu cliente</h2>
      <p className="small muted" style={{ margin: "0 0 14px", maxWidth: "52ch" }}>
        Escribilo como si siguiera una frase, en minúscula: «un café de regalo»,
        no «CAFÉ GRATIS». Abajo lo ves donde va a aparecer de verdad.
      </p>

      <div className="field">
        <label htmlFor="premio-texto">El premio</label>
        <input
          id="premio-texto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={80}
          placeholder="un café de regalo"
          autoComplete="off"
        />
        <span className="hint">{limpio.length} de 80 caracteres.</span>
      </div>

      <div className="premio-previa">
        {esSellos && (
          <p>
            <span>En el cartel del mostrador</span>
            Juntá {cuantos} sellos <b>y llevate {muestra}</b>
          </p>
        )}
        <p>
          <span>Cuando lo gana, en su celular</span>
          <b>¡Ganaste {muestra}!</b> Canjealo en tu próxima visita.
        </p>
        {enLaCara && (
          <p>
            <span>En la cara de la tarjeta</span>
            PREMIO · <b>{muestra}</b>
          </p>
        )}
      </div>

      {raro && (
        <p className="hint" style={{ marginTop: 10 }}>
          Fijate arriba cómo queda: escrito así, adentro de la frase suena
          cortado. En minúscula y sin punto final se lee mejor.
        </p>
      )}

      <div className="premio-ejemplos">
        {EJEMPLOS.map((e) => (
          <button key={e} type="button" className="premio-ejemplo" onClick={() => setTexto(e)}>
            {e}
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
          disabled={!cambio || !valido || guardando}
        >
          {guardando ? "Guardando..." : "Usar este premio"}
        </button>
        {cambio && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setTexto(actual)}
            disabled={guardando}
          >
            Volver al de antes
          </button>
        )}
      </div>
    </section>
  );
}
