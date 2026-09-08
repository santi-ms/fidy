"use client";

/**
 * Cambiar el nombre del programa.
 *
 * La previa muestra las dos líneas juntas —el nombre del local arriba, el del
 * programa abajo— porque es así como se leen en la billetera y porque es donde
 * se ve el error más común: poner otra vez el nombre del local. "Café Fidy /
 * Café Fidy" se detecta de un vistazo y no hace falta explicarlo.
 *
 * El límite de 60 no es un número redondo: en la lista de tarjetas de la
 * billetera esta línea se corta bastante antes, así que se muestra dónde queda
 * el corte en vez de dejar que lo descubra un cliente.
 */

import { useState } from "react";
import { Aviso, guardadoConAviso } from "./aviso";
import type { ProgramType } from "@/lib/db";

/** A partir de acá la billetera empieza a recortar en las pantallas chicas. */
const CORTE = 28;

const SUGERENCIAS: Partial<Record<ProgramType, string[]>> = {
  stamps: ["Juntá 10 sellos", "El décimo va de regalo", "Club del café"],
  points: ["Sumá puntos", "Club de puntos", "1 punto cada $100"],
  discount: ["Descuento por nivel", "Clientes de siempre"],
  cashback: ["Te devolvemos parte", "Plata para la próxima"],
  membership: ["Abono mensual", "Socios", "4 consumos por mes"],
  giftcard: ["Gift card", "Tarjeta de regalo"],
};

export function ProgramaForm({
  token,
  actual,
  tipo,
  nombreLocal,
  colorTarjeta,
  textoTarjeta,
}: {
  token: string;
  actual: string;
  tipo: ProgramType;
  nombreLocal: string;
  colorTarjeta: string;
  textoTarjeta: string;
}) {
  const [nombre, setNombre] = useState(actual);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const limpio = nombre.trim();
  const cambio = limpio !== actual.trim();
  const valido = limpio.length >= 2 && limpio.length <= 60;
  const repiteLocal = limpio.toLowerCase() === nombreLocal.trim().toLowerCase();
  const seCorta = limpio.length > CORTE;

  async function guardar() {
    if (guardando || !cambio || !valido) return;
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/panel/${token}/programa`, {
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
      if (guardadoConAviso(data as { aviso?: string | null }, setAviso)) setGuardando(false);
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  const muestra = limpio || "Tu programa";
  const sugerencias = SUGERENCIAS[tipo] ?? [];

  return (
    <section className="card" style={{ padding: 20, marginBottom: 24 }}>
      <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>Cómo se llama tu programa</h2>
      <p className="small muted" style={{ margin: "0 0 14px", maxWidth: "52ch" }}>
        Es la línea que va debajo del nombre de tu local en la billetera. No
        repitas el nombre del local: ahí ya está.
      </p>

      <div className="programa-previa" style={{ background: colorTarjeta, color: textoTarjeta }}>
        <strong>{nombreLocal}</strong>
        <span>
          {muestra.slice(0, CORTE)}
          {seCorta && <i className="programa-cortado">{muestra.slice(CORTE)}</i>}
        </span>
      </div>

      <div className="field" style={{ marginTop: 14 }}>
        <label htmlFor="programa-nombre">El nombre</label>
        <input
          id="programa-nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={60}
          placeholder="Juntá 10 sellos"
          autoComplete="off"
        />
        <span className="hint">{limpio.length} de 60 caracteres.</span>
      </div>

      {repiteLocal && (
        <p className="hint" style={{ marginTop: 8 }}>
          Es el mismo nombre de tu local, así que en la tarjeta va a quedar
          repetido dos veces. Poné qué gana el cliente o cómo se llama tu club.
        </p>
      )}

      {seCorta && !repiteLocal && (
        <p className="hint" style={{ marginTop: 8 }}>
          Lo que se ve más claro arriba es lo que se puede cortar en la lista de
          tarjetas del celular. Se sigue leyendo entero al abrirla.
        </p>
      )}

      {sugerencias.length > 0 && (
        <div className="premio-ejemplos">
          {sugerencias.map((s) => (
            <button key={s} type="button" className="premio-ejemplo" onClick={() => setNombre(s)}>
              {s}
            </button>
          ))}
        </div>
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
            Volver al de antes
          </button>
        )}
      </div>
    </section>
  );
}
