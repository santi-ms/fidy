/**
 * Elegir una contraseña nueva, desde el link del mail.
 */

import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { comercioDeReset } from "@/lib/panel-auth";
import { Nav, Footer } from "@/components/chrome";
import { NuevaClaveForm } from "./nueva-clave-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Nueva contraseña · ${brand.name}`,
  robots: { index: false, follow: false },
};

export default async function NuevaClavePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const comercio = await comercioDeReset(token);

  return (
    <>
      <Nav />
      <main className="container" style={{ maxWidth: 420, padding: "48px 20px 80px" }}>
        {comercio ? (
          <>
            <p className="volanta">{comercio.name}</p>
            <h1
              style={{
                fontSize: "clamp(26px, 5vw, 34px)",
                lineHeight: 1.15,
                letterSpacing: "-0.02em",
                margin: "0 0 8px",
              }}
            >
              Elegí una contraseña nueva
            </h1>
            <p style={{ color: "var(--ink-2)", fontSize: 16, margin: "0 0 28px" }}>
              Al guardarla se cierran todas las sesiones abiertas, incluida la
              de cualquier otro dispositivo donde hayas entrado.
            </p>
            <NuevaClaveForm token={token} />
          </>
        ) : (
          <>
            <h1
              style={{
                fontSize: "clamp(24px, 5vw, 30px)",
                lineHeight: 1.15,
                margin: "0 0 12px",
              }}
            >
              Ese link ya no sirve
            </h1>
            <p style={{ color: "var(--ink-2)", fontSize: 16, margin: "0 0 24px" }}>
              Los links de recuperación valen dos horas y se usan una sola vez.
              Pedí uno nuevo y listo.
            </p>
            <a className="btn btn-accent" href="/panel/olvide">
              Pedir otro link
            </a>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
