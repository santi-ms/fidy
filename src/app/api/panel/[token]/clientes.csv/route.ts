/**
 * Exportar los clientes del comercio.
 *
 *   GET /api/panel/{panel_token}/clientes.csv
 *
 * La portada promete esto en cinco lugares —"los datos son tuyos", "te los
 * llevás en una planilla el mismo día"— y hasta hoy no existía. Un producto que
 * promete portabilidad y no la implementa es peor que uno que no la promete.
 *
 * Autenticación: el mismo panel_token que abre el panel. No hay usuarios ni
 * contraseñas en este sistema a propósito; el token ES la llave, y quien lo
 * tiene ya ve estos mismos datos en pantalla.
 *
 * DECISIONES DE FORMATO, que parecen quisquillosas y no lo son. Esto lo va a
 * abrir un comerciante con Excel en español, y si sale mal no lo abre de nuevo:
 *
 *   · Separador `;` y no coma. Excel en configuración regional española espera
 *     punto y coma; con comas mete todo en una sola columna.
 *   · BOM UTF-8 al principio. Sin eso, Excel lee el archivo como ANSI y
 *     "Martínez" aparece como "MartÃ­nez".
 *   · Decimales con coma, que es como se escriben acá y como Excel los espera
 *     con esa configuración regional.
 *   · Fin de línea CRLF, que es lo que dice el RFC del formato CSV y lo que no
 *     rompe en Windows.
 *   · Los teléfonos van con comilla simple adelante para que Excel no se los
 *     coma como número y les borre el "+54".
 */

import { getBusinessByPanelToken } from "@/lib/db";
import { exportarClientes, type FilaExport } from "@/lib/db-panel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COLUMNAS: Array<[string, (f: FilaExport) => string]> = [
  ["Nombre", (f) => f.nombre],
  // La comilla simple es la forma que entiende Excel de "esto es texto": sin
  // ella convierte +5493756600000 en notación científica.
  ["Teléfono", (f) => (f.telefono ? `'${f.telefono}` : "")],
  ["Cumpleaños", (f) => fecha(f.cumpleanos)],
  ["Código de tarjeta", (f) => f.serial],
  ["Sellos", (f) => String(f.sellos)],
  ["Puntos", (f) => numero(f.puntos)],
  ["Saldo", (f) => numero(f.saldo)],
  ["Nivel", (f) => f.nivel ?? ""],
  ["Premios entregados", (f) => String(f.premios)],
  ["Visitas", (f) => String(f.visitas)],
  ["Total gastado", (f) => numero(f.gastado)],
  ["Se sumó", (f) => fecha(f.alta)],
  ["Última visita", (f) => fecha(f.ultima_visita)],
];

/** dd/mm/aaaa, que es como se lee una fecha acá. */
function fecha(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(d);
}

function numero(n: number): string {
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100).replace(".", ",") : "0";
}

/** Comillas sólo cuando hacen falta, y las de adentro se duplican. */
function celda(v: string): string {
  return /[";\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const business = await getBusinessByPanelToken(token);
  if (!business) {
    return new Response("No encontrado", { status: 404 });
  }

  const filas = await exportarClientes(business.id);

  const lineas = [
    COLUMNAS.map(([nombre]) => celda(nombre)).join(";"),
    ...filas.map((f) => COLUMNAS.map(([, valor]) => celda(valor(f))).join(";")),
  ];

  // ﻿: el BOM. Es lo único que separa "Martínez" de "MartÃ­nez".
  const csv = "﻿" + lineas.join("\r\n") + "\r\n";

  const hoy = new Date().toISOString().slice(0, 10);
  const archivo = `clientes-${business.slug}-${hoy}.csv`;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${archivo}"`,
      // Son datos personales de los clientes del comercio: no se cachean en
      // ningún lado del camino.
      "Cache-Control": "no-store, private",
    },
  });
}
