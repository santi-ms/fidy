/**
 * Alta del cliente.
 *
 * Es la pantalla que ve alguien parado en el mostrador después de escanear el
 * QR, probablemente con el mozo esperando. Cada campo que agregues acá baja la
 * conversión, así que son tres: nombre, celular y consentimiento. El cumpleaños
 * es opcional porque habilita una de las campañas que más funcionan, pero se
 * puede saltear.
 */

import { notFound } from "next/navigation";
import { textoLegible } from "@/lib/colores";
import { getBusinessBySlug, getActiveProgram, countActiveCards } from "@/lib/db";
import { urlLogo } from "@/lib/logo";
import { topeDe } from "@/lib/plans";
import { EnrollForm } from "./enroll-form";
import { CupoLleno } from "./cupo-lleno";

export const dynamic = "force-dynamic";

export default async function AltaPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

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

  /*
   * ¿Le queda lugar a este comercio?
   *
   * Se pregunta ACÁ, antes de dibujar el formulario, y no cuando se aprieta
   * enviar. El alta la hace alguien parado en el mostrador con el mozo
   * esperando: llenar cuatro campos para que recién entonces le digan que no
   * entra es la peor forma de descubrir que había un límite.
   *
   * Es una consulta de más en la página más caliente del sistema, y vale la
   * pena: sin tope la respuesta es null y no se consulta nada.
   */
  const tope = topeDe(business.plan);
  const lleno = tope !== null && (await countActiveCards(business.id)) >= tope;

  const promise =
    program?.type === "stamps" && program.stamps_required
      ? `Juntá ${program.stamps_required} sellos y llevate ${program.reward_text ?? "tu premio"}.`
      : (program?.description ?? "Sumá beneficios en cada visita.");

  return (
    <main className="container narrow" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <header style={{ textAlign: "center", marginBottom: 28 }}>
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt={business.name}
            width={72}
            height={72}
            style={{
              width: 72,
              height: 72,
              objectFit: "contain",
              borderRadius: 16,
              background: business.brand_color,
              marginBottom: 14,
            }}
          />
        ) : (
          <div
            aria-hidden
            style={{
              width: 72,
              height: 72,
              borderRadius: 16,
              background: business.brand_color,
              color: textoLegible(business.brand_color),
              display: "grid",
              placeItems: "center",
              fontSize: 32,
              fontWeight: 700,
              margin: "0 auto 14px",
            }}
          >
            {business.name[0]?.toUpperCase()}
          </div>
        )}

        <h1 style={{ marginBottom: 8 }}>{business.name}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {promise}
        </p>
      </header>

      {program ? (
        lleno ? (
          <CupoLleno negocio={business.name}>
            <EnrollForm slug={business.slug} programId={program.id} />
          </CupoLleno>
        ) : (
          <EnrollForm slug={business.slug} programId={program.id} />
        )
      ) : (
        <div className="card" style={{ padding: 24, textAlign: "center" }}>
          <p style={{ margin: 0 }}>
            Este comercio todavía está configurando su programa. Volvé en un rato.
          </p>
        </div>
      )}

      <p
        className="small muted"
        style={{ textAlign: "center", marginTop: 28, lineHeight: 1.5 }}
      >
        Tu tarjeta se guarda en la billetera de tu celular. No hay que instalar
        ninguna aplicación.
      </p>
    </main>
  );
}
