/**
 * Prospectos: a quién salir a vender, y quién ya lo contactó.
 *
 * Es una pantalla del panel de agencia y no una página suelta porque son dos
 * personas vendiendo a la vez: el estado de cada contacto tiene que ser uno
 * solo, en la base, y no uno por navegador. La sesión de agencia ya existe,
 * así que entra quien puede entrar al resto del panel.
 *
 * La lista entera viaja al navegador de una vez —unos dos mil nombres, cientos
 * de KB— y se filtra ahí. Es lo que hace que buscar y filtrar sea instantáneo
 * en un mostrador con mala señal, que es donde se usa.
 */

import { redirect } from "next/navigation";
import Link from "next/link";
import { usuarioConectado } from "@/lib/admin-auth";
import { listarProspectos } from "@/lib/prospectos";
import { publicEnv } from "@/lib/env";
import { Prospectos } from "./prospectos";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Prospectos · Panel de agencia",
  robots: { index: false, follow: false },
};

export default async function ProspectosPage() {
  const yo = await usuarioConectado();
  if (!yo) redirect("/admin/entrar");

  const lista = await listarProspectos();

  return (
    <main className="admin">
      <div className="container">
        <header className="admin-head">
          <div>
            <p className="small muted" style={{ margin: "0 0 4px" }}>
              <Link href="/admin">← Tus comercios</Link>
            </p>
            <h1>Prospectos</h1>
            <p className="muted">
              {lista.length} en total · {lista.filter((p) => p.estado === "nuevo").length} sin
              contactar
            </p>
          </div>
          <p className="small muted" style={{ margin: 0, textAlign: "right" }}>
            {yo.nombre || yo.email}
          </p>
        </header>

        <Prospectos
          inicial={lista}
          quien={yo.nombre || yo.email}
          sitio={publicEnv.siteUrl}
        />
      </div>
    </main>
  );
}
