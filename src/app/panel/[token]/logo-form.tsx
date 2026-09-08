"use client";

/**
 * Subir el logo, desde el panel.
 *
 * La previa es lo único que importa acá, y va con el recorte circular puesto.
 * Google muestra el logo adentro de un círculo, así que una previa cuadrada
 * estaría mostrando algo que nadie va a ver nunca: el comercio sube su marca
 * con el nombre de punta a punta, la ve entera en el panel, y en la tarjeta le
 * falta la primera y la última sílaba.
 *
 * Con el círculo puesto, si algo se corta se ve acá y se arregla ahí mismo
 * subiendo el isotipo en vez del logo completo.
 */

import { useRef, useState } from "react";
import type { FondoLogo } from "@/lib/logo";
import { Aviso, guardadoConAviso } from "./aviso";

const FONDOS: Array<{ id: FondoLogo; nombre: string; ayuda: string }> = [
  { id: "auto", nombre: "Automático", ayuda: "Lo elegimos según tu logo" },
  { id: "claro", nombre: "Claro", ayuda: "Para logos oscuros" },
  { id: "oscuro", nombre: "Oscuro", ayuda: "Para logos blancos" },
];

export function LogoForm({
  token,
  urlActual,
  fondoActual,
  colorTarjeta,
  nombre,
}: {
  token: string;
  urlActual: string | null;
  fondoActual: FondoLogo;
  /** El color de la tarjeta, para mostrar el círculo sobre lo que va a ir. */
  colorTarjeta: string;
  nombre: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [fondo, setFondo] = useState<FondoLogo>(fondoActual);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    setError(null);
    if (!f) return setPrevia(null);
    if (f.size > 5 * 1024 * 1024) {
      setError("Pesa más de 5 MB. Eso suele ser una foto y no un logo.");
      return setPrevia(null);
    }
    setPrevia(URL.createObjectURL(f));
  }

  async function subir() {
    const f = inputRef.current?.files?.[0];
    if (!f || ocupado) return;
    setOcupado(true);
    setError(null);

    const form = new FormData();
    form.append("logo", f);
    try {
      const res = await fetch(`/api/panel/${token}/logo`, { method: "POST", body: form });
      const data = (await res.json()) as { ok: boolean; error?: string; aviso?: string | null };
      if (!data.ok) {
        setError(data.error ?? "No se pudo subir.");
        setOcupado(false);
        return;
      }
      if (guardadoConAviso(data, setAviso)) setOcupado(false);
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setOcupado(false);
    }
  }

  async function guardarFondo(f: FondoLogo) {
    setFondo(f);
    if (previa || ocupado) return; // todavía no está subido: se aplica al subir
    setOcupado(true);
    try {
      // La respuesta se lee, no se descarta: acá también puede venir el aviso
      // de que la clase de Google no se actualizó.
      const res = await fetch(`/api/panel/${token}/logo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fondo: f }),
      });
      const data = (await res.json().catch(() => ({}))) as { aviso?: string | null };
      if (guardadoConAviso(data, setAviso)) setOcupado(false);
    } catch {
      setError("No se pudo guardar. Probá de nuevo.");
      setOcupado(false);
    }
  }

  async function quitar() {
    if (ocupado) return;
    setOcupado(true);
    try {
      const res = await fetch(`/api/panel/${token}/logo`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { aviso?: string | null };
      if (guardadoConAviso(data, setAviso)) setOcupado(false);
    } catch {
      setError("No se pudo quitar.");
      setOcupado(false);
    }
  }

  const aMostrar = previa ?? urlActual;
  // La previa local no pasó por el servidor, así que no tiene el fondo aplicado:
  // se simula acá para que el comercio vea la misma decisión antes de subir.
  const fondoPrevia = fondo === "oscuro" ? "#141210" : "#FFFFFF";

  return (
    <section className="card" style={{ padding: 20, marginBottom: 24 }}>
      <h2 style={{ fontSize: 17, margin: "0 0 4px" }}>Tu logo</h2>
      <p className="small muted" style={{ margin: "0 0 16px", maxWidth: "52ch" }}>
        Va arriba en la tarjeta de tus clientes.{" "}
        <b>Android lo muestra adentro de un círculo</b>, así que fijate en la
        previa que no se corte nada. Si tu logo es alargado, subí solo el
        símbolo: se lee mucho mejor.
      </p>

      <div className="logo-escenario" style={{ background: colorTarjeta }}>
        <div className="logo-circulo" style={{ background: aMostrar ? fondoPrevia : "transparent" }}>
          {aMostrar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={aMostrar} alt="" className="logo-previa" />
          ) : (
            <span className="logo-inicial">{(nombre.trim()[0] ?? "?").toUpperCase()}</span>
          )}
        </div>
        <span className="logo-leyenda">Así lo recorta Android</span>
      </div>

      {aMostrar && (
        <div className="logo-fondos" role="group" aria-label="Fondo del logo">
          {FONDOS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`logo-fondo${f.id === fondo ? " logo-fondo-elegido" : ""}`}
              onClick={() => guardarFondo(f.id)}
              disabled={ocupado}
              aria-pressed={f.id === fondo}
            >
              <b>{f.nombre}</b>
              <span>{f.ayuda}</span>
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

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={elegir}
          id="logo-input"
          style={{ display: "none" }}
        />
        <label htmlFor="logo-input" className="btn btn-ghost" style={{ cursor: "pointer" }}>
          {urlActual ? "Elegir otro logo" : "Subir mi logo"}
        </label>

        {previa && (
          <button type="button" className="btn btn-accent" onClick={subir} disabled={ocupado}>
            {ocupado ? "Subiendo..." : "Usar este logo"}
          </button>
        )}

        {urlActual && !previa && (
          <button type="button" className="btn btn-ghost" onClick={quitar} disabled={ocupado}>
            Quitarlo
          </button>
        )}
      </div>

      <p className="hint" style={{ marginTop: 10 }}>
        PNG con fondo transparente es lo que mejor queda. También va JPG, WEBP o SVG.
      </p>
    </section>
  );
}
