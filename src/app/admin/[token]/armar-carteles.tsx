"use client";

/**
 * Armar los carteles para imprimir, sin tocar la terminal.
 *
 * Santi diseña el arte afuera —con ChatGPT, con quien sea— y acá le pega el QR
 * de verdad. Hasta ahora eso era un comando, y correr un comando cada vez que
 * hace falta un cartel es un impuesto que se paga en carteles que no se hacen.
 *
 * TODO EL TRABAJO PESADO PASA EN EL NAVEGADOR, y no es capricho: veinte
 * carteles a 300 puntos por pulgada pesan unos 16 MB, y una función de Vercel
 * no puede devolver más de 4,5. Además el arte no tendría por qué subir a
 * ningún lado. Del servidor viene sólo el QR de cada código, que pesa siete
 * kilobytes y trae en las cabeceras cuánto mide impreso.
 *
 * LO QUE SE CUIDA, que es lo mismo que cuida el script:
 *
 *   · El QR se dibuja en su tamaño natural, nunca reescalado. Reescalar le lava
 *     los bordes a los módulos y la cámara empieza a dudar con poca luz.
 *   · Va sobre una placa blanca propia, así no importa qué tan oscuro sea el
 *     arte debajo: la zona de silencio queda.
 *   · Antes de entregar nada, cada cartel se DECODIFICA. Si uno no lee, se
 *     avisa y no se descarga.
 *   · Al PNG se le escribe la densidad, porque el canvas exporta sin ella y la
 *     imprenta entonces asume 72 y te imprime el cartel a 42 x 62 cm.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DPI,
  FORMATOS,
  FORMATO_POR_DEFECTO,
  QR_MM,
  QR_MM_MINIMO,
  formatoQueMejorCalza,
  medidaCartel,
  mmApx,
  type FormatoId,
} from "@/lib/qr-medidas";
import { ponerDpi } from "@/lib/png-dpi";
import { buscarHueco, radioDePlaca, ubicarPlaca, type Hueco } from "@/lib/hueco-del-arte";

/**
 * Las cabeceras de una petición al panel de agencia.
 *
 * El token sólo existe cuando se entró por la llave de emergencia. Por la
 * puerta de todos los días no hay token: la sesión viaja en la cookie, que el
 * navegador manda sola por ser el mismo origen.
 */
function cabeceras(token?: string): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

/** Blanco extra alrededor del código, además de la zona de silencio. */
const AIRE_MM = 3;

/** Ancho del dibujito de previsualización, en píxeles de pantalla. */
const PREVIA_ANCHO = 260;

interface Medidas {
  imagenPx: number;
  simboloMm: number;
  imagenMm: number;
}

type Estado =
  | { paso: "esperando" }
  | { paso: "trabajando"; hechos: number; total: number }
  | { paso: "listo"; total: number; simboloMm: number }
  | { paso: "error"; mensaje: string };

export function ArmarCarteles({ token }: { token?: string }) {
  const [arte, setArte] = useState<HTMLImageElement | null>(null);
  const [nombreArte, setNombreArte] = useState("");
  const [cuantos, setCuantos] = useState("10");
  const [nota, setNota] = useState("");
  const [qrMm, setQrMm] = useState(String(QR_MM));
  /** Centro de la placa, en fracción del cartel (0 a 1). Arranca abajo a la derecha. */
  const [centro, setCentro] = useState({ x: 0.5, y: 0.62 });
  /**
   * Qué tamaño de cartel se está armando.
   *
   * Se propone el que mejor le calza al arte, pero manda el que Santi elija:
   * el atril lo tiene él en la mano y la imagen no sabe nada de eso.
   */
  const [formato, setFormato] = useState<FormatoId>(FORMATO_POR_DEFECTO);
  const [estado, setEstado] = useState<Estado>({ paso: "esperando" });
  /**
   * El recuadro que el arte ya trae para el código.
   *
   * ChatGPT siempre dibuja algo ahí: un QR falso o un cuadrado vacío. Si la
   * placa que pegamos encima no coincide, asoma un borde y se ve el parche.
   * Cuando se encuentra, la placa se centra ahí y nunca es más chica que él.
   */
  const [hueco, setHueco] = useState<Hueco | null>(null);
  /** True cuando Santi tocó la previsualización para mover el código. */
  const [movidoAMano, setMovidoAMano] = useState(false);

  const previaRef = useRef<HTMLCanvasElement>(null);

  const cartel = medidaCartel(formato);
  const mm = Number(qrMm);
  const mmValido = Number.isFinite(mm) && mm >= QR_MM_MINIMO && mm <= 120;

  /* --- Elegir el arte ---------------------------------------------------- */

  function elegir(archivo: File | undefined) {
    if (!archivo) return;
    setEstado({ paso: "esperando" });
    setNombreArte(archivo.name);
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      setArte(img);
      setFormato(formatoQueMejorCalza(img.naturalWidth, img.naturalHeight));
      const encontrado = buscarEnLaImagen(img);
      setHueco(encontrado);
      setMovidoAMano(false);
      if (encontrado) setCentro(encontrado.centro);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      setEstado({ paso: "error", mensaje: "No pude abrir esa imagen." });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  /* --- Dibujar el arte tapando el rectángulo del cartel ------------------- */

  const pintarFondo = useCallback(
    (ctx: CanvasRenderingContext2D, W: number, H: number) => {
      if (!arte) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);
      // Equivale al "cover" de CSS: se agranda hasta tapar y se recorta centrado.
      const escala = Math.max(W / arte.naturalWidth, H / arte.naturalHeight);
      const w = arte.naturalWidth * escala;
      const h = arte.naturalHeight * escala;
      ctx.drawImage(arte, (W - w) / 2, (H - h) / 2, w, h);
    },
    [arte],
  );

  /* --- La previsualización ----------------------------------------------- */

  useEffect(() => {
    const lienzo = previaRef.current;
    if (!lienzo || !arte) return;

    const W = PREVIA_ANCHO;
    const H = Math.round((PREVIA_ANCHO * cartel.alto) / cartel.ancho);
    lienzo.width = W;
    lienzo.height = H;

    const ctx = lienzo.getContext("2d");
    if (!ctx) return;
    pintarFondo(ctx, W, H);

    if (!mmValido) return;

    // El recuadro se dibuja a ojo: es una guía, no el archivo final. El tamaño
    // exacto lo decide el servidor cuando entrega el QR.
    const ladoMm = mm + 8 * (mm / 33) + (hueco ? 0 : AIRE_MM * 2);
    const porElArte = hueco ? (Math.max(hueco.ancho, hueco.alto) / arte.naturalWidth) * W : 0;
    const ladoPx = Math.max((ladoMm / cartel.ancho) * W, porElArte);
    const x = centro.x * W - ladoPx / 2;
    const y = centro.y * H - ladoPx / 2;

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, ladoPx, ladoPx, radioDePlaca(ladoPx));
    } else {
      ctx.rect(x, y, ladoPx, ladoPx);
    }
    ctx.fill();
    ctx.strokeStyle = "#5B3DF5";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#5B3DF5";
    ctx.font = "600 10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("QR", x + ladoPx / 2, y + ladoPx / 2 + 3);
  }, [arte, centro, mm, mmValido, cartel.ancho, cartel.alto, hueco, pintarFondo]);

  function moverAlClick(e: React.MouseEvent<HTMLCanvasElement>) {
    setMovidoAMano(true);
    const r = e.currentTarget.getBoundingClientRect();
    setCentro({
      x: Math.min(0.95, Math.max(0.05, (e.clientX - r.left) / r.width)),
      y: Math.min(0.95, Math.max(0.05, (e.clientY - r.top) / r.height)),
    });
  }

  /* --- Armar la tanda ---------------------------------------------------- */

  async function armar() {
    if (!arte || estado.paso === "trabajando") return;
    const n = Number(cuantos);
    if (!Number.isInteger(n) || n < 1 || n > 100) {
      setEstado({ paso: "error", mensaje: "Entre 1 y 100 carteles por vez." });
      return;
    }
    if (!mmValido) {
      setEstado({
        paso: "error",
        mensaje: `El código va entre ${QR_MM_MINIMO} y 120 mm. Por debajo de ${QR_MM_MINIMO} no se lee a la distancia de un mostrador.`,
      });
      return;
    }

    setEstado({ paso: "trabajando", hechos: 0, total: n });

    try {
      // Las dos librerías pesadas se traen recién ahora, para que el panel no
      // cargue trescientos kilobytes que casi nunca se usan.
      const [{ default: JSZip }, { default: jsQR }] = await Promise.all([
        import("jszip"),
        import("jsqr"),
      ]);

      // 1. Los códigos. Nacen sin dueño: se asignan cuando se venden.
      const resCodigos = await fetch("/api/admin/carteles", {
        method: "POST",
        headers: cabeceras(token),
        body: JSON.stringify({ cuantos: n, nota: nota.trim() || undefined }),
      });
      const datos = (await resCodigos.json()) as { ok: boolean; error?: string; codigos?: string[] };
      if (!datos.ok || !datos.codigos) throw new Error(datos.error ?? "No pude generar los códigos.");

      // 2. El cartel, a tamaño de imprenta.
      const W = mmApx(cartel.ancho);
      const H = mmApx(cartel.alto);
      const lienzo = document.createElement("canvas");
      lienzo.width = W;
      lienzo.height = H;
      const ctx = lienzo.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Este navegador no me deja dibujar el cartel.");

      const zip = new JSZip();
      let medidas: Medidas | null = null;

      for (let i = 0; i < datos.codigos.length; i++) {
        const codigo = datos.codigos[i];

        // El QR, ya medido por el servidor para que cada módulo caiga en
        // píxeles enteros. Se dibuja en su tamaño natural y no se toca.
        // Si el arte trae recuadro, el código se ajusta a ese recuadro en vez
        // de a un número redondo de milímetros: así la placa no le cambia la
        // composición al cartel. El lado mayor, porque el alto detectado queda
        // corto por las tapas redondeadas.
        const cajaPx = hueco
          ? Math.round(Math.max(hueco.ancho, hueco.alto) * (W / arte.naturalWidth))
          : 0;
        const pedido = cajaPx > 0 ? `caja=${cajaPx}` : `mm=${mm}`;
        const resQr = await fetch(`/api/qr-cartel/${codigo}?${pedido}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!resQr.ok) throw new Error(`No pude traer el QR de ${codigo}: ${await resQr.text()}`);

        const destino = resQr.headers.get("X-Destino") ?? "";
        const qrPx = Number(resQr.headers.get("X-Imagen-Px"));
        medidas = {
          imagenPx: qrPx,
          simboloMm: Number(resQr.headers.get("X-Simbolo-Mm")),
          imagenMm: Number(resQr.headers.get("X-Imagen-Mm")),
        };

        const qrImg = await blobAImagen(await resQr.blob());

        pintarFondo(ctx, W, H);

        // Sin aire extra cuando el arte trae su recuadro: el diseño ya reservó
        // el blanco y midió el hueco entre el texto y el borde. Sumarle tres
        // milímetros por lado engorda la placa hasta pisar el título.
        const airePx = mmApx(hueco ? 0 : AIRE_MM);
        // Nunca más chica que el recuadro del arte, o quedaría un anillo del
        // recuadro viejo asomando alrededor.
        const minimoDelArte = hueco ? Math.max(hueco.ancho, hueco.alto) * (W / arte.naturalWidth) : 0;
        const ladoPx = Math.round(Math.max(qrPx + airePx * 2, minimoDelArte));
        const qrDentro = Math.round((ladoPx - qrPx) / 2);

        /*
         * Se BORRA el recuadro que traía el arte antes de poner la placa.
         *
         * Taparlo no alcanza: la placa es más grande y se corre para no meterse
         * en el título, así que siempre queda un borde del recuadro viejo
         * asomando. Se pinta con el color del fondo, y el margen se limita al
         * aire que hay de cada lado: más allá de eso empieza el diseño.
         */
        const escalaArte0 = W / arte.naturalWidth;
        if (hueco?.seguroBorrar) {
          const extra = 4;
          const bx = (hueco.x - Math.min(extra, hueco.libre.izquierda)) * escalaArte0;
          const by = (hueco.y - Math.min(extra, hueco.libre.arriba)) * escalaArte0;
          const bw =
            (hueco.ancho + Math.min(extra, hueco.libre.izquierda) + Math.min(extra, hueco.libre.derecha)) *
            escalaArte0;
          const bh =
            (hueco.alto + Math.min(extra, hueco.libre.arriba) + Math.min(extra, hueco.libre.abajo)) *
            escalaArte0;
          const [r, g, b] = hueco.fondo.map((n) => Math.round(n));
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(Math.round(bx), Math.round(by), Math.round(bw), Math.round(bh));
        }

        /*
         * Dónde va.
         *
         * Si el arte trae recuadro y Santi no lo movió a mano, la placa se
         * acomoda sobre él creciendo hacia donde hay lugar. Centrarla y dejarla
         * crecer parejo la metía adentro del título, porque la placa suele ser
         * más grande que el recuadro: el código tiene un mínimo legible.
         *
         * Se redondea a entero: media unidad de desplazamiento haría que el
         * navegador interpole el QR al dibujarlo.
         */
        let px: number;
        let py: number;
        if (hueco && !movidoAMano) {
          const escalaArte = W / arte.naturalWidth;
          const enElCartel: typeof hueco = {
            ...hueco,
            x: hueco.x * escalaArte,
            y: hueco.y * escalaArte,
            ancho: hueco.ancho * escalaArte,
            alto: hueco.alto * escalaArte,
            libre: {
              arriba: hueco.libre.arriba * escalaArte,
              abajo: hueco.libre.abajo * escalaArte,
              izquierda: hueco.libre.izquierda * escalaArte,
              derecha: hueco.libre.derecha * escalaArte,
            },
          };
          const sitio = ubicarPlaca(enElCartel, ladoPx, W, H);
          px = sitio.left;
          py = sitio.top;
        } else {
          px = Math.round(centro.x * W - ladoPx / 2);
          py = Math.round(centro.y * H - ladoPx / 2);
        }
        px = Math.min(W - ladoPx, Math.max(0, px));
        py = Math.min(H - ladoPx, Math.max(0, py));

        /*
         * La placa con las esquinas redondeadas, como las dibuja el arte. Una
         * placa cuadrada encima de un recuadro redondeado deja las cuatro
         * puntas viejas asomando y se ve pegada.
         *
         * EL RECORTE ENVUELVE A LOS DOS DIBUJOS, el blanco y el código. Primero
         * lo hice redondeando sólo el blanco y no se veía: sin aire extra el
         * código mide lo mismo que la placa, y su propio margen blanco volvía a
         * tapar las esquinas recortadas.
         *
         * El radio no puede pasarse del blanco que rodea al dibujo, o el
         * recorte empezaría a comerse módulos.
         */
        const escala = Number(resQr.headers.get("X-Escala")) || 1;
        const margenBlanco = qrDentro + 4 * escala;
        const radio = Math.min(radioDePlaca(ladoPx), margenBlanco);

        ctx.save();
        if (typeof ctx.roundRect === "function") {
          ctx.beginPath();
          ctx.roundRect(px, py, ladoPx, ladoPx, radio);
          ctx.clip();
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(px, py, ladoPx, ladoPx);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(qrImg, px + qrDentro, py + qrDentro, qrPx, qrPx);
        ctx.restore();

        // 3. Que se lea. No alcanza con que se vea: se decodifica de verdad.
        const datosImagen = ctx.getImageData(px + qrDentro, py + qrDentro, qrPx, qrPx);
        const leido = jsQR(datosImagen.data, datosImagen.width, datosImagen.height);
        if (!leido || leido.data !== destino) {
          throw new Error(
            leido
              ? `El cartel ${codigo} quedó apuntando a "${leido.data}" en vez de "${destino}".`
              : `El código del cartel ${codigo} no se puede leer. No lo mandes a imprimir.`,
          );
        }

        // 4. Al archivo, con la densidad escrita.
        const png = await new Promise<Blob>((ok, mal) =>
          lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("No pude exportar el cartel."))), "image/png"),
        );
        const conDpi = ponerDpi(new Uint8Array(await png.arrayBuffer()), DPI);
        // Sin comprimir: un PNG ya viene comprimido, así que volver a pasarle
        // deflate no le saca ni un uno por ciento y cuesta segundos por cartel.
        zip.file(`cartel-${codigo}.png`, conDpi, { compression: "STORE" });

        setEstado({ paso: "trabajando", hechos: i + 1, total: n });
      }

      // 5. Un solo archivo para mandarle a la imprenta.
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `carteles-fidy-${n}.zip`;
      a.click();
      URL.revokeObjectURL(url);

      setEstado({ paso: "listo", total: n, simboloMm: medidas?.simboloMm ?? 0 });
    } catch (err) {
      setEstado({ paso: "error", mensaje: (err as Error).message });
    }
  }

  /* --- Pantalla ---------------------------------------------------------- */

  return (
    <div style={{ marginTop: 26, paddingTop: 22, borderTop: "1px solid var(--linea, #e5e5e5)" }}>
      <h3 style={{ margin: "0 0 6px" }}>Armar carteles para imprimir</h3>
      <p className="muted small" style={{ maxWidth: "62ch", marginTop: 0 }}>
        Subí el arte del cartel y te devuelvo un archivo por pieza, cada uno con
        su propio código y listo para imprenta. Ojo: ChatGPT no puede dibujar un
        QR que funcione, así que dejale un cuadrado blanco vacío donde va y acá
        se le pega el de verdad.
      </p>

      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-start" }}>
        {/* --- Controles --- */}
        <div style={{ flex: "1 1 300px", display: "grid", gap: 12 }}>
          <label>
            <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
              El arte
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => elegir(e.target.files?.[0])}
            />
            {nombreArte && (
              <span className="small muted" style={{ display: "block", marginTop: 4 }}>
                {nombreArte}
                {arte && ` · ${arte.naturalWidth}×${arte.naturalHeight}`}
                {arte &&
                  (Math.abs(arte.naturalWidth / arte.naturalHeight - cartel.ancho / cartel.alto) > 0.02
                    ? " · se va a recortar centrado para entrar"
                    : " · la proporción calza justo")}
              </span>
            )}
          </label>

          <label>
            <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
              Medida del cartel
            </span>
            <select
              value={formato}
              onChange={(e) => setFormato(e.target.value as FormatoId)}
              style={{ width: "100%" }}
            >
              {(Object.keys(FORMATOS) as FormatoId[]).map((id) => (
                <option key={id} value={id}>
                  {FORMATOS[id].nombre}
                </option>
              ))}
            </select>
          </label>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <label style={{ flex: "0 0 90px" }}>
              <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
                Cuántos
              </span>
              <input
                type="number"
                min={1}
                max={100}
                value={cuantos}
                onChange={(e) => setCuantos(e.target.value)}
                style={{ width: "100%" }}
              />
            </label>
            <label style={{ flex: "0 0 110px" }}>
              <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
                QR en mm
              </span>
              <input
                type="number"
                min={QR_MM_MINIMO}
                max={120}
                value={qrMm}
                onChange={(e) => setQrMm(e.target.value)}
                style={{ width: "100%" }}
              />
            </label>
            <label style={{ flex: "1 1 160px" }}>
              <span className="small muted" style={{ display: "block", marginBottom: 4 }}>
                Nota de la tanda
              </span>
              <input
                type="text"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder="lote de septiembre"
                maxLength={120}
                style={{ width: "100%" }}
              />
            </label>
          </div>

          {!mmValido && (
            <p className="small" style={{ color: "var(--sello, #c42b3a)", margin: 0 }}>
              Entre {QR_MM_MINIMO} y 120 mm. Por debajo de {QR_MM_MINIMO} no se lee a la
              distancia de un mostrador.
            </p>
          )}

          <button
            type="button"
            className="btn btn-accent"
            onClick={armar}
            disabled={!arte || estado.paso === "trabajando"}
            style={{ justifySelf: "start" }}
          >
            {estado.paso === "trabajando"
              ? `Armando ${estado.hechos} de ${estado.total}...`
              : "Armar y descargar"}
          </button>

          {estado.paso === "listo" && (
            <p className="small" style={{ margin: 0, color: "var(--verde, #1f7a4d)" }}>
              Listos {estado.total}, con el código de {estado.simboloMm.toFixed(1)} mm y
              verificado uno por uno. Antes de mandar la tanda entera, imprimí uno y
              escanealo con un Android y con un iPhone, a 40 cm, con la luz del mostrador.
            </p>
          )}

          {estado.paso === "error" && (
            <p className="error" role="alert" style={{ margin: 0 }}>
              {estado.mensaje}
            </p>
          )}
        </div>

        {/* --- Previsualización --- */}
        <div style={{ flex: "0 0 auto" }}>
          {arte ? (
            <>
              <canvas
                ref={previaRef}
                onClick={moverAlClick}
                style={{
                  border: "1px solid var(--linea, #e5e5e5)",
                  borderRadius: 6,
                  cursor: "crosshair",
                  display: "block",
                  maxWidth: "100%",
                }}
              />
              <p className="small muted" style={{ margin: "6px 0 0", maxWidth: PREVIA_ANCHO }}>
                Tocá donde querés el código.
              </p>
            </>
          ) : (
            <div
              style={{
                width: PREVIA_ANCHO,
                height: 200,
                border: "1px dashed var(--linea, #e5e5e5)",
                borderRadius: 6,
                display: "grid",
                placeItems: "center",
                color: "var(--ink-2, #777)",
                fontSize: 13,
                textAlign: "center",
                padding: 16,
              }}
            >
              Elegí el arte y lo vas a ver acá
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Busca el recuadro del QR sobre la imagen tal como vino, sin recortar.
 *
 * Se dibuja en un lienzo aparte y en su tamaño original: si se lo midiera sobre
 * el cartel ya recortado, las coordenadas dependerían del formato elegido y
 * habría que rehacer la cuenta con cada cambio del desplegable.
 */
function buscarEnLaImagen(img: HTMLImageElement): Hueco | null {
  try {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    return buscarHueco(d.data, d.width, d.height, 4);
  } catch {
    // Una imagen de otro origen ensucia el lienzo y getImageData tira. No es
    // un error: se sigue sin recuadro detectado.
    return null;
  }
}

function blobAImagen(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      ok(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      mal(new Error("No pude leer el QR que devolvió el servidor."));
    };
    img.src = url;
  });
}
