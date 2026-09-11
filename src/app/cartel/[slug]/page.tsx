/**
 * Cartel para el mostrador.
 *
 * Se abre, se imprime y se apoya al lado de la caja. Es la pieza que más define
 * cuánta gente se suma: si el cliente tiene que preguntar qué es, ya perdiste.
 * Por eso dice qué gana antes que cómo funciona.
 *
 * Tres formatos:
 *
 *   a6 (por defecto) — 148 x 105 mm apaisado, o sea 15 x 10 cm, para atril
 *     acrílico de mostrador. Es el tamaño que ocupa poco lugar al lado de la
 *     caja: el A5 vertical en un mostrador chico estorba, y lo que estorba el
 *     dueño lo termina guardando en un cajón. Ahí el programa se muere sin que
 *     nadie se entere.
 *   a5 — la hoja entera, para atriles más grandes.
 *   a4 — para pegar en la pared.
 *
 * El QR nunca baja de unos 30 mm impresos, que es el piso para que la cámara
 * enganche a la distancia de un brazo.
 */

import { notFound } from "next/navigation";
import { textoLegible } from "@/lib/colores";
import { getBusinessBySlug, getActiveProgram } from "@/lib/db";
import { urlLogo } from "@/lib/logo";
import { PrintButton, type Formato } from "./print-button";

export const dynamic = "force-dynamic";

export default async function CartelPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ size?: string }>;
}) {
  const { slug } = await params;
  const { size } = await searchParams;

  const formato: Formato = size === "a4" ? "a4" : size === "a5" ? "a5" : "a6";

  const business = await getBusinessBySlug(slug);
  if (!business) notFound();

  const program = await getActiveProgram(business.id);

  /*
   * El logo sale de urlLogo() y no de `business.logo_url`.
   *
   * Cuando el comercio sube su logo desde el panel, se guarda en `logo_blob` y
   * se sirve por /api/logo. La columna `logo_url` sólo se llena si alguien pasó
   * una dirección externa al crear el comercio, cosa que el panel de agencia no
   * ofrece: leyéndola directo, el logo de TODOS los comercios era null y acá no
   * aparecía nunca, aunque en el panel y en la tarjeta de Google se viera bien.
   */
  const logo = urlLogo(business, "master");

  const headline =
    program?.type === "stamps" && program.stamps_required
      ? `Juntá ${program.stamps_required} sellos`
      : "Sumá beneficios";

  const subline =
    program?.type === "stamps"
      ? `y llevate ${program.reward_text ?? "tu premio"}`
      : (program?.description ?? "en cada visita");

  const bg = business.brand_color || "#111111";
  // Calculado, no leído: el cartel impreso tiene que usar el mismo criterio
  // que la tarjeta, o el local termina con dos identidades distintas.
  const fg = textoLegible(bg);

  /* --- Medidas por formato ------------------------------------------------ */

  const esA6 = formato === "a6";
  const esA4 = formato === "a4";

  const e = esA4
    ? { logo: 110, marca: 34, titulo: 52, bajada: 28, qr: 260, pie: 24, nota: 18, aire: 28 }
    : esA6
      ? { logo: 44, marca: 20, titulo: 26, bajada: 15, qr: 132, pie: 14, nota: 11, aire: 10 }
      : { logo: 76, marca: 24, titulo: 34, bajada: 19, qr: 175, pie: 17, nota: 13, aire: 18 };

  /* El texto y el QR van separados: en apaisado se acomodan en fila y en
     vertical se apilan, sin duplicar el contenido. */
  const bloqueTexto = (
    <div className="texto">
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logo}
          alt=""
          style={{
            width: e.logo,
            height: e.logo,
            objectFit: "contain",
            marginBottom: e.aire,
          }}
        />
      ) : (
        <div
          style={{
            fontSize: e.marca,
            fontWeight: 800,
            letterSpacing: "-0.02em",
            marginBottom: e.aire,
          }}
        >
          {business.name}
        </div>
      )}

      <div
        style={{
          fontSize: e.titulo,
          fontWeight: 800,
          lineHeight: 1.05,
          letterSpacing: "-0.03em",
          marginBottom: 4,
          textWrap: "balance",
        }}
      >
        {headline}
      </div>
      <div style={{ fontSize: e.bajada, opacity: 0.85, textWrap: "balance" }}>
        {subline}
      </div>
    </div>
  );

  const bloqueQr = (
    <div className="qr">
      <div
        style={{
          background: "#fff",
          padding: esA4 ? 18 : esA6 ? 10 : 12,
          borderRadius: esA4 ? 20 : esA6 ? 12 : 14,
          lineHeight: 0,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/qr/${business.slug}?size=1200`}
          alt={`Código QR para sumarte a ${business.name}`}
          style={{ width: e.qr, height: e.qr, display: "block" }}
        />
      </div>

      <div style={{ fontSize: e.pie, fontWeight: 600, marginTop: 8 }}>
        Escaneá con la cámara
      </div>
      <div style={{ fontSize: e.nota, opacity: 0.75, marginTop: 2 }}>
        Es gratis, no hay que instalar nada
      </div>
    </div>
  );

  return (
    <>
      <style>{`
        /* El de mostrador se declara en milímetros y no como "A6": un atril
           de 15 x 10 no es A6. A6 son 148 x 105 mm, o sea cinco milímetros más
           alto que la ranura, y la hoja no entra. Ver la nota del pie. */
        @page { size: ${esA4 ? "A4 portrait" : esA6 ? "150mm 100mm" : "A5 portrait"}; margin: 0; }
        @media print {
          .no-print { display: none !important; }
          body { background: #fff !important; }
          .sheet { box-shadow: none !important; margin: 0 !important; }
        }
        .sheet {
          width: ${esA4 ? "210mm" : esA6 ? "150mm" : "148mm"};
          height: ${esA4 ? "297mm" : esA6 ? "100mm" : "210mm"};
          margin: 0 auto;
          background: ${bg};
          color: ${fg};
          box-shadow: 0 8px 40px rgba(0,0,0,.18);
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .cara {
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          padding: ${esA4 ? "18mm" : "12mm"};
        }
        .cara .texto { display: flex; flex-direction: column; align-items: center; }
        .cara .qr { display: flex; flex-direction: column; align-items: center; }
        /* Apaisado: el texto a la izquierda y el QR a la derecha. Apilado no
           entra en 105 mm de alto sin achicar el QR por debajo del piso de
           lectura. */
        .cara-a6 {
          flex-direction: row;
          gap: 6mm;
          text-align: left;
          justify-content: space-between;
          padding: 7mm;
        }
        .cara-a6 .texto { align-items: flex-start; min-width: 0; }
        .cara-a6 .qr { flex: none; text-align: center; }
      `}</style>

      <div className="no-print" style={{ padding: "20px 20px 0", textAlign: "center" }}>
        <PrintButton slug={business.slug} formato={formato} />
      </div>

      <div className="sheet">
        <div className={`cara${esA6 ? " cara-a6" : ""}`}>
          {bloqueTexto}
          {bloqueQr}
        </div>
      </div>

      {esA6 && (
        <p
          className="no-print"
          style={{
            textAlign: "center",
            maxWidth: 480,
            margin: "20px auto 40px",
            color: "var(--ink-2)",
            fontSize: 14,
          }}
        >
          150 × 100 mm exactos, la medida del atril de mostrador. Al imprimir
          elegí <b>tamaño real</b> o <b>100 %</b>: si dejás &ldquo;ajustar a la
          página&rdquo; el QR sale más chico y hay cámaras que dejan de leerlo.
          Pedí papel de 250 o 300 gramos: en papel de resma se dobla adentro
          del acrílico.
        </p>
      )}
    </>
  );
}
