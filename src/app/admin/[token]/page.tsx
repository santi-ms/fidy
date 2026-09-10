/**
 * El panel de agencia por la llave de emergencia.
 *
 *   /admin/{ADMIN_TOKEN}
 *
 * Era la única puerta y ahora es la de atrás. Queda por dos motivos concretos:
 *
 *   · Crear el primer acceso. Sin ella no habría forma de empezar, porque para
 *     entrar hace falta un usuario y para crear un usuario hay que entrar.
 *   · Volver a entrar el día que alguien se olvide la contraseña o se quede
 *     afuera, sin depender de que el otro socio esté disponible.
 *
 * El tablero que dibuja es exactamente el mismo que el de `/admin`: vive en
 * `tablero.tsx` para que no haya dos copias que se vayan separando.
 */

import { notFound } from "next/navigation";
import { tokenDeEmergenciaValido } from "@/lib/admin-auth";
import { Tablero } from "../tablero";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Panel de agencia",
  robots: { index: false, follow: false },
};

export default async function AdminPorToken({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  // Permite mirar la interfaz en un clon nuevo sin base de datos. Sólo en
  // desarrollo y sólo si se activa a propósito.
  const preview =
    process.env.NODE_ENV === "development" &&
    process.env.ADMIN_PREVIEW === "1" &&
    !process.env.DATABASE_URL;

  if (!preview && !tokenDeEmergenciaValido(token)) notFound();

  return <Tablero token={token} preview={preview} />;
}
