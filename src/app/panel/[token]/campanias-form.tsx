"use client";

/**
 * Los avisos automáticos, desde el panel.
 *
 * Tres decisiones, y las tres salen de lo mismo: esto le llega al celular de
 * una persona, a nombre del comercio, sin que nadie lo lea antes.
 *
 *   · La previa reemplaza los comodines de verdad. "{nombre}, te faltan
 *     {faltan} sellos" no le dice nada a nadie; "Ana, te faltan 2 sellos para
 *     un café de regalo" se entiende de una y se corrige de una.
 *   · Al lado de cada aviso está a cuántos les tocaría HOY. Sin ese número,
 *     mover el umbral de 30 a 45 días es una corazonada; con el número, es una
 *     decisión.
 *   · El largo se muestra contra el corte real de la pantalla bloqueada, no
 *     contra el máximo que acepta la base. Un mensaje cortado a la mitad se lee
 *     como un error del comercio.
 */

import { useState } from "react";

const LARGO_VISIBLE = 120;
const LARGO_MAXIMO = 160;

export interface CampaniaVista {
  id: string;
  name: string;
  message: string;
  kind: string;
  inactive_days: number | null;
  stamps_left: number | null;
  active: boolean;
  sent_count: number;
  alcance: number;
}

/** Qué dispara cada aviso, en criollo. */
const CUANDO: Record<string, string> = {
  inactive: "Cuando un cliente que ya vino dos veces deja de aparecer",
  near_reward: "Cuando le falta poco para el premio",
  birthday: "El día que cumple años",
  tier_up: "Cuando sube de nivel",
  review: "Después de varias visitas",
  geo: "Cuando pasa cerca del local",
};

export function CampaniasForm({
  token,
  campanias,
  comercio,
  premio,
}: {
  token: string;
  campanias: CampaniaVista[];
  comercio: string;
  premio: string;
}) {
  return (
    <div className="ajuste">
      <h3>Tus avisos automáticos</h3>
      <p className="small muted" style={{ margin: "0 0 16px", maxWidth: "52ch" }}>
        Se mandan solos a la pantalla del celular de tus clientes, con tu nombre.
        No pagás por mensaje y no hace falta que hagas nada: revisá que digan lo
        que vos dirías.
      </p>

      <div className="campanias">
        {campanias.map((c) => (
          <Campania key={c.id} token={token} c={c} comercio={comercio} premio={premio} />
        ))}
      </div>
    </div>
  );
}

function Campania({
  token,
  c,
  comercio,
  premio,
}: {
  token: string;
  c: CampaniaVista;
  comercio: string;
  premio: string;
}) {
  const [mensaje, setMensaje] = useState(c.message);
  const [activa, setActiva] = useState(c.active);
  const [dias, setDias] = useState(String(c.inactive_days ?? 30));
  const [sellos, setSellos] = useState(String(c.stamps_left ?? 2));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);

  const cambio =
    mensaje !== c.message ||
    activa !== c.active ||
    (c.kind === "inactive" && Number(dias) !== (c.inactive_days ?? 30)) ||
    (c.kind === "near_reward" && Number(sellos) !== (c.stamps_left ?? 2));

  // Lo que va a leer una persona de verdad.
  const previa = mensaje
    .replace(/\{nombre\}/g, "Ana")
    .replace(/\{comercio\}/g, comercio)
    .replace(/\{faltan\}/g, String(c.stamps_left ?? 2))
    .replace(/\{premio\}/g, premio);

  const seCorta = previa.length > LARGO_VISIBLE;

  async function guardar() {
    if (guardando || !cambio) return;
    setGuardando(true);
    setError(null);
    setGuardado(false);

    const cuerpo: Record<string, unknown> = { id: c.id, mensaje, activa };
    if (c.kind === "inactive") cuerpo.dias = Number(dias);
    if (c.kind === "near_reward") cuerpo.sellos = Number(sellos);

    try {
      const res = await fetch(`/api/panel/${token}/campanias`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error ?? "No se pudo guardar.");
        setGuardando(false);
        return;
      }
      // No se recarga: el comercio suele tocar los tres avisos seguidos, y una
      // recarga por cada uno le hace perder el lugar en la página.
      setGuardado(true);
      setGuardando(false);
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <article className={`campania${activa ? "" : " campania-apagada"}`}>
      <header>
        <div>
          <b>{c.name}</b>
          <span>{CUANDO[c.kind] ?? "Automático"}</span>
        </div>
        <label className="interruptor">
          <input type="checkbox" checked={activa} onChange={(e) => setActiva(e.target.checked)} />
          <span>{activa ? "Encendido" : "Apagado"}</span>
        </label>
      </header>

      {activa && (
        <>
          <div className="campania-numeros">
            <span>
              <b>{c.alcance}</b> {c.alcance === 1 ? "cliente lo recibiría" : "clientes lo recibirían"} hoy
            </span>
            {c.sent_count > 0 && (
              <span>
                <b>{c.sent_count}</b> {c.sent_count === 1 ? "enviado" : "enviados"} en total
              </span>
            )}
          </div>

          {c.kind === "inactive" && (
            <div className="field">
              <label htmlFor={`dias-${c.id}`}>Después de cuántos días sin venir</label>
              <input
                id={`dias-${c.id}`}
                type="number"
                min={7}
                max={365}
                value={dias}
                onChange={(e) => setDias(e.target.value)}
              />
              <span className="hint">
                Guardá para ver a cuántos les tocaría con este número.
              </span>
            </div>
          )}

          {c.kind === "near_reward" && (
            <div className="field">
              <label htmlFor={`sellos-${c.id}`}>Cuando le faltan como mucho</label>
              <input
                id={`sellos-${c.id}`}
                type="number"
                min={1}
                max={10}
                value={sellos}
                onChange={(e) => setSellos(e.target.value)}
              />
              <span className="hint">sellos para el premio.</span>
            </div>
          )}

          <div className="field">
            <label htmlFor={`msg-${c.id}`}>El mensaje</label>
            <textarea
              id={`msg-${c.id}`}
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              rows={3}
              maxLength={LARGO_MAXIMO}
            />
            <span className="hint">
              Podés usar <code>{"{nombre}"}</code> y <code>{"{comercio}"}</code>
              {c.kind === "near_reward" && (
                <>
                  , <code>{"{faltan}"}</code> y <code>{"{premio}"}</code>
                </>
              )}
              .
            </span>
          </div>

          <div className="campania-previa">
            <span>Así lo lee tu cliente</span>
            <p>
              {previa.slice(0, LARGO_VISIBLE)}
              {seCorta && <i>{previa.slice(LARGO_VISIBLE)}</i>}
            </p>
            {seCorta && (
              <span className="campania-corte">
                Lo más claro es lo que el celular puede cortar en la pantalla
                bloqueada.
              </span>
            )}
          </div>
        </>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="campania-pie">
        <button
          type="button"
          className="btn btn-accent"
          onClick={guardar}
          disabled={!cambio || guardando}
        >
          {guardando ? "Guardando..." : "Guardar"}
        </button>
        {guardado && !cambio && <span className="campania-ok">Guardado</span>}
      </div>
    </article>
  );
}
