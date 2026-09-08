/**
 * Entrar al panel.
 *
 * Sin volanta con el nombre del comercio, a diferencia de las otras pantallas:
 * acá todavía no sabemos quién es el que está mirando, y poner un nombre antes
 * de que alguien pruebe una contraseña sería contarle a quien tenga el link de
 * quién es el local.
 */

import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { Nav, Footer } from "@/components/chrome";
import { EntrarForm } from "./entrar-form";

export const metadata: Metadata = {
  title: `Entrar al panel · ${brand.name}`,
  robots: { index: false, follow: false },
};

export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string }>;
}) {
  const { volver } = await searchParams;

  // Sólo se acepta una ruta interna. Sin esto, /panel/entrar?volver=https://…
  // sirve para armar un link que parece nuestro y termina en cualquier lado.
  const destino = volver && /^\/panel\/[A-Za-z0-9_-]+$/.test(volver) ? volver : null;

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
          Entrá a tu panel
        </h1>
        <p style={{ color: "var(--ink-2)", fontSize: 16, margin: "0 0 28px" }}>
          Con el mail y la contraseña que elegiste.
        </p>

        <EntrarForm destino={destino} />
      </main>
      <Footer />
    </>
  );
}
