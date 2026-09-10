/**
 * La puerta del panel de agencia.
 *
 * Antes la puerta era saber una dirección con un código largo adentro. Eso
 * significaba que la llave quedaba en el historial del navegador y en cualquier
 * captura de pantalla, que era la misma para los dos socios, y que rotarla los
 * dejaba afuera a los dos.
 */

import { redirect } from "next/navigation";
import { usuarioConectado } from "@/lib/admin-auth";
import { publicEnv } from "@/lib/env";
import { EntrarForm } from "./entrar-form";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Entrar · Panel de agencia",
  robots: { index: false, follow: false },
};

export default async function EntrarPage() {
  // Quien ya entró no tiene por qué volver a ver esta pantalla.
  if (await usuarioConectado()) redirect("/admin");

  return (
    <main className="container narrow" style={{ paddingTop: 60, paddingBottom: 80 }}>
      <div style={{ maxWidth: 380, margin: "0 auto" }}>
        <h1 style={{ fontSize: 26, margin: "0 0 6px" }}>Panel de {publicEnv.brandName}</h1>
        <p className="muted" style={{ margin: "0 0 26px" }}>
          Entrá con tu mail y tu contraseña.
        </p>

        <EntrarForm />

        <p className="small muted" style={{ marginTop: 26, maxWidth: "40ch" }}>
          ¿Te olvidaste la contraseña? Pedísela al otro socio: desde el panel te
          la puede volver a poner en un minuto.
        </p>
      </div>
    </main>
  );
}
