"use client";

/**
 * Escáner para el mostrador.
 *
 * Corre en el celular del empleado, sin instalar nada. Usa el detector de
 * códigos del navegador, que está en Chrome de Android, y donde no está cae a
 * escribir el código a mano. El fallback no es un detalle: en un mostrador la
 * cámara falla seguido, por la luz, por una funda sucia, o porque el cliente
 * tiene el brillo al mínimo.
 *
 * El PIN del empleado queda guardado en el aparato para no tipearlo en cada
 * venta, y sirve para saber quién selló qué.
 */

import { useCallback, useEffect, useRef, useState } from "react";

interface ScanOk {
  ok: true;
  /** El servidor ya tenía esta venta: fue un reintento y no se cobró dos veces. */
  repetida?: boolean;
  message: string;
  rewardEarned: boolean;
  customer: string;
  business: string;
  stamps: number;
  stampsRequired: number | null;
  /** Premios ganados y todavía no retirados por este cliente. */
  premiosPendientes?: number;
}
interface ScanFail {
  ok: false;
  error: string;
  reason?: string;
}
type ScanResponse = ScanOk | ScanFail;

// El detector de códigos todavía no está en los tipos estándar de TypeScript.
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: {
      new (options?: { formats: string[] }): BarcodeDetectorLike;
      getSupportedFormats?: () => Promise<string[]>;
    };
  }
}

/**
 * Un número que no se repite, para identificar una venta.
 *
 * `crypto.randomUUID` no está en todos los navegadores que corren en un
 * mostrador —Chrome viejo en un Android barato, o una página abierta por
 * http— así que hay un plan B con `getRandomValues`, que sí está en todos.
 */
function numeroDeOperacion(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function Scanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  /** El último código leído, para entregar sin volver a tipearlo. */
  const ultimoSerial = useRef("");
  /**
   * El código que está delante de la cámara ahora mismo, y desde cuándo.
   *
   * La cámara lee el mismo QR muchas veces por segundo mientras el cliente
   * sostiene el teléfono. Antes, después de cada envío había una pausa de
   * 2,5 segundos y después se volvía a mandar el mismo código, con dos
   * consecuencias en el mostrador:
   *
   *   · después de un "Listo" verde, la relectura pegaba contra el mínimo
   *     entre sellos y el verde se tapaba con un cartel rojo ("ya sumó hace
   *     poco"), delante del dueño, con el sello bien cargado;
   *   · si el servidor pedía el monto, el empleado empezaba a tipear "4500" y
   *     la relectura salía sola con "45", porque el bucle manda lo que haya en
   *     el campo en ese instante.
   *
   * La regla ahora es una sola: un código que sigue en el cuadro no se vuelve
   * a mandar. Se rearma cuando desaparece del cuadro un par de segundos o
   * cuando aparece otro código. Repetir a propósito es apretar "Sumar".
   */
  const enCuadro = useRef<{ serial: string; visto: number } | null>(null);
  /**
   * La última venta que salió bien, para no pisarla con un rojo si el mismo
   * cliente vuelve a mostrar el QR sin querer un minuto después.
   */
  const ultimoOk = useRef<{ serial: string; cuando: number; data: ScanOk } | null>(null);
  /**
   * El número de la venta que se está intentando registrar.
   *
   * Se genera cuando arranca una venta nueva y se manda EL MISMO en cada
   * reintento —"Sin conexión", "probá de nuevo", el choque— hasta que el
   * servidor conteste que salió bien. Con eso, un corte de wifi después de que
   * el servidor guardó la venta ya no la cobra dos veces: el reintento llega
   * con el mismo número y el servidor contesta que ya estaba.
   *
   * Es una venta nueva cuando cambia la tarjeta o cuando la anterior salió
   * bien: el mismo cliente comprando otra cosa un minuto después es otra venta
   * y lleva otro número.
   */
  const operacion = useRef<{ serial: string; id: string; cerrada: boolean } | null>(null);
  /**
   * El `submit` de ahora, no el de cuando se abrió la cámara.
   *
   * El bucle de detección se arma una sola vez, adentro de `startCamera`, y se
   * vuelve a llamar solo con `requestAnimationFrame`. Esa cadena se queda para
   * siempre con el `submit` que existía en ese momento, y `submit` lleva
   * adentro el PIN, el monto y los dos tildes. O sea: el empleado abría la
   * cámara, después tipeaba el PIN y los $4.500, escaneaba, y se mandaba un
   * consumo sin PIN y sin monto. En sellos casi no se nota; en puntos,
   * cashback y gift card es todo el valor de la operación, y quedaba mal
   * guardado sin que nadie se enterara, porque la pantalla contesta "Listo".
   *
   * Que React vuelva a crear `startCamera` no arregla nada: el bucle que ya
   * está corriendo no se rearma. Por eso el bucle lee de esta caja, que se
   * mantiene al día en cada render.
   */
  const submitRef = useRef<(serial: string, origen?: "camara" | "mano") => Promise<void>>(
    async () => {}
  );

  const [supported, setSupported] = useState<boolean | null>(null);
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState("");
  const [amount, setAmount] = useState("");
  const [pin, setPin] = useState("");
  const [usarSaldo, setUsarSaldo] = useState(false);
  const [canjear, setCanjear] = useState(false);
  const [result, setResult] = useState<ScanResponse | null>(null);
  /** El mismo cliente volvió a mostrar el QR: se avisa en gris, sin tapar el verde. */
  const [repetido, setRepetido] = useState(false);
  const montoRef = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  const [entregando, setEntregando] = useState(false);
  const [entrega, setEntrega] = useState<{ texto: string; quedan: number } | null>(null);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "BarcodeDetector" in window);
    const saved = localStorage.getItem("staffPin");
    if (saved) setPin(saved);
  }, []);

  const submit = useCallback(
    async (serial: string, origen: "camara" | "mano" = "mano") => {
      if (busyRef.current) return;
      busyRef.current = true;
      setSending(true);
      setResult(null);
      setRepetido(false);
      setEntrega(null);
      ultimoSerial.current = serial.trim().toUpperCase();

      const op = operacion.current;
      if (!op || op.serial !== ultimoSerial.current || op.cerrada) {
        operacion.current = { serial: ultimoSerial.current, id: numeroDeOperacion(), cerrada: false };
      }

      try {
        const res = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            serial: serial.trim().toUpperCase(),
            staffPin: pin || undefined,
            amount: amount ? Number(amount) : undefined,
            usarSaldo: usarSaldo || undefined,
            canjear: canjear || undefined,
            operacion: operacion.current!.id,
          }),
        });
        const data = (await res.json()) as ScanResponse;

        /*
         * El mismo cliente volvió a mostrar el QR un minuto después de un
         * "Listo": lo más probable es que fue sin querer, no que quiera sumar
         * otra vez. El sello anterior está bien y sigue siendo lo que hay que
         * ver, así que se vuelve a mostrar el verde con una nota en gris en vez
         * de un cartel rojo que parece que algo salió mal.
         */
        const previo = ultimoOk.current;
        if (
          !data.ok &&
          data.reason === "too_soon" &&
          previo &&
          previo.serial === ultimoSerial.current &&
          Date.now() - previo.cuando < 2 * 60_000
        ) {
          setResult(previo.data);
          setRepetido(true);
          return;
        }

        setResult(data);

        // El empleado tiene un cliente enfrente: el cursor va solo a donde hay
        // que escribir, en vez de obligarlo a leer el error y buscar el campo.
        if (!data.ok && data.reason === "falta_monto") {
          setTimeout(() => montoRef.current?.focus(), 0);
        }
        if (data.ok) {
          // Salió: la próxima venta de esta tarjeta lleva otro número.
          if (operacion.current) operacion.current.cerrada = true;
          ultimoOk.current = { serial: ultimoSerial.current, cuando: Date.now(), data };
          setManual("");
          setAmount("");
          setUsarSaldo(false);
          setCanjear(false);
          if (navigator.vibrate) navigator.vibrate(data.rewardEarned ? [80, 60, 80] : 40);
        } else if (origen === "camara") {
          // La cámara no va a volver a mandar este código mientras siga en el
          // cuadro, así que el reintento —con el monto, con el PIN, después
          // de un choque— es el botón "Sumar". Para eso el código tiene que
          // estar en el campo.
          setManual(ultimoSerial.current);
        }
      } catch {
        setResult({ ok: false, error: "Sin conexión. Probá de nuevo." });
        if (origen === "camara") setManual(ultimoSerial.current);
      } finally {
        setSending(false);
        // Se libera enseguida: el freno contra la relectura del mismo QR ya
        // no es una pausa, es `enCuadro` en el bucle de la cámara.
        busyRef.current = false;
      }
    },
    [pin, amount, usarSaldo, canjear]
  );

  // Mantiene al día la caja que lee el bucle de la cámara. Va en el cuerpo del
  // render a propósito: un efecto correría un cuadro más tarde, y ese cuadro
  // puede ser justo el escaneo.
  submitRef.current = submit;

  /**
   * Entregar el premio.
   *
   * Va por su propio endpoint y NO por el de la venta: un café de regalo no es
   * una compra. Si fuera el mismo botón, cada premio entregado sumaría una
   * visita y los números del comercio dirían que vende más de lo que vende.
   */
  const entregar = useCallback(
    async (serial: string) => {
      if (entregando) return;
      setEntregando(true);
      try {
        const res = await fetch("/api/premio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ serial: serial.trim().toUpperCase(), staffPin: pin || undefined }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          entregado?: string;
          quedan?: number;
          error?: string;
          reason?: string;
        };
        if (!data.ok) {
          setResult({ ok: false, error: data.error ?? "No se pudo entregar.", reason: data.reason });
          setEntregando(false);
          return;
        }
        setEntrega({ texto: data.entregado ?? "el premio", quedan: data.quedan ?? 0 });
        // El resultado de la venta se limpia: ya no es lo que hay que mirar.
        setResult(null);
        setManual("");
        if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
      } catch {
        setResult({ ok: false, error: "Sin conexión. Probá de nuevo." });
      } finally {
        setEntregando(false);
      }
    },
    [pin, entregando]
  );

  const faltaMonto = Boolean(result && !result.ok && result.reason === "falta_monto");

  const stopCamera = useCallback(() => {
    if (loopRef.current) {
      cancelAnimationFrame(loopRef.current);
      loopRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    enCuadro.current = null;
    setScanning(false);
  }, []);

  const startCamera = useCallback(async () => {
    if (!window.BarcodeDetector) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setScanning(true);

      const detector = new window.BarcodeDetector({ formats: ["qr_code", "code_128"] });
      enCuadro.current = null;

      /**
       * Cuánto tiene que estar un código fuera del cuadro para que volver a
       * mostrarlo cuente como un escaneo nuevo. Dos segundos: más que un
       * parpadeo del detector por un reflejo, menos que lo que tarda un
       * cliente en guardar el teléfono y volver a sacarlo.
       */
      const FUERA_DEL_CUADRO_MS = 2000;

      const tick = async () => {
        if (videoRef.current && videoRef.current.readyState === 4 && !busyRef.current) {
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0) {
              const raw = codes[0].rawValue;
              // El QR puede traer una URL completa: nos quedamos con el serial.
              const serial = raw.includes("/") ? raw.split("/").filter(Boolean).pop()! : raw;

              const ahora = performance.now();
              const visto = enCuadro.current;
              const sigueAhi =
                visto !== null &&
                visto.serial === serial &&
                ahora - visto.visto < FUERA_DEL_CUADRO_MS;
              enCuadro.current = { serial, visto: ahora };

              if (!sigueAhi) {
                await submitRef.current(serial, "camara");
                // El pedido pudo tardar más que la ventana: se vuelve a marcar
                // como visto ahora, para que una conexión lenta no cuente como
                // que el cliente sacó y volvió a poner el teléfono.
                enCuadro.current = { serial, visto: performance.now() };
              }
            }
          } catch {
            // Un cuadro ilegible no es un error: seguimos con el siguiente.
          }
        }
        loopRef.current = requestAnimationFrame(tick);
      };
      loopRef.current = requestAnimationFrame(tick);
    } catch {
      setResult({
        ok: false,
        error: "No se pudo abrir la cámara. Cargá el código a mano.",
      });
    }
    // No depende de `submit`: el bucle lo lee de `submitRef` en cada cuadro.
    // Listarlo acá volvería a crear esta función con cada tecla sin rearmar el
    // bucle que ya corre, que es justamente el problema que `submitRef` cierra.
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  function savePin(value: string) {
    setPin(value);
    localStorage.setItem("staffPin", value);
  }

  return (
    <main className="container narrow" style={{ paddingTop: 24, paddingBottom: 48 }}>
      {/* Neutro a proposito. Esta pantalla es la misma para los seis tipos de
          programa y no sabe cual es hasta que lee una tarjeta: "Sumar sello"
          arriba de un descuento de saldo de una gift card es la misma clase de
          mentira que decia la cara del pase. */}
      <h1 style={{ fontSize: 24, marginBottom: 4 }}>Registrar venta</h1>
      <p className="small muted" style={{ marginBottom: 20 }}>
        Escaneá el código del cliente o cargalo a mano.
      </p>

      {/* Cámara */}
      {supported && (
        <div style={{ marginBottom: 18 }}>
          {scanning ? (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                style={{
                  width: "100%",
                  borderRadius: "var(--r-lg)",
                  background: "#000",
                  aspectRatio: "4/3",
                  objectFit: "cover",
                }}
              />
              <button
                type="button"
                onClick={stopCamera}
                className="btn btn-ghost btn-block"
                style={{ marginTop: 10 }}
              >
                Apagar cámara
              </button>
            </>
          ) : (
            <button type="button" onClick={startCamera} className="btn btn-block">
              Abrir cámara
            </button>
          )}
        </div>
      )}

      {/* Manual */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (manual.trim()) submit(manual);
        }}
        className="card"
        style={{ padding: 20, marginBottom: 18 }}
      >
        <div className="stack" style={{ gap: 14 }}>
          <div className="field">
            <label htmlFor="serial">Código de la tarjeta</label>
            <input
              id="serial"
              value={manual}
              onChange={(e) => setManual(e.target.value.toUpperCase())}
              placeholder="A7K2M9P4XZ"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              style={{ fontFamily: "var(--font-mono)", letterSpacing: "0.08em" }}
            />
          </div>

          {/* El escáner es el mismo para los seis tipos de programa y no sabe
              cuál es hasta que lee una tarjeta, así que el campo no puede
              marcarse obligatorio de entrada. Lo que sí puede es reaccionar
              bien cuando el servidor avisa que falta: se resalta, se enfoca y
              se explica, en vez de dejar al empleado buscando qué salió mal. */}
          <div className="field">
            <label htmlFor="amount">
              {faltaMonto ? "Monto de la compra" : "Monto de la compra (opcional)"}
            </label>
            <input
              id="amount"
              type="number"
              inputMode="decimal"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              ref={montoRef}
              placeholder="0"
              aria-invalid={faltaMonto || undefined}
              style={faltaMonto ? { outline: "2px solid var(--danger)" } : undefined}
            />
            <span className={faltaMonto ? "error" : "hint"}>
              {faltaMonto
                ? "Este programa lo necesita para calcular lo que le corresponde al cliente."
                : "Hace falta en puntos, cashback, descuento por nivel y gift card."}
            </span>
          </div>

          {/* Sólo hace algo en cashback y gift card; en los otros tipos el
              servidor lo ignora. Se deja siempre visible porque el escáner no
              sabe de qué programa es la tarjeta hasta que la lee, y esconderlo
              obligaría a escanear dos veces. */}
          <label className="checkbox">
            <input
              type="checkbox"
              checked={usarSaldo}
              onChange={(e) => setUsarSaldo(e.target.checked)}
            />
            <span>
              Usar el saldo del cliente en vez de acumularlo
              <br />
              <span className="hint">Para cashback y gift card.</span>
            </span>
          </label>

          {/* En puntos, el canje va por acá y no por el botón de entregar: gasta
              los puntos acumulados, así que es un movimiento de la tarjeta y
              tiene que quedar como tal. En los otros tipos el servidor lo
              ignora. */}
          <label className="checkbox">
            <input
              type="checkbox"
              checked={canjear}
              onChange={(e) => setCanjear(e.target.checked)}
            />
            <span>
              Canjear el premio con sus puntos
              <br />
              <span className="hint">Sólo para programas de puntos. No hace falta el monto.</span>
            </span>
          </label>

          <button
            type="submit"
            className="btn btn-accent btn-block"
            disabled={sending || !manual.trim()}
          >
            {sending ? "Registrando..." : "Sumar"}
          </button>

          {/* Para el que viene sólo a buscar su premio y no compra nada. Sin
              esto habría que registrarle una venta falsa para poder
              entregárselo. */}
          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={() => entregar(manual)}
            disabled={entregando || !manual.trim()}
          >
            {entregando ? "Entregando..." : "Sólo entregar un premio"}
          </button>
        </div>
      </form>

      {/* Premio recién entregado */}
      {entrega && (
        <div
          role="status"
          className="card"
          style={{
            padding: 20,
            marginBottom: 18,
            borderColor: "var(--ok)",
            background: "var(--ok-bg)",
          }}
        >
          <div style={{ fontSize: 20, fontWeight: 700, color: "var(--ok)", marginBottom: 4 }}>
            Premio entregado
          </div>
          <div style={{ fontSize: 16 }}>{entrega.texto}</div>
          {entrega.quedan > 0 && (
            <div className="muted" style={{ marginTop: 6 }}>
              A este cliente todavía le queda{entrega.quedan === 1 ? "" : "n"}{" "}
              {entrega.quedan} más.
            </div>
          )}
        </div>
      )}

      {/* Premio sin retirar. Va ANTES del resultado de la venta y en su propio
          bloque: si el cliente tiene un café a favor, eso es lo más importante
          de la pantalla, más que los sellos que acaba de sumar. */}
      {result?.ok && (result.premiosPendientes ?? 0) > 0 && (
        <div className="premio-aviso" role="status">
          <div>
            <b>
              {result.customer} tiene {result.premiosPendientes}{" "}
              {result.premiosPendientes === 1 ? "premio" : "premios"} sin retirar
            </b>
            <span>Preguntale si lo quiere ahora.</span>
          </div>
          <button
            type="button"
            className="btn btn-accent"
            onClick={() => entregar(ultimoSerial.current)}
            disabled={entregando}
          >
            {entregando ? "Entregando..." : "Entregar"}
          </button>
        </div>
      )}

      {/* Resultado */}
      {result && (
        <div
          role="status"
          className="card"
          style={{
            padding: 20,
            marginBottom: 18,
            borderColor: result.ok ? "var(--ok)" : "var(--danger)",
            background: result.ok ? "var(--ok-bg)" : "var(--danger-bg)",
          }}
        >
          {result.ok ? (
            <>
              <div
                style={{
                  fontSize: result.rewardEarned ? 22 : 18,
                  fontWeight: 700,
                  color: "var(--ok)",
                  marginBottom: 4,
                }}
              >
                {result.rewardEarned ? "¡Premio!" : "Listo"}
              </div>
              <div style={{ fontSize: 16 }}>{result.customer}</div>
              <div className="small muted" style={{ marginTop: 2 }}>{result.business}</div>
              <div className="muted" style={{ marginTop: 6 }}>{result.message}</div>
              {result.stampsRequired && (
                <div
                  className="mono"
                  style={{ marginTop: 8, fontSize: 20, color: "var(--ok)" }}
                >
                  {result.stamps} / {result.stampsRequired}
                </div>
              )}
              {repetido && (
                <div className="small muted" style={{ marginTop: 10 }}>
                  Ya lo sumaste recién. Está bien cargado, no hace falta otra vez.
                </div>
              )}
            </>
          ) : (
            <div style={{ color: "var(--danger)" }}>{result.error}</div>
          )}
        </div>
      )}

      {/* PIN · abierto de entrada si el local lo exige y todavía no está puesto,
          o si el último intento se rechazó justamente por eso. Dejarlo plegado
          con el error arriba obliga a buscar dónde se escribe. */}
      <details open={!result?.ok && (result?.reason === "pin_required" || result?.reason === "bad_pin")}>
        <summary className="small muted" style={{ cursor: "pointer" }}>
          Quién está atendiendo
        </summary>
        <div className="field" style={{ marginTop: 12 }}>
          <label htmlFor="pin">Tu PIN</label>
          <input
            id="pin"
            value={pin}
            onChange={(e) => savePin(e.target.value)}
            placeholder="1234"
            inputMode="numeric"
            autoComplete="off"
          />
          <span className="hint">
            Queda guardado en este celular. Sirve para saber quién registró cada venta.
          </span>
        </div>
      </details>
    </main>
  );
}
