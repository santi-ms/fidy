/**
 * El panel de agencia, para quien entró con su mail y su contraseña.
 *
 * Reemplaza a `/admin/{ADMIN_TOKEN}` como la puerta de todos los días. Aquella
 * sigue existiendo para dos casos: crear el primer acceso cuando todavía no hay
 * ninguno, y volver a entrar el día que alguien se quede afuera.
 */

import { redirect } from "next/navigation";
import { usuarioConectado } from "@/lib/admin-auth";
import { Tablero } from "./tablero";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Panel de agencia",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const yo = await usuarioConectado();
  if (!yo) redirect("/admin/entrar");

  return <Tablero quien={yo.email} />;
}
