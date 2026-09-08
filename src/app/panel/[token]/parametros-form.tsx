"use client";

/**
 * Los números del programa, para los cinco tipos que no son de sellos.
 *
 * Cada tipo muestra sólo lo suyo, y cada número viene con la frase que dice qué
 * significa en la vida real: "1 punto cada $100" en vez de "0,01". Un dueño de
 * kiosco no piensa en tasas, piensa en "cada cien pesos, un punto".
 *
 * La traducción se calcula mientras escribe, así que si pone 0,5 ve "1 punto
 * cada $2" y entiende solo que se equivocó de coma antes de guardarlo.
 */

import { useState } from "react";
import { Aviso, guardadoConAviso } from "./aviso";
import type { ProgramType, Tier } from "@/lib/db";

const PESOS = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const pesos = (n: number) => "$" + PESOS.format(Math.round(n));

export function ParametrosForm({
  token,
  tipo,
  puntosPorPeso,
  puntosDelPremio,
  tiers,
  cupoMensual,
  saldoInicial,
}: {
  token: string;
  tipo: ProgramType;
  puntosPorPeso: number | null;
  puntosDelPremio: number | null;
  tiers: Tier[] | null;
  cupoMensual: number | null;
  saldoInicial: number | null;
}) {
  const bajoInicial = tiers?.[0]?.value ?? 5;
  const altoInicial = tiers?.[1]?.value ?? 10;
  const umbralInicial = tiers?.[1]?.threshold ?? 60000;

  const [tasa, setTasa] = useState(String(puntosPorPeso ?? 0.01));
  const [costo, setCosto] = useState(String(puntosDelPremio ?? 50));
  const [bajo, setBajo] = useState(String(bajoInicial));
  const [alto, setAlto] = useState(String(altoInicial));
  const [umbral, setUmbral] = useState(String(umbralInicial));
  const [cupo, setCupo] = useState(String(cupoMensual ?? 4));
  const [saldo, setSaldo] = useState(String(saldoInicial ?? 10000));

  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const nBajo = Number(bajo);
  const nAlto = Number(alto);
  const nTasa = Number(tasa);

  const invertidos = (tipo === "discount" || tipo === "cashback") && nAlto < nBajo;

  const cambio =
    tipo === "points"
      ? nTasa !== puntosPorPeso || Number(costo) !== puntosDelPremio
      : tipo === "discount" || tipo === "cashback"
        ? nBajo !== bajoInicial || nAlto !== altoInicial || Number(umbral) !== umbralInicial
        : tipo === "membership"
          ? Number(cupo) !== cupoMensual
          : Number(saldo) !== saldoInicial;

  async function guardar() {
    if (guardando || !cambio || invertidos) return;
    setGuardando(true);
    setError(null);

    const cuerpo: Record<string, number> = {};
    if (tipo === "points") {
      cuerpo.puntosPorPeso = nTasa;
      cuerpo.puntosDelPremio = Number(costo);
    }
    if (tipo === "discount" || tipo === "cashback") {
      cuerpo.nivelInicial = nBajo;
      cuerpo.nivelAlto = nAlto;
      cuerpo.umbralAlto = Number(umbral);
    }
    if (tipo === "membership") cuerpo.cupoMensual = Number(cupo);
    if (tipo === "giftcard") cuerpo.saldoInicial = Number(saldo);

    try {
      const res = await fetch(`/api/panel/${token}/parametros`, {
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
      if (guardadoConAviso(data as { aviso?: string | null }, setAviso)) setGuardando(false);
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <div className="ajuste">
      <h3>Los números de tu programa</h3>

      {tipo === "points" && (
        <div className="field">
          <label htmlFor="par-tasa">Cuántos puntos por cada peso</label>
          <input
            id="par-tasa"
            type="number"
            step="0.001"
            min="0"
            value={tasa}
            onChange={(e) => setTasa(e.target.value)}
          />
          <span className="hint">
            {nTasa > 0
              ? `Es 1 punto cada ${pesos(1 / nTasa)}. Una compra de $2.000 suma ${(2000 * nTasa)
                  .toFixed(1)
                  .replace(".0", "")
                  .replace(".", ",")} puntos.`
              : "Poné un número mayor a cero."}
          </span>
        </div>
      )}

      {tipo === "points" && (
        <div className="field">
          <label htmlFor="par-costo">Cuántos puntos cuesta el premio</label>
          <input
            id="par-costo"
            type="number"
            min="1"
            step="1"
            value={costo}
            onChange={(e) => setCosto(e.target.value)}
          />
          <span className="hint">
            {nTasa > 0
              ? `Con eso, el premio se gana gastando ${pesos(Number(costo) / nTasa)} en total.`
              : "Poné primero cuántos puntos da cada peso."}
          </span>
        </div>
      )}

      {(tipo === "discount" || tipo === "cashback") && (
        <>
          <div className="field">
            <label htmlFor="par-bajo">
              {tipo === "discount" ? "Descuento de bienvenida (%)" : "Cashback de bienvenida (%)"}
            </label>
            <input
              id="par-bajo"
              type="number"
              min="0"
              max="100"
              value={bajo}
              onChange={(e) => setBajo(e.target.value)}
            />
            <span className="hint">Lo tiene desde la primera compra.</span>
          </div>
          <div className="field">
            <label htmlFor="par-alto">
              {tipo === "discount" ? "Descuento del cliente fiel (%)" : "Cashback del cliente fiel (%)"}
            </label>
            <input
              id="par-alto"
              type="number"
              min="0"
              max="100"
              value={alto}
              onChange={(e) => setAlto(e.target.value)}
              aria-invalid={invertidos || undefined}
            />
          </div>
          <div className="field">
            <label htmlFor="par-umbral">A partir de cuánto gastado en total</label>
            <input
              id="par-umbral"
              type="number"
              min="0"
              step="1000"
              value={umbral}
              onChange={(e) => setUmbral(e.target.value)}
            />
            <span className="hint">
              Sumando todas sus compras. Al llegar a {pesos(Number(umbral) || 0)} pasa
              de {nBajo}% a {nAlto}%.
            </span>
          </div>
          {invertidos && (
            <p className="error">
              El nivel del cliente fiel no puede dar menos que el de bienvenida:
              el que más gastó cobraría menos.
            </p>
          )}
        </>
      )}

      {tipo === "membership" && (
        <div className="field">
          <label htmlFor="par-cupo">Consumos incluidos por mes</label>
          <input
            id="par-cupo"
            type="number"
            min="1"
            max="500"
            value={cupo}
            onChange={(e) => setCupo(e.target.value)}
          />
          <span className="hint">
            El cupo se renueva solo el día 1. Los consumos que ya usaron este mes
            no se borran.
          </span>
        </div>
      )}

      {tipo === "giftcard" && (
        <div className="field">
          <label htmlFor="par-saldo">Saldo con el que arranca cada tarjeta</label>
          <input
            id="par-saldo"
            type="number"
            min="0"
            step="500"
            value={saldo}
            onChange={(e) => setSaldo(e.target.value)}
          />
          <span className="hint">
            Sólo para las tarjetas nuevas. A las que ya entregaste no les cambia
            el saldo.
          </span>
        </div>
      )}

      <Aviso texto={aviso} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        className="btn btn-accent"
        onClick={guardar}
        disabled={!cambio || invertidos || guardando}
        style={{ marginTop: 12 }}
      >
        {guardando ? "Guardando..." : "Guardar los números"}
      </button>
    </div>
  );
}
