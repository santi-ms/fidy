/**
 * Me olvidé la contraseña.
 *
 * Si todavía no hay servicio de mails configurado, esta pantalla no finge. En
 * vez de un "te mandamos un mail" que no salió, manda a escribir por WhatsApp,
 * que es por donde el comercio se comunica igual. Un dueño esperando un mail
 * que nunca va a llegar es peor que uno al que le dijeron la verdad.
 */

import type { Metadata } from "next";
import { brand, waLink } from "@/lib/brand";
import { hayMail } from "@/lib/mail";
import { Nav, Footer } from "@/components/chrome";
import { OlvideForm } from "./olvide-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Recuperar la contraseña · ${brand.name}`,
  robots: { index: false, follow: false },
};

export default function OlvidePage() {
  const porMail = hayMail();

  return (
    <>
      <Nav />
      <main className="container" style={{ maxWidth: 420, padding: "48px 20px 80px" }}>
        <h1
          style={{
            fontSize: "clamp(26px, 5vw, 34px)",
            lineHeight: 1.15,
            letterSpacing: "-0.02em",
            margin: "0 0 8px",
          }}
        >
          Recuperar la contraseña
        </h1>

        {porMail ? (
          <>
            <p style={{ color: "var(--ink-2)", fontSize: 16, margin: "0 0 28px" }}>
              Poné el mail con el que entrás y te mandamos un link para elegir
              una nueva. Vale por dos horas.
            </p>
            <OlvideForm />
          </>
        ) : (
          <>
            <p style={{ color: "var(--ink-2)", fontSize: 16, margin: "0 0 20px" }}>
              Todavía no tenemos el envío de mails andando, así que esto lo
              resolvemos a mano y es igual de rápido: escribinos por WhatsApp
              desde el número de tu local y te dejamos entrar de nuevo.
            </p>
            <a
              className="btn btn-accent"
              href={waLink("Hola! Me olvidé la contraseña del panel de mi local.")}
              target="_blank"
              rel="noopener noreferrer"
            >
              Escribinos por WhatsApp
            </a>
          </>
        )}

        <p className="small muted" style={{ marginTop: 24 }}>
          <a href="/panel/entrar">Volver a entrar</a>
        </p>
      </main>
      <Footer />
    </>
  );
}
