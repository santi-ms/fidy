"use client";

/**
 * Mandar un aviso a los clientes, ahora.
 *
 * Las campañas automáticas cubren lo previsible: el cumpleaños, el que hace un
 * mes que no viene. Esto cubre lo otro, que es lo que un comercio pide primero:
 * es martes, está vacío, y quiere avisar algo hoy.
 *
 * La pantalla dice a cuántos les va a llegar ANTES de apretar, y lo pregunta al
 * servidor en vez de calcularlo acá. Un número que se calcula de un lado y se
 * cumple del otro termina prometiendo doscientos avisos donde llegan sesenta.
 */

import { useCallback, useEffect, useState } from "react";
import { AUDIENCIAS, type Audiencia } from "@/lib/aviso-manual";

/** El mismo tope que valida el servidor. Acá sólo para no dejar escribir de más. */
const LARGO = 120;

export function AvisoForm({
  token,
  tipo,
}: {
  token: string;
  /** En programas que no son de sellos, "los que están por ganarse el premio" no aplica. */
  tipo: string;
}) {
  const opciones = AUDIENCIAS.filter((a) => a.id !== "cerca" || tipo === "stamps");

  const [texto, setTexto] = useState("");
  const [a, setA] = useState<Audiencia>("todos");
  const [cuantos, setCuantos] = useState<number | null>(null);
  const [quedan, setQuedan] = useState<number | null>(null);
  const [mandando, setMandando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);

  const contar = useCallback(async () => {
    setCuantos(null);
    try {
      const res = await fetch(`/api/panel/${token}/aviso?a=${a}`);
      const data = (await res.json()) as { ok: boolean; cuantos?: number; quedan?: number };
      if (data.ok) {
        setCuantos(data.cuantos ?? 0);
        setQuedan(data.quedan ?? 0);
      }
    } catch {
      // Que no se pueda contar no es motivo para bloquear el envío: el servidor
      // vuelve a mirar el grupo cuando manda.
    }
  }, [token, a]);

  useEffect(() => {
    contar();
  }, [contar]);

  async function mandar() {
    if (mandando) return;
    if (texto.trim().length < 8) {
      setError("Escribí un poco más: al menos 8 caracteres.");
      return;
    }
    const grupo = opciones.find((o) => o.id === a)?.nombre ?? "";
    if (
      !confirm(
        `¿Mandar este aviso a ${cuantos ?? "los"} ${
          cuantos === 1 ? "cliente" : "clientes"
        } de "${grupo}"?\n\n"${texto.trim()}"\n\nLes va a aparecer en la tarjeta del celular. No se puede borrar después.`,
      )
    ) {
      return;
    }

    setMandando(true);
    setError(null);
    setListo(null);
    try {
      const res = await fetch(`/api/panel/${token}/aviso`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: texto.trim(), a }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        enviados?: number;
        aviso?: string | null;
      };
      if (!data.ok) {
        setError(data.error ?? "No se pudo mandar.");
        setMandando(false);
        return;
      }
      setListo(
        data.aviso ??
          `Listo, le llegó a ${data.enviados} ${data.enviados === 1 ? "cliente" : "clientes"}.`,
      );
      setTexto("");
      setMandando(false);
      contar();
    } catch {
      setError("Se cortó la conexión. Puede que el aviso haya salido igual: fijate antes de repetirlo.");
      setMandando(false);
    }
  }

  const sinCupo = quedan !== null && quedan <= 0;

  return (
    <div className="ajuste">
      <h3>Mandar un aviso ahora</h3>
      <p className="small muted" style={{ margin: "0 0 14px", maxWidth: "52ch" }}>
        Les aparece en la tarjeta del celular, igual que cuando suman un sello.
        Uno por día: las billeteras dejan pocas notificaciones diarias por
        tarjeta y hay que dejarle lugar a los avisos de sello.
      </p>

      <label style={{ display: "block", marginBottom: 12 }}>
        <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
          A quiénes
        </span>
        <select
          value={a}
          onChange={(e) => setA(e.target.value as Audiencia)}
          style={{ width: "100%", maxWidth: 340 }}
        >
          {opciones.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
            </option>
          ))}
        </select>
        <span className="small muted" style={{ display: "block", marginTop: 4 }}>
          {opciones.find((o) => o.id === a)?.explica}
          {cuantos !== null && (
            <>
              {" "}
              <b>
                Ahora mismo {cuantos === 1 ? "es" : "son"} {cuantos}.
              </b>
            </>
          )}
        </span>
      </label>

      <label style={{ display: "block", marginBottom: 12 }}>
        <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
          Qué les querés decir
        </span>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value.slice(0, LARGO))}
          rows={3}
          maxLength={LARGO}
          placeholder="Hoy hasta las 20, el segundo café va por nuestra cuenta."
          style={{ width: "100%", resize: "vertical" }}
        />
        <span className="small muted" style={{ display: "block", marginTop: 4 }}>
          {texto.length} de {LARGO}. Van a leerlo en la pantalla de bloqueo, así
          que decí primero qué ganan.
        </span>
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {listo && (
        <p className="small" style={{ color: "var(--verde, #1f7a4d)" }}>
          {listo}
        </p>
      )}

      <button
        type="button"
        className="btn btn-accent"
        onClick={mandar}
        disabled={mandando || sinCupo || texto.trim().length < 8 || cuantos === 0}
      >
        {mandando ? "Mandando..." : "Mandarlo"}
      </button>

      {sinCupo && (
        <p className="small muted" style={{ margin: "10px 0 0" }}>
          Hoy ya mandaste el tuyo. Mañana podés mandar otro.
        </p>
      )}
      {cuantos === 0 && !sinCupo && (
        <p className="small muted" style={{ margin: "10px 0 0" }}>
          No hay nadie en ese grupo ahora mismo.
        </p>
      )}
    </div>
  );
}
