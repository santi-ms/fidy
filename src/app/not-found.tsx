/**
 * La pantalla del 404.
 *
 * No es un caso raro: es el final de diecisiete `notFound()` puestos a
 * propósito, y varios caen justo en el mostrador. Un cartel cuyo código se
 * tipeó mal, un link de panel viejo, una tarjeta dada de baja, el slug de un
 * comercio que cambió de nombre. Hasta hoy, todos esos mostraban el 404 por
 * defecto de Next: fondo blanco, tipografía del sistema y la palabra
 * "not found" en inglés, delante de un cliente argentino parado en una caja.
 *
 * No dice "error 404". Quien llega acá no hizo nada mal y no le sirve un
 * número: le sirve saber si tiene que probar otra vez o pedir ayuda.
 */

import Link from "next/link";
import { publicEnv } from "@/lib/env";

export const metadata = {
  title: `No encontramos eso · ${publicEnv.brandName}`,
  robots: { index: false, follow: false },
};

export default function NoEncontrado() {
  return (
    <main className="container narrow" style={{ paddingTop: 60, paddingBottom: 80 }}>
      <div style={{ textAlign: "center", maxWidth: "44ch", margin: "0 auto" }}>
        <h1 style={{ fontSize: 28, lineHeight: 1.15, margin: "0 0 14px" }}>
          No encontramos esta página
        </h1>
        <p style={{ color: "var(--ink-2)", margin: "0 0 26px" }}>
          Puede ser un link viejo, o una dirección con una letra de más. Si lo
          escaneaste de un cartel en un mostrador, avisale a quien te atiende.
        </p>
        <Link className="btn" href="/">
          Ir al inicio
        </Link>
      </div>
    </main>
  );
}
