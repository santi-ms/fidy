/**
 * Tablero de estado, para uso interno.
 *
 * Muestra de un vistazo qué está configurado y qué falta, sin tener que revisar
 * variables de entorno a mano. No está enlazado desde ningún lado: la portada
 * es la página comercial.
 */

import { hasGoogleWallet, hasAppleWallet, publicEnv } from "@/lib/env";
import { hasDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li
      style={{
        display: "grid",
        gridTemplateColumns: "auto 1fr",
        gap: 10,
        alignItems: "baseline",
        marginBottom: 8,
      }}
    >
      <span className={`pill ${ok ? "pill-ok" : "pill-warn"}`}>
        {ok ? "listo" : "falta"}
      </span>
      <span>{children}</span>
    </li>
  );
}

export default function Estado() {
  const database = hasDatabase();
  const google = hasGoogleWallet();
  const apple = hasAppleWallet();
  const isLocal = publicEnv.siteUrl.includes("localhost");

  return (
    <main className="container" style={{ maxWidth: 680, paddingTop: 56, paddingBottom: 80 }}>
      <h1 style={{ marginBottom: 10 }}>Plataforma de fidelización</h1>
      <p className="muted" style={{ fontSize: 18 }}>
        Tarjetas de sellos, puntos y cashback que viven en la billetera del
        celular. Sin aplicación que instalar.
      </p>

      <h2 style={{ fontSize: 18, marginTop: 40, marginBottom: 14 }}>
        Estado de la configuración
      </h2>

      <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
        <Check ok={database}>
          Base de datos.{" "}
          {!database && (
            <span className="muted small">
              Pegá la cadena de conexión de Neon en <code>.env.local</code> y
              corré <code>npm run db:apply</code>.
            </span>
          )}
        </Check>

        <Check ok={google}>
          Google Wallet.{" "}
          {!google && (
            <span className="muted small">
              Ver <code>docs/SETUP-GOOGLE-WALLET.md</code>. Es la plataforma
              prioritaria: casi nueve de cada diez celulares argentinos son
              Android.
            </span>
          )}
        </Check>

        <Check ok={apple}>
          Apple Wallet.{" "}
          {!apple && (
            <span className="muted small">
              Ver <code>docs/SETUP-APPLE-WALLET.md</code>.
            </span>
          )}
        </Check>

        <Check ok={!isLocal}>
          Dominio público.{" "}
          {isLocal && (
            <span className="muted small">
              Google solo descarga imágenes por HTTPS público, así que en local
              las tarjetas salen sin la grilla de sellos.
            </span>
          )}
        </Check>
      </ul>

      <h2 style={{ fontSize: 18, marginTop: 40, marginBottom: 14 }}>Pantallas</h2>
      <ul className="muted" style={{ paddingLeft: 20 }}>
        <li>
          <code>/alta/[comercio]</code> — alta del cliente, es lo que abre el QR
          del mostrador
        </li>
        <li>
          <code>/t/[codigo]</code> — la tarjeta, con los botones para guardarla
        </li>
        <li>
          <code>/scan</code> — escáner para el empleado
        </li>
      </ul>
    </main>
  );
}
