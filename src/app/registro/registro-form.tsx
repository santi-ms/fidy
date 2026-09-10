"use client";

/**
 * El formulario del alta autoservicio.
 *
 * Lo llena el dueño de un local, solo, probablemente desde el celular y
 * probablemente sin saber qué es una gift card. Tres decisiones que salen de
 * ahí:
 *
 *   · Va en dos pasos y no en uno solo. Un formulario de once campos en una
 *     pantalla de celular se abandona; dos de cinco, no. El primer paso pide
 *     lo que el dueño sabe de memoria —el nombre y su WhatsApp—, así que ya
 *     avanzó antes de tener que pensar.
 *   · Los seis tipos de programa se explican con lo que el cliente gana, no
 *     con cómo funciona el sistema. "Cada N compras, una de regalo" y no
 *     "acumulación por sellos".
 *   · Cada tipo trae valores por defecto que ya sirven. El que no toca nada
 *     igual termina con un programa que funciona, que es mejor que uno a
 *     medio configurar.
 */

import { useState } from "react";
import type { ProgramType } from "@/lib/db";
import { RegistroPreview } from "./registro-preview";
import s from "@/components/marketing.module.css";

interface Tipo {
  id: ProgramType;
  nombre: string;
  gancho: string;
  /** Para quién es, en criollo. Es lo que hace que el dueño se reconozca. */
  ejemplo: string;
}

const TIPOS: Tipo[] = [
  { id: "stamps", nombre: "Sellos", gancho: "Cada N compras, una de regalo", ejemplo: "cafeterías, peluquerías, lavaderos" },
  { id: "points", nombre: "Puntos", gancho: "Suma puntos por lo que gasta", ejemplo: "kioscos, dietéticas, ferreterías" },
  { id: "discount", nombre: "Descuento", gancho: "Un porcentaje que sube con el tiempo", ejemplo: "indumentaria, perfumerías" },
  { id: "cashback", nombre: "Cashback", gancho: "Le devolvés saldo para la próxima", ejemplo: "restaurantes, delivery" },
  { id: "membership", nombre: "Abono", gancho: "Cuota mensual con consumos incluidos", ejemplo: "gimnasios, barberías" },
  { id: "giftcard", nombre: "Gift card", gancho: "Saldo cargado para regalar", ejemplo: "spa, librerías, vinotecas" },
];

const COLORES = ["#241633", "#1B4332", "#7F1D1D", "#1E3A8A", "#92400E", "#111111"];

interface Respuesta {
  ok: boolean;
  slug?: string;
  panelToken?: string;
  staffPin?: string;
  error?: string;
}

export function RegistroForm({ waBase, soloVistaPrevia = false }: { waBase: string; soloVistaPrevia?: boolean }) {
  const [paso, setPaso] = useState(1);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [tipo, setTipo] = useState<ProgramType>("stamps");
  const [brandColor, setBrandColor] = useState(COLORES[0]);

  const [rewardText, setRewardText] = useState("");
  const [stampsRequired, setStampsRequired] = useState("10");
  const [pointsPerUnit, setPointsPerUnit] = useState("0.01");
  const [nivelInicial, setNivelInicial] = useState("5");
  const [nivelAlto, setNivelAlto] = useState("15");
  const [umbralAlto, setUmbralAlto] = useState("60000");
  const [monthlyQuota, setMonthlyQuota] = useState("4");
  const [initialBalance, setInitialBalance] = useState("10000");

  const puedeSeguir = name.trim().length >= 2 && phone.trim().length >= 6;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (paso === 1) {
      if (puedeSeguir) setPaso(2);
      return;
    }
    if (enviando || soloVistaPrevia) return;
    setEnviando(true);
    setError(null);

    const cuerpo: Record<string, unknown> = {
      name: name.trim(),
      phone: phone.trim(),
      city: city.trim() || undefined,
      brandColor,
      programType: tipo,
      rewardText: rewardText.trim() || undefined,
    };

    if (tipo === "stamps") cuerpo.stampsRequired = Number(stampsRequired) || 10;
    if (tipo === "points") cuerpo.pointsPerUnit = Number(pointsPerUnit) || 0.01;
    if (tipo === "discount" || tipo === "cashback") {
      cuerpo.nivelInicial = Number(nivelInicial);
      cuerpo.nivelAlto = Number(nivelAlto);
      cuerpo.umbralAlto = Number(umbralAlto);
    }
    if (tipo === "membership") cuerpo.monthlyQuota = Number(monthlyQuota) || 4;
    if (tipo === "giftcard") cuerpo.initialBalance = Number(initialBalance) || 0;

    try {
      const res = await fetch("/api/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const data = (await res.json()) as Respuesta;

      if (!data.ok || !data.panelToken) {
        setError(data.error ?? "No se pudo crear el local.");
        setEnviando(false);
        return;
      }

      // La página de "listo" es un destino propio y no un estado de este
      // componente: el dueño tiene que poder volver a esa pantalla, mandársela
      // por WhatsApp a su empleado, o dejarla abierta. Un estado se pierde con
      // un refresh, y con él se pierde el link del panel.
      window.location.href = `/registro/listo/${data.panelToken}`;
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setEnviando(false);
    }
  }

  const elegido = TIPOS.find((t) => t.id === tipo)!;

  return (
    <div className={s.registration}>
    <form onSubmit={enviar} className="reg">
      <ol className="reg-pasos" aria-label="Progreso">
        <li className={paso >= 1 ? "reg-paso-activo" : undefined}>Tu local</li>
        <li className={paso >= 2 ? "reg-paso-activo" : undefined}>El programa</li>
      </ol>

      {paso === 1 && (
        <div className="stack" style={{ gap: 18 }}>
          <div className="field">
            <label htmlFor="r-name">¿Cómo se llama tu local?</label>
            <input
              id="r-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Café Rivadavia"
              autoComplete="organization"
              autoFocus
            />
            <span className="hint">Así lo van a ver tus clientes en la tarjeta.</span>
          </div>

          <div className="field">
            <label htmlFor="r-phone">Tu WhatsApp</label>
            <input
              id="r-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="376 15 123-4567"
              inputMode="tel"
              autoComplete="tel"
            />
            <span className="hint">
              Es con lo que te reconocemos. No lo publicamos en ningún lado.
            </span>
          </div>

          <div className="field">
            <label htmlFor="r-city">Ciudad (opcional)</label>
            <input
              id="r-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Posadas"
              autoComplete="address-level2"
            />
          </div>

          <button
            type="button"
            className="btn-ember btn-ember-ancho"
            disabled={!puedeSeguir}
            onClick={() => setPaso(2)}
          >
            Seguir
          </button>
        </div>
      )}

      {paso === 2 && (
        <div className="stack" style={{ gap: 20 }}>
          <fieldset className="reg-tipos">
            <legend>¿Qué le querés dar a tus clientes?</legend>
            {TIPOS.map((t) => (
              <label key={t.id} className={`reg-tipo${t.id === tipo ? " reg-tipo-elegido" : ""}`}>
                <input
                  type="radio"
                  name="tipo"
                  value={t.id}
                  checked={t.id === tipo}
                  onChange={() => setTipo(t.id)}
                />
                <span>
                  <b>{t.nombre}</b>
                  <span className="reg-gancho">{t.gancho}</span>
                  <span className="reg-ejemplo">{t.ejemplo}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {/* Los campos propios del tipo elegido. Sólo los del tipo: mostrar
              los once juntos es lo que hace que el dueño cierre la pestaña. */}
          <div className="stack" style={{ gap: 16 }}>
            {tipo === "stamps" && (
              <>
                <div className="field">
                  <label htmlFor="r-sellos">¿Cada cuántas compras regalás una?</label>
                  <input id="r-sellos" type="number" min="2" max="40" value={stampsRequired}
                    onChange={(e) => setStampsRequired(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="r-premio">¿Qué se lleva?</label>
                  <input id="r-premio" value={rewardText}
                    onChange={(e) => setRewardText(e.target.value)}
                    placeholder="un café de regalo" />
                </div>
              </>
            )}

            {tipo === "points" && (
              <>
                <div className="field">
                  <label htmlFor="r-tasa">¿Cuántos puntos por cada peso?</label>
                  <input id="r-tasa" type="number" step="0.001" min="0" value={pointsPerUnit}
                    onChange={(e) => setPointsPerUnit(e.target.value)} />
                  <span className="hint">
                    0,01 es un punto cada $100. Es lo más común.
                  </span>
                </div>
                <div className="field">
                  <label htmlFor="r-premio-p">¿Con cuántos puntos se llevan algo?</label>
                  <input id="r-premio-p" value={rewardText}
                    onChange={(e) => setRewardText(e.target.value)}
                    placeholder="un postre con 50 puntos" />
                </div>
              </>
            )}

            {(tipo === "discount" || tipo === "cashback") && (
              <>
                <div className="field">
                  <label htmlFor="r-n1">
                    {tipo === "discount" ? "Descuento de bienvenida (%)" : "Cashback de bienvenida (%)"}
                  </label>
                  <input id="r-n1" type="number" min="0" max="100" value={nivelInicial}
                    onChange={(e) => setNivelInicial(e.target.value)} />
                  <span className="hint">Lo tiene desde la primera compra.</span>
                </div>
                <div className="field">
                  <label htmlFor="r-n2">
                    {tipo === "discount" ? "Descuento del cliente fiel (%)" : "Cashback del cliente fiel (%)"}
                  </label>
                  <input id="r-n2" type="number" min="0" max="100" value={nivelAlto}
                    onChange={(e) => setNivelAlto(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="r-u2">¿A partir de cuánto gastado en total?</label>
                  <input id="r-u2" type="number" min="0" step="1000" value={umbralAlto}
                    onChange={(e) => setUmbralAlto(e.target.value)} />
                </div>
              </>
            )}

            {tipo === "membership" && (
              <div className="field">
                <label htmlFor="r-cupo">¿Cuántos consumos incluye por mes?</label>
                <input id="r-cupo" type="number" min="1" max="500" value={monthlyQuota}
                  onChange={(e) => setMonthlyQuota(e.target.value)} />
                <span className="hint">El cupo se renueva solo el día 1.</span>
              </div>
            )}

            {tipo === "giftcard" && (
              <div className="field">
                <label htmlFor="r-saldo">¿Con cuánto saldo arranca cada tarjeta?</label>
                <input id="r-saldo" type="number" min="0" step="500" value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)} />
              </div>
            )}
          </div>

          <div className="field">
            <label>Color de la tarjeta</label>
            <div className="reg-colores">
              {COLORES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`reg-color${c === brandColor ? " reg-color-elegido" : ""}`}
                  style={{ background: c }}
                  aria-label={`Color ${c}`}
                  aria-pressed={c === brandColor}
                  onClick={() => setBrandColor(c)}
                />
              ))}
            </div>
          </div>

          {error && (
            <p className="reg-error" role="alert">
              {error}{" "}
              <a href={`${waBase}${encodeURIComponent("Hola! Quise cargar mi local en Fidy y no pude.")}`}>
                Escribinos por WhatsApp
              </a>
              .
            </p>
          )}

          <div className="reg-acciones">
            <button type="button" className="btn btn-ghost" onClick={() => setPaso(1)}>
              Volver
            </button>
            <button type="submit" className="btn-ember" disabled={enviando || soloVistaPrevia}>
              {enviando ? "Creando tu local..." : `Crear mi programa de ${elegido.nombre.toLowerCase()}`}
            </button>
          </div>

          <p className="reg-letra-chica">
            Gratis hasta 10 clientes con tarjeta. Sin tarjeta de crédito y sin
            vencimiento. Los datos de tus clientes son tuyos y te los llevás en
            una planilla cuando quieras.
          </p>
        </div>
      )}
      {soloVistaPrevia && <p className="reg-letra-chica">Modo de demostración local: podés probar los campos, pero no crear un comercio.</p>}
    </form>
    <RegistroPreview name={name} color={brandColor} tipo={tipo} rewardText={rewardText}
      stampsRequired={stampsRequired} pointsPerUnit={pointsPerUnit} nivelInicial={nivelInicial}
      nivelAlto={nivelAlto} umbralAlto={umbralAlto} monthlyQuota={monthlyQuota} initialBalance={initialBalance} />
    </div>
  );
}
