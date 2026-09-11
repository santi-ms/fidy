/**
 * Términos del servicio.
 *
 * Google los pide junto con la política de privacidad para aprobar el perfil
 * de negocio. Es un texto base, redactado sobre lo que el sistema realmente
 * hace; conviene que lo revise un abogado antes de firmar con un cliente
 * grande o de vender a cadenas.
 */

import type { Metadata } from "next";
import { brand, pesos, priceMonthly, priceYearly } from "@/lib/brand";
import { Nav, Footer } from "@/components/chrome";

export const metadata: Metadata = {
  title: "Términos del servicio",
  description: "Condiciones de uso del servicio de fidelización.",
};

export default function Terminos() {
  /*
   * Los mismos números y las mismas palabras que la boleta, la página de
   * precios y el soporte: "IVA incluido". Este texto decía "más IVA" sobre la
   * misma cifra, y el comercio que lo abría antes de firmar —justo el del
   * anual, porque la boleta lo manda acá— se encontraba con dos precios
   * distintos para lo mismo, un 21% de diferencia, y una razón para no firmar.
   */
  const mensual = pesos(priceMonthly());
  const anual = pesos(priceYearly());
  const anualDeUnaVez = pesos(priceYearly() * 12);

  return (
    <>
      <Nav />

      <main className="section">
        <div className="container narrow-mid legal">
          <span className="eyebrow">Legal</span>
          <h1>Términos del servicio</h1>
          <p className="muted">Última actualización: septiembre de 2026.</p>

          <h2>Qué es este servicio</h2>
          <p>
            {brand.legalName || brand.name} provee a comercios una plataforma
            para armar y administrar programas de fidelidad. Los clientes del
            comercio guardan una tarjeta digital en la billetera de su celular,
            suman sellos o puntos, y reciben avisos.
          </p>

          <h2>Quién puede contratarlo</h2>
          <p>
            Comercios y personas mayores de dieciocho años con capacidad para
            contratar. Al contratar declarás que los datos que aportás son
            verdaderos y que estás facultado para obligar al comercio.
          </p>

          <h2>Qué ponemos nosotros</h2>
          <ul>
            <li>La plataforma funcionando y accesible por internet</li>
            <li>La emisión de tarjetas en Google Wallet y Apple Wallet</li>
            <li>El panel de administración y el material para el mostrador</li>
            <li>Soporte por los canales publicados, en días hábiles</li>
          </ul>
          <p>
            Hacemos lo razonable para que el servicio esté disponible de forma
            continua, pero no garantizamos que nunca se interrumpa. Puede haber
            cortes por mantenimiento, por fallas de nuestros proveedores o por
            causas ajenas a nosotros.
          </p>

          <h2>Qué pone el comercio</h2>
          <ul>
            <li>Definir las reglas de su programa y cumplirlas con sus clientes</li>
            <li>Entregar los premios que ofrece</li>
            <li>Usar los datos de sus clientes conforme a la Ley 25.326</li>
            <li>Cuidar los accesos: el link del panel es personal e intransferible</li>
            <li>No usar la plataforma para fines ilícitos ni para enviar mensajes no solicitados ajenos a su programa</li>
          </ul>
          <p>
            El comercio es el único responsable frente a sus clientes por los
            premios prometidos y por las condiciones de su programa. Nosotros
            proveemos la herramienta, no somos parte de esa relación.
          </p>

          <h2>Precio y facturación</h2>
          <p>
            El servicio se cobra por abono y por local. Los precios publicados
            son en pesos argentinos y ya incluyen el IVA.
          </p>
          <ul>
            <li>
              Abono mensual: {mensual} por mes, IVA incluido. Se factura por
              adelantado, mes a mes.
            </li>
            <li>
              Abono anual: {anualDeUnaVez} por doce meses, IVA incluido, que
              equivalen a {anual} por mes. Se paga de una vez, y ese precio queda
              congelado durante los doce meses.
            </li>
          </ul>
          <p>
            El precio del abono mensual puede actualizarse hasta una vez por
            semestre, avisando con sesenta días de anticipación.
          </p>
          <p>
            Si el pago se atrasa más de diez días, podemos suspender el servicio
            hasta regularizarlo. Las tarjetas ya emitidas dejan de actualizarse
            mientras dure la suspensión.
          </p>

          <h2>Baja</h2>
          <p>
            No hay permanencia mínima. El comercio puede dar de baja el servicio
            cuando quiera, avisando por los canales de contacto.
          </p>
          <p>
            En el abono mensual, la baja rige al final del mes ya facturado y
            no se devuelve la parte de ese mes que no se usó. En el abono anual,
            el año pagado se cumple: el servicio sigue hasta el final de los
            doce meses y no se devuelven los meses que falten.
          </p>
          <p>
            Antes de eliminar nada, entregamos al comercio la base de datos de
            sus clientes. Los datos se conservan noventa días desde la baja y
            después se eliminan de forma definitiva.
          </p>

          <h2>Los datos son del comercio</h2>
          <p>
            La base de clientes de cada programa pertenece al comercio. Podemos
            tratarla únicamente para prestar el servicio. No la vendemos, no la
            cedemos y no la usamos para otros fines. El detalle está en la{" "}
            <a href="/privacidad">política de privacidad</a>.
          </p>

          <h2>Límite de responsabilidad</h2>
          <p>
            Nuestra responsabilidad total frente al comercio, por cualquier
            concepto, está limitada al importe abonado en los últimos tres meses
            de servicio. No respondemos por lucro cesante ni por daños
            indirectos.
          </p>
          <p>
            No respondemos por interrupciones causadas por Google, Apple o los
            proveedores de conectividad, ni por cambios que esas empresas
            introduzcan en sus billeteras.
          </p>

          <h2>Cambios en estos términos</h2>
          <p>
            Podemos modificarlos avisando con treinta días de anticipación. Si
            no estás de acuerdo, podés dar de baja el servicio sin costo antes
            de que entren en vigencia.
          </p>

          <h2>Ley aplicable</h2>
          <p>
            Estos términos se rigen por las leyes de la República Argentina.
            Para cualquier controversia se someten a los tribunales ordinarios
            competentes, sin perjuicio de los derechos que la normativa de
            defensa del consumidor reconozca a quien corresponda.
          </p>

          <h2>Contacto</h2>
          <p>
            {brand.email && (
              <>
                Correo: <a href={`mailto:${brand.email}`}>{brand.email}</a>
                <br />
              </>
            )}
            {brand.phone && (
              <>
                Teléfono: <a href={`tel:${brand.phone}`}>{brand.phone}</a>
                <br />
              </>
            )}
            {brand.legalName || brand.name} · {brand.location}
          </p>
        </div>
      </main>

      <Footer />
    </>
  );
}
