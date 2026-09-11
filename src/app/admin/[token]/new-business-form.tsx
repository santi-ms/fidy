"use client";

/**
 * Alta de un comercio.
 *
 * Está pensado para completarse mientras hablás por teléfono con el cliente,
 * así que solo pide lo mínimo: nombre, teléfono, color y qué programa quiere.
 * Todo lo demás tiene un valor por defecto sensato y se puede cambiar después.
 *
 * Al terminar muestra los tres links que le vas a mandar por WhatsApp, y el
 * PIN del empleado, que es el único dato que no se puede recuperar de un
 * vistazo más tarde.
 *
 * SON DOS MENSAJES, no uno, y es a propósito. El link del panel es personal:
 * el primero que lo abre elige la contraseña y se queda con el panel entero,
 * con la lista de clientes y los teléfonos. El PIN es lo contrario: está hecho
 * para pasárselo a los empleados. En un solo mensaje, el dueño lo reenviaba
 * al grupo del local para que las chicas tuvieran el PIN, y con el mismo
 * reenvío les regalaba el panel. Separados, el mensaje que se reenvía no lleva
 * nada que no deba reenviarse.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";

type ProgramType =
  | "stamps"
  | "points"
  | "discount"
  | "cashback"
  | "membership"
  | "giftcard";

interface Created {
  slug: string;
  panelToken: string;
  staffPin: string;
  googleClassId: string | null;
  googleError: string | null;
}

const PROGRAMAS: Array<{ value: ProgramType; label: string; hint: string }> = [
  { value: "stamps", label: "Sellos", hint: "Cada N compras, una de regalo" },
  { value: "points", label: "Puntos", hint: "Puntos por cada peso gastado" },
  { value: "discount", label: "Descuento", hint: "Porcentaje que sube por nivel" },
  { value: "cashback", label: "Cashback", hint: "Le devolvés saldo para la próxima" },
  { value: "membership", label: "Abono", hint: "Cuota mensual con consumos" },
  { value: "giftcard", label: "Gift card", hint: "Saldo para regalar" },
];

const ICONOS = [
  { value: "circle", label: "Círculo" },
  { value: "coffee", label: "Taza" },
  { value: "star", label: "Estrella" },
  { value: "heart", label: "Corazón" },
  { value: "check", label: "Tilde" },
  { value: "paw", label: "Huella" },
];

/**
 * El token viaja en la cabecera sólo cuando se entró por el link de emergencia
 * (/admin/{ADMIN_TOKEN}). Por la puerta de todos los días no hay token: la
 * sesión va en la cookie, que el navegador manda sola por ser el mismo origen.
 *
 * Este formulario era el único del panel que no lo mandaba, así que entrando
 * por el link de emergencia todo andaba —carteles, accesos, planes, destrabar—
 * menos justo el botón de dar de alta un comercio, que contestaba
 * "No autorizado" y se leía como si el link se hubiera vencido.
 */
function cabeceras(token?: string): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

export function NewBusinessForm({ token }: { token?: string }) {
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [color, setColor] = useState("#241633");
  const [programType, setProgramType] = useState<ProgramType>("stamps");
  const [programName, setProgramName] = useState("");
  const [stamps, setStamps] = useState("10");
  const [reward, setReward] = useState("");
  const [icon, setIcon] = useState("circle");

  // Los otros cinco tipos no tenían un solo campo en este formulario, así que
  // nacían inservibles: puntos sin tasa, cashback y descuento sin niveles, gift
  // card en cero y abono sin cupo. Se creaban bien en la base y no hacían nada.
  const [porPeso, setPorPeso] = useState("1");
  const [nivel1, setNivel1] = useState("5");
  const [nivel2, setNivel2] = useState("10");
  const [umbral2, setUmbral2] = useState("100000");
  const [saldoInicial, setSaldoInicial] = useState("5000");
  const [cupo, setCupo] = useState("4");

  const site =
    typeof window !== "undefined" ? window.location.origin : "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSending(true);

    const body: Record<string, unknown> = {
      name: name.trim(),
      programType,
      programName:
        programName.trim() ||
        (programType === "stamps"
          ? `Premio cada ${stamps || 10}`
          : PROGRAMAS.find((p) => p.value === programType)!.label),
      brandColor: color,
    };

    if (phone.trim()) body.phone = phone.trim();
    if (city.trim()) body.city = city.trim();

    if (reward.trim()) body.rewardText = reward.trim();

    if (programType === "stamps") {
      body.stampsRequired = Number(stamps) || 10;
      body.stampIcon = icon;
    }

    if (programType === "points") {
      // Se pide "cuántos puntos por peso" porque es como lo piensa el
      // comerciante, aunque adentro sea una tasa fraccionaria.
      body.pointsPerUnit = Number(porPeso) || 1;
    }

    if (programType === "discount" || programType === "cashback") {
      // Dos niveles alcanzan para arrancar y se entienden de una. El primero
      // empieza en cero: sin un nivel de umbral cero nadie tiene beneficio
      // hasta gastar el umbral del segundo, y eso no se explica en el mostrador.
      body.tiers = [
        { name: "Inicial", threshold: 0, value: Number(nivel1) || 0 },
        { name: "Frecuente", threshold: Number(umbral2) || 100000, value: Number(nivel2) || 0 },
      ];
    }

    if (programType === "giftcard") {
      body.initialBalance = Number(saldoInicial) || 0;
    }

    if (programType === "membership") {
      if (Number(cupo) > 0) body.monthlyQuota = Number(cupo);
    }

    try {
      const res = await fetch("/api/admin/business", {
        method: "POST",
        headers: cabeceras(token),
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (!data.ok) {
        setError(data.error ?? "No se pudo crear.");
        setSending(false);
        return;
      }

      setCreated(data);
      setSending(false);
      router.refresh();
    } catch {
      setError("No se pudo conectar. Probá de nuevo.");
      setSending(false);
    }
  }

  function reset() {
    setCreated(null);
    setName("");
    setPhone("");
    setCity("");
    setProgramName("");
    setReward("");
    setStamps("10");
    setOpen(false);
  }

  /* --- Resultado --------------------------------------------------------- */

  if (created) {
    const panelUrl = `${site}/panel/${created.panelToken}`;
    const cartelUrl = `${site}/cartel/${created.slug}`;
    const altaUrl = `${site}/alta/${created.slug}`;

    const mensajeDueno =
      `Hola! Ya está listo tu programa de fidelidad.\n\n` +
      `Este es tu panel, para ver tus clientes y manejar el programa:\n${panelUrl}\n\n` +
      `La primera vez que lo abras te pide elegir una contraseña. ` +
      `Es tu acceso personal: no lo reenvíes, a tu equipo le mando aparte lo que necesita.\n\n` +
      `Cartel para imprimir y poner en el mostrador:\n${cartelUrl}`;

    const mensajeMostrador =
      `Para sumar sellos, quien atienda entra a ${site}/scan desde el celular.\n` +
      `PIN del local: ${created.staffPin}\n\n` +
      `Este mensaje sí se lo podés pasar a tu equipo.`;

    return (
      <div className="admin-done">
        <h3>Listo, quedó creado</h3>

        <dl className="admin-links">
          <div>
            <dt>Panel del comercio</dt>
            <dd>
              <a href={panelUrl} target="_blank" rel="noopener noreferrer">
                {panelUrl}
              </a>
            </dd>
          </div>
          <div>
            <dt>Cartel del mostrador</dt>
            <dd>
              <a href={cartelUrl} target="_blank" rel="noopener noreferrer">
                {cartelUrl}
              </a>
            </dd>
          </div>
          <div>
            <dt>Alta de clientes</dt>
            <dd>
              <a href={altaUrl} target="_blank" rel="noopener noreferrer">
                {altaUrl}
              </a>
            </dd>
          </div>
          <div>
            <dt>PIN del empleado</dt>
            <dd className="mono admin-pin">{created.staffPin}</dd>
          </div>
        </dl>

        {created.googleError ? (
          <p className="admin-alert">
            La clase de Google no se pudo crear: {created.googleError}. El
            comercio funciona igual, pero las tarjetas todavía no se van a poder
            guardar en la billetera.
          </p>
        ) : (
          <p className="muted small">
            Clase de Google Wallet creada. Las tarjetas ya se pueden guardar en
            el celular.
          </p>
        )}

        <div className="admin-actions">
          <button
            type="button"
            className="btn"
            onClick={() => navigator.clipboard?.writeText(mensajeDueno)}
          >
            Copiar mensaje para el dueño
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => navigator.clipboard?.writeText(mensajeMostrador)}
          >
            Copiar mensaje para el mostrador
          </button>
          <button type="button" className="btn btn-ghost" onClick={reset}>
            Cargar otro comercio
          </button>
        </div>
      </div>
    );
  }

  /* --- Formulario -------------------------------------------------------- */

  if (!open) {
    return (
      <button type="button" className="btn btn-accent" onClick={() => setOpen(true)}>
        Nuevo comercio
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="admin-form">
      <div className="admin-form-grid">
        <div className="field">
          <label htmlFor="b-name">Nombre del comercio</label>
          <input
            id="b-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Café Rivadavia"
            required
            minLength={2}
            maxLength={80}
          />
        </div>

        <div className="field">
          <label htmlFor="b-phone">WhatsApp del dueño</label>
          <input
            id="b-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="11 2345-6789"
            inputMode="tel"
          />
        </div>

        <div className="field">
          <label htmlFor="b-city">Ciudad</label>
          <input
            id="b-city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Posadas"
          />
        </div>

        <div className="field">
          <label htmlFor="b-color">Color de la tarjeta</label>
          <div className="admin-color">
            <input
              id="b-color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
            <span className="mono small">{color}</span>
          </div>
        </div>
      </div>

      <fieldset className="admin-fieldset">
        <legend>Programa</legend>
        <div className="admin-radios">
          {PROGRAMAS.map((p) => (
            <label
              key={p.value}
              className={programType === p.value ? "on" : undefined}
            >
              <input
                type="radio"
                name="programType"
                value={p.value}
                checked={programType === p.value}
                onChange={() => setProgramType(p.value)}
              />
              <b>{p.label}</b>
              <span>{p.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {programType === "stamps" && (
        <div className="admin-form-grid">
          <div className="field">
            <label htmlFor="b-stamps">Sellos para el premio</label>
            <input
              id="b-stamps"
              type="number"
              min={2}
              max={40}
              value={stamps}
              onChange={(e) => setStamps(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="b-reward">Cuál es el premio</label>
            <input
              id="b-reward"
              value={reward}
              onChange={(e) => setReward(e.target.value)}
              placeholder="un café de regalo"
              maxLength={80}
            />
          </div>
          <div className="field">
            <label htmlFor="b-icon">Dibujo del sello</label>
            <select
              id="b-icon"
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
            >
              {ICONOS.map((i) => (
                <option key={i.value} value={i.value}>
                  {i.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* El premio es de los seis, no sólo de sellos: en puntos es a qué se
          canjean, en cashback qué se hace con el saldo. Antes vivía adentro del
          bloque de sellos y los otros cinco nacían sin premio. */}
      {programType !== "stamps" && (
        <div className="field">
          <label htmlFor="b-reward2">Cuál es el premio</label>
          <input
            id="b-reward2"
            value={reward}
            onChange={(e) => setReward(e.target.value)}
            placeholder={
              programType === "points"
                ? "un café gratis a los 100 puntos"
                : "un descuento en tu próxima compra"
            }
            maxLength={80}
          />
        </div>
      )}

      {programType === "points" && (
        <div className="field">
          <label htmlFor="b-porpeso">Cuántos puntos por cada peso</label>
          <input
            id="b-porpeso"
            type="number"
            min={0.001}
            step={0.001}
            value={porPeso}
            onChange={(e) => setPorPeso(e.target.value)}
          />
          <span className="hint">
            1 es un punto por peso. Para "un punto cada cien pesos" poné 0,01.
            Las fracciones no se pierden: se acumulan.
          </span>
        </div>
      )}

      {(programType === "discount" || programType === "cashback") && (
        <>
          <div className="admin-form-grid">
            <div className="field">
              <label htmlFor="b-nivel1">
                {programType === "discount" ? "Descuento inicial (%)" : "Cashback inicial (%)"}
              </label>
              <input
                id="b-nivel1"
                type="number"
                min={0}
                max={100}
                value={nivel1}
                onChange={(e) => setNivel1(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="b-nivel2">
                {programType === "discount" ? "Descuento del nivel alto (%)" : "Cashback del nivel alto (%)"}
              </label>
              <input
                id="b-nivel2"
                type="number"
                min={0}
                max={100}
                value={nivel2}
                onChange={(e) => setNivel2(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="b-umbral2">A partir de cuánto gastado</label>
              <input
                id="b-umbral2"
                type="number"
                min={0}
                step={1000}
                value={umbral2}
                onChange={(e) => setUmbral2(e.target.value)}
              />
            </div>
          </div>
          <span className="hint">
            Dos niveles alcanzan para arrancar. El primero empieza en cero, así
            el cliente tiene beneficio desde la primera compra; después sube.
          </span>
        </>
      )}

      {programType === "giftcard" && (
        <div className="field">
          <label htmlFor="b-saldo">Saldo con el que arranca cada tarjeta</label>
          <input
            id="b-saldo"
            type="number"
            min={0}
            step={500}
            value={saldoInicial}
            onChange={(e) => setSaldoInicial(e.target.value)}
          />
          <span className="hint">
            Es lo que el comercio carga cuando vende la gift card. Sin esto la
            tarjeta nace en cero y no sirve para nada.
          </span>
        </div>
      )}

      {programType === "membership" && (
        <div className="field">
          <label htmlFor="b-cupo">Consumos incluidos por mes</label>
          <input
            id="b-cupo"
            type="number"
            min={1}
            max={60}
            value={cupo}
            onChange={(e) => setCupo(e.target.value)}
          />
          <span className="hint">
            El cupo se renueva solo el día 1. Al llegar al tope, el escáner
            avisa y no deja seguir consumiendo.
          </span>
        </div>
      )}

      <div className="field">
        <label htmlFor="b-progname">Nombre del programa (opcional)</label>
        <input
          id="b-progname"
          value={programName}
          onChange={(e) => setProgramName(e.target.value)}
          placeholder="Café gratis cada 10"
          maxLength={80}
        />
        <span className="hint">
          Es lo que ve el cliente arriba de la tarjeta. Si lo dejás vacío, se
          arma solo.
        </span>
      </div>

      {error && (
        <p className="admin-alert" role="alert">
          {error}
        </p>
      )}

      <div className="admin-actions">
        <button type="submit" className="btn btn-accent" disabled={sending || !name.trim()}>
          {sending ? "Creando..." : "Crear comercio"}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setOpen(false)}
          disabled={sending}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
