"use client";

import { useEffect, useState } from "react";

/**
 * Botones para guardar la tarjeta en la billetera.
 *
 * Se muestra primero el de la plataforma del aparato: en Argentina casi nueve
 * de cada diez celulares son Android, así que el orden por defecto es Google.
 *
 * Los dos son los assets OFICIALES, servidos desde /public y sin tocar. No es
 * una preferencia estética: las guías de marca de las dos plataformas prohíben
 * cambiarles el color, la tipografía, el radio o el relleno, y fabricarse una
 * traducción propia. Google lo revisa al dar acceso de publicación, así que un
 * botón negro con el texto tipeado a mano es motivo de rechazo.
 *
 * Por eso acá no puede aparecer ni `transform`, ni `filter`, ni `box-shadow`,
 * ni `opacity`, ni animación sobre estas imágenes: alto fijo, ancho
 * automático, y aire alrededor.
 *
 * Ver docs/LICENCIAS-TERCEROS.md.
 */

const GOOGLE_BADGE = "/badges/google-wallet-es-419.svg";
const APPLE_BADGE = "/badges/apple-wallet-es.svg";

/** Alto común. Google pide 48 dp como mínimo; Apple, 10% de aire alrededor. */
const ALTO = 56;

const BADGE_LINK: React.CSSProperties = {
  display: "block",
  textAlign: "center",
  margin: 8,
};

export function WalletButtons({
  serial,
  hasGoogle,
  hasApple,
}: {
  serial: string;
  hasGoogle: boolean;
  hasApple: boolean;
}) {
  const [platform, setPlatform] = useState<"ios" | "android" | "other">("other");

  /**
   * Si el badge oficial de Apple está o no.
   *
   * Se resuelve mirando si la imagen carga, y no preguntándole al sistema de
   * archivos desde el servidor: en Vercel una función serverless no siempre
   * tiene `public/` disponible en tiempo de ejecución, así que esa pregunta
   * podía contestar "no está" con el archivo puesto. El navegador, en cambio,
   * lo sabe siempre.
   *
   * El archivo baja de la cuenta de desarrollador después de aceptar el acuerdo
   * de material de marketing. Mientras no esté, cae a un botón de texto: anda,
   * pero no cumple las guías de Apple.
   */
  const [badgeApple, setBadgeApple] = useState(true);
  const [googleUrl, setGoogleUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(hasGoogle);

  useEffect(() => {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/i.test(ua)) setPlatform("ios");
    else if (/Android/i.test(ua)) setPlatform("android");
  }, []);

  useEffect(() => {
    if (!hasGoogle) return;
    let cancelled = false;

    // El link de guardado lleva un JWT firmado con marca de tiempo, así que se
    // pide al momento y no se cachea en el HTML.
    fetch(`/api/wallet/google/${serial}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { saveUrl?: string } | null) => {
        if (!cancelled) {
          setGoogleUrl(data?.saveUrl ?? null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [serial, hasGoogle]);

  const google =
    hasGoogle && googleUrl ? (
      <a key="google" data-wallet="google" href={googleUrl} style={BADGE_LINK}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={GOOGLE_BADGE}
          alt="Añadir a Google Wallet"
          style={{ height: ALTO, width: "auto" }}
        />
      </a>
    ) : null;

  const apple = !hasApple ? null : badgeApple ? (
    <a key="apple" data-wallet="apple" href={`/api/wallet/pass/${serial}`} style={BADGE_LINK}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={APPLE_BADGE}
        alt="Agregar a Apple Wallet"
        style={{ height: ALTO, width: "auto" }}
        onError={() => setBadgeApple(false)}
      />
    </a>
  ) : (
    <a
      key="apple"
      data-wallet="apple"
      href={`/api/wallet/pass/${serial}`}
      className="btn btn-block"
      style={{ background: "#000", color: "#fff", minHeight: ALTO }}
    >
      Agregar a Apple Wallet
    </a>
  );

  const order = platform === "ios" ? [apple, google] : [google, apple];
  const available = order.filter(Boolean);

  if (loading) {
    return (
      <p className="small muted" style={{ textAlign: "center" }}>
        Preparando tu tarjeta...
      </p>
    );
  }

  if (available.length === 0) {
    return (
      <div className="card" style={{ padding: 18, textAlign: "center" }}>
        <p className="small" style={{ margin: 0 }}>
          Guardá esta página en favoritos. Tu tarjeta funciona igual mostrando el
          código de abajo.
        </p>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 12, alignItems: "stretch" }}>
      {available}
    </div>
  );
}
