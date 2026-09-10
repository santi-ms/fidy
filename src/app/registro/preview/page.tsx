import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RegistroForm } from "../registro-form";

export const metadata: Metadata = { title: "Vista previa local del registro · Fidy", robots: { index: false, follow: false } };

export default function PreviewRegistro() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <main className="container" style={{ maxWidth: 1040, padding: "40px 20px" }}>
    <p className="volanta">Sólo en desarrollo · sin altas ni envíos</p>
    <h1 style={{ marginBottom: 32 }}>Probá cómo quedaría tu tarjeta.</h1>
    <RegistroForm waBase="/#contacto" soloVistaPrevia />
  </main>;
}
