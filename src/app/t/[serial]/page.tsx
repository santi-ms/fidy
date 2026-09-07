/**
 * La tarjeta del cliente.
 *
 * Se llega acá justo después del alta, y también escaneando el QR propio. Tiene
 * que funcionar en un celular de gama baja con mala señal, así que la vista
 * previa se dibuja con CSS en vez de pedirle una imagen al servidor.
 */

import { notFound } from "next/navigation";
import { textoLegible } from "@/lib/colores";
import { loadCardContext, stampDates, usadosDelMes } from "@/lib/db";
import { cardFace } from "@/lib/loyalty";
import { hasGoogleWallet, hasAppleWallet } from "@/lib/env";
import { urlFoto } from "@/lib/foto";
import { WalletButtons } from "./wallet-buttons";

export const dynamic = "force-dynamic";

/**
 * La zona va escrita. El servidor corre en UTC: sin esto, un sello dado a las
 * 22 de un martes se muestra con la fecha del miércoles.
 */
const DIA = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

export default async function CardPage({
  params,
}: {
  params: Promise<{ serial: string }>;
}) {
  const { serial } = await params;
  const ctx = await loadCardContext(serial);
  if (!ctx) notFound();

  const { card, program, customer, business } = ctx;
  const face = cardFace(card, program, await usadosDelMes(program, card.id));
  const bg = business.brand_color || "#111111";
  // Se calcula en vez de leer `text_color`: es la misma cuenta que hace el
  // pase de Apple, así que la vista previa no puede contradecir al pase.
  const fg = textoLegible(bg);

  const total = program.stamps_required ?? 10;
  const isStamps = program.type === "stamps";

  const fechas = isStamps && card.stamps > 0 ? await stampDates(card.id, card.stamps) : [];

  const fotoUrl = urlFoto(business, "google");

  /**
   * La misma frase para los seis tipos decia "te avisamos cuando sumás sellos"
   * en una gift card, donde no hay ningun sello. Es la primera pantalla que ve
   * el cliente: si ahi ya dice algo que no coincide con lo que le vendieron en
   * el mostrador, el resto se lee con desconfianza.
   */
  const aviso = {
    stamps: "Así la tenés siempre a mano y te avisamos cuando sumás sellos.",
    points: "Así la tenés siempre a mano y te avisamos cuando sumás puntos.",
    cashback: "Así la tenés siempre a mano y te avisamos cuando sumás saldo.",
    discount: "Así la tenés siempre a mano y te avisamos cuando subís de nivel.",
    giftcard: "Así la tenés siempre a mano y ves el saldo sin preguntar en la caja.",
    membership: "Así la tenés siempre a mano y ves cuántos consumos te quedan.",
  }[program.type];

  return (
    <main className="container narrow" style={{ paddingTop: 32, paddingBottom: 60 }}>
      <p className="small muted" style={{ textAlign: "center", marginBottom: 20 }}>
        Hola {customer.name.split(" ")[0]}, esta es tu tarjeta de {business.name}.
      </p>

      {/* Vista previa */}
      <div
        style={{
          background: bg,
          color: fg,
          borderRadius: 18,
          padding: 20,
          boxShadow: "var(--shadow-lg)",
          marginBottom: 28,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            marginBottom: 18,
          }}
        >
          <strong style={{ fontSize: 18, letterSpacing: "-0.01em" }}>
            {business.name}
          </strong>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 13, letterSpacing: "0.08em" }}>
              {face.primaryLabel.toUpperCase()}
            </div>
            <div style={{ fontSize: 20, fontWeight: 600 }}>{face.primaryValue}</div>
          </div>
        </div>

        {/* La franja del comercio. Va con las mismas proporciones que en la
            billetera para que la vista previa no prometa un encuadre distinto
            del que después ve el cliente en su celular. */}
        {fotoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={fotoUrl}
            alt=""
            style={{
              // `maxWidth: none` es lo que hace que sangre de verdad: la regla
              // global `img { max-width: 100% }` le recortaba el ancho al del
              // contenido y el margen negativo la corría igual, así que quedaba
              // pegada al borde izquierdo y lejos del derecho.
              maxWidth: "none",
              width: "calc(100% + 40px)",
              margin: "0 -20px 18px",
              aspectRatio: "1125 / 369",
              objectFit: "cover",
              display: "block",
            }}
          />
        )}

        {isStamps && (
          <>
            {/* La mordida de la tinta. Un sello de goma nunca imprime un
                círculo perfecto: el borde se come en algunos puntos y se
                engorda en otros. Sin esto la grilla es un ícono; con esto es
                una marca. El mismo filtro se usa en la portada, para que el
                producto y la página no se contradigan. */}
            <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
              <defs>
                <filter id="tinta">
                  {/* Frecuencia baja y desplazamiento alto: el borde se come
                      en pedazos grandes, como la goma sobre el papel. Con
                      frecuencia alta queda pelusa, que se lee como un error de
                      renderizado y no como tinta. */}
                  <feTurbulence
                    type="fractalNoise"
                    baseFrequency="0.055"
                    numOctaves="2"
                    seed="7"
                    result="ruido"
                  />
                  <feDisplacementMap in="SourceGraphic" in2="ruido" scale="7" />
                </filter>
              </defs>
            </svg>

            {/* La grilla va DEBAJO de la foto, no encima.
                En la billetera van compuestas porque el pase tiene un solo
                lugar para imagen y hay que elegir; acá no existe esa
                restricción. Superpuestas, diez sellos blancos tapaban el frente
                del local y se comían las fechas de cada sello, que son lo que
                convierte la grilla en un historial. */}
            <div
              aria-label={`${card.stamps} de ${total} sellos`}
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${Math.min(total, 5)}, 1fr)`,
                gap: 10,
                marginBottom: 18,
              }}
            >
              {Array.from({ length: total }).map((_, i) => {
                const ganado = i < card.stamps;
                const fecha = fechas[i];
                // Rotación determinista por posición: la misma tarjeta se ve
                // siempre igual, pero no hay dos sellos alineados.
                const giro = ((i * 37) % 9) - 4;

                return (
                  <div key={i}>
                    <div
                      style={{
                        aspectRatio: "1",
                        borderRadius: "50%",
                        background: ganado ? fg : "transparent",
                        border: ganado ? "none" : `2px dashed ${fg}55`,
                        opacity: ganado ? 1 : 0.55,
                        filter: ganado ? "url(#tinta)" : undefined,
                        transform: ganado ? `rotate(${giro}deg)` : undefined,
                      }}
                    />
                    {fecha && (
                      <div
                        style={{
                          fontSize: 11,
                          textAlign: "center",
                          marginTop: 4,
                          color: fg,
                          opacity: 0.75,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {DIA.format(fecha)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
          <div>
            <div style={{ fontSize: 13, letterSpacing: "0.08em" }}>
              CLIENTE
            </div>
            <div>{customer.name}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 13, letterSpacing: "0.08em" }}>
              {face.secondaryLabel.toUpperCase()}
            </div>
            <div>{face.secondaryValue}</div>
          </div>
        </div>
      </div>

      <h2 style={{ fontSize: 18, textAlign: "center", marginBottom: 6 }}>
        Guardala en tu celular
      </h2>
      <p className="small muted" style={{ textAlign: "center", marginBottom: 20 }}>
        {aviso}
      </p>

      {/* La condición mira la CLASE del programa, no el objeto de la tarjeta.
          El endpoint /api/wallet/google/[serial] ya sabe emitir el objeto si
          falta, pero preguntando por `card.google_object_id` la página nunca lo
          llamaba: una tarjeta cuya emisión falló al darse de alta —porque
          Google estaba caído ese segundo— se quedaba sin botón de Android para
          siempre, con la recuperación escrita y muerta. */}
      <WalletButtons
        serial={serial}
        hasGoogle={hasGoogleWallet() && Boolean(program.google_class_id)}
        hasApple={hasAppleWallet()}
      />

      <div
        className="card"
        style={{ padding: 18, marginTop: 28, textAlign: "center" }}
      >
        <div className="small muted" style={{ marginBottom: 4 }}>
          Tu código
        </div>
        <div className="mono" style={{ fontSize: 22, letterSpacing: "0.08em" }}>
          {card.serial}
        </div>
        <div className="small muted" style={{ marginTop: 8 }}>
          Mostralo en la caja si no podés abrir la billetera.
        </div>
      </div>
    </main>
  );
}
