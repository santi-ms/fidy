/**
 * Política de privacidad.
 *
 * Obligatoria por dos motivos. Google la mira antes de aprobar el perfil de
 * negocio, y la Ley 25.326 exige informar al titular de los datos qué se hace
 * con ellos y cómo ejercer sus derechos.
 *
 * Es un texto base, honesto y ajustado a lo que el sistema hace de verdad. No
 * reemplaza la revisión de un abogado antes de firmar con clientes grandes.
 */

import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { Nav, Footer } from "@/components/chrome";

export const metadata: Metadata = {
  title: "Política de privacidad",
  description:
    "Qué datos recolectamos, para qué los usamos y cómo podés pedir que los borremos.",
};

export default function Privacidad() {
  return (
    <>
      <Nav />

      <main className="section">
        <div className="container narrow-mid legal">
          <span className="eyebrow">Legal</span>
          <h1>Política de privacidad</h1>
          <p className="muted">Última actualización: septiembre de 2026.</p>

          <h2>Quiénes somos</h2>
          <p>
            {brand.legalName || brand.name} presta un servicio de programas de
            fidelidad para comercios. Este documento explica qué datos
            personales tratamos, con qué finalidad, y qué derechos tenés sobre
            ellos.
          </p>

          <h2>Dos roles distintos</h2>
          <p>
            Conviene distinguirlos, porque cambian quién responde por tus datos.
          </p>
          <ul>
            <li>
              <strong>El comercio es el responsable</strong> de la base de
              clientes de su programa. Es quien decide para qué la usa.
            </li>
            <li>
              <strong>Nosotros somos el encargado del tratamiento.</strong>{" "}
              Guardamos y procesamos esos datos por cuenta del comercio, según
              sus instrucciones, y no los usamos para nada más.
            </li>
          </ul>

          <h2>Qué datos recolectamos</h2>
          <p>De los clientes de los comercios, al registrarse en un programa:</p>
          <ul>
            <li>Nombre</li>
            <li>Número de celular</li>
            <li>Fecha de cumpleaños, si la carga y de forma opcional</li>
            <li>
              Historial de visitas y consumos en ese comercio: cuántas veces
              fue, cuántos sellos o puntos tiene y qué premios canjeó
            </li>
            <li>
              Fecha, hora y dirección IP del momento en que aceptó los términos
            </li>
          </ul>
          <p>
            No pedimos ni guardamos datos de tarjetas de crédito, documentos de
            identidad ni domicilios.
          </p>

          <h2>Para qué los usamos</h2>
          <ul>
            <li>Emitir la tarjeta y mantener actualizado su saldo de sellos o puntos</li>
            <li>
              Enviar avisos a la billetera del celular sobre el estado de la
              tarjeta y las promociones del comercio
            </li>
            <li>
              Mostrarle al comercio estadísticas de su programa: quiénes vuelven,
              con qué frecuencia y quiénes dejaron de venir
            </li>
          </ul>
          <p>
            No vendemos datos personales, ni los cedemos a terceros con fines
            publicitarios, ni los cruzamos entre comercios distintos. Un
            comercio ve únicamente los clientes de su propio programa.
          </p>

          <h2>Con quién los compartimos</h2>
          <p>
            Solo con los proveedores necesarios para que el servicio funcione:
          </p>
          <ul>
            <li>
              <strong>Google</strong> y <strong>Apple</strong>, para emitir la
              tarjeta en la billetera del celular. Reciben el nombre y el estado
              de la tarjeta, que es lo que se muestra en ella.
            </li>
            <li>
              <strong>Los proveedores de alojamiento</strong> donde corren el
              sitio y la base de datos.
            </li>
          </ul>
          <p>
            Los servidores están fuera de la Argentina. Al registrarte prestás
            tu consentimiento para esa transferencia internacional, en los
            términos del artículo 12 de la Ley 25.326.
          </p>

          <h2>Cuánto tiempo los guardamos</h2>
          <p>
            Mientras el comercio mantenga activo su programa y vos no pidas la
            baja. Si el comercio deja de usar el servicio, sus datos se eliminan
            a los noventa días.
          </p>

          <h2>Tus derechos</h2>
          <p>
            La Ley 25.326 te da derecho a acceder a tus datos, a rectificarlos
            si están mal, a actualizarlos y a pedir que los eliminemos. Para
            ejercerlos escribinos
            {brand.email ? (
              <>
                {" "}
                a <a href={`mailto:${brand.email}`}>{brand.email}</a>
              </>
            ) : (
              " por los canales de contacto del sitio"
            )}
            . Respondemos dentro de los diez días corridos.
          </p>
          <p>
            También podés borrar la tarjeta desde la billetera de tu celular en
            cualquier momento. Eso corta los avisos de inmediato.
          </p>
          <p className="muted small">
            La Agencia de Acceso a la Información Pública, en su carácter de
            autoridad de control de la Ley 25.326, atiende las denuncias por
            incumplimiento de las normas sobre protección de datos personales.
          </p>

          <h2>Seguridad</h2>
          <p>
            Las comunicaciones viajan cifradas. El acceso a la base está
            restringido y las credenciales se guardan cifradas. Cada movimiento
            queda registrado con su autor, fecha y hora.
          </p>

          <h2>Cambios</h2>
          <p>
            Si modificamos esta política, actualizamos la fecha del encabezado.
            Si el cambio es de fondo, avisamos a los comercios por los canales
            habituales.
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
