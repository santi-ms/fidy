/**
 * Alta autoservicio: el dueño se carga solo.
 *
 * Está desplegada pero apagada. Mientras `NEXT_PUBLIC_AUTOSERVICIO` no valga
 * "1", esta página devuelve 404 y no hay ningún link que lleve acá: cada alta
 * crea una clase en Google Wallet que no se puede borrar nunca, y la cuenta
 * está bajo revisión de acceso de publicación. Se prende el día que Google
 * conteste. Ver `src/lib/env.ts`.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brand, waBase } from "@/lib/brand";
import { autoservicioActivo } from "@/lib/env";
import { TOPE_FREE } from "@/lib/plans";
import { Nav, Footer } from "@/components/chrome";
import { RegistroForm } from "./registro-form";

export const metadata: Metadata = {
  title: `Cargá tu local · ${brand.name}`,
  description:
    "Creá tu programa de fidelidad en dos minutos. Gratis hasta 10 clientes, sin tarjeta de crédito.",
};

export default function RegistroPage() {
  if (!autoservicioActivo()) notFound();

  return (
    <>
      <Nav />
      <main className="container" style={{ maxWidth: 1040, padding: "40px 20px 72px" }}>
        <p className="volanta">Empezá solo, ahora</p>
        <h1 style={{ fontSize: "clamp(30px, 6vw, 42px)", lineHeight: 1.12, letterSpacing: "-0.03em", margin: "0 0 12px", textWrap: "balance" }}>
          Cargá tu local y tenelo andando en dos minutos
        </h1>
        <p style={{ color: "var(--ink-2)", fontSize: 17, margin: "0 0 32px", maxWidth: "46ch" }}>
          Al terminar te quedan tres links: el panel para mirar tus clientes, el
          cartel para imprimir y poner en la caja, y el que se llevan tus
          clientes para hacerse la tarjeta. Gratis hasta {TOPE_FREE} clientes.
        </p>

        <RegistroForm waBase={waBase()} />
      </main>
      <Footer />
    </>
  );
}
