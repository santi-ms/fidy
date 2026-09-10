import Image from "next/image";
import Link from "next/link";
import scan from "../../public/capturas/escaneo.png";
import clientes from "../../public/capturas/panel-yendose.png";
import s from "./marketing.module.css";

export function MostradorHero() {
  return (
    <a className={s.employeeLink} href="/#como-funciona" aria-label="Ver cómo el empleado registra una compra">
      <figure className={s.employee}>
        <p>VOS · EN EL MOSTRADOR</p>
        <Image src={scan} alt="Pantalla real para sumar un sello con el código del cliente" sizes="190px" />
        <small>Escaneás su tarjeta y registrás la compra.</small>
      </figure>
    </a>
  );
}

export function DespuesDeLaVisita() {
  return (
    <section className={`${s.section} ${s.loop}`} id="tu-panel" aria-labelledby="panel-titulo">
      <div className="container">
        <div className={s.heading}>
          <span className={s.eyebrow}>La tarjeta es el comienzo</span>
          <h2 id="panel-titulo">Mirá lo que pasa después de la primera visita.</h2>
          <p>No se trata sólo de juntar sellos. Se trata de conocer a quien vuelve y tener cómo invitarlo otra vez.</p>
        </div>
        <div className={s.loopGrid}>
          <ol className={s.loopSteps}>
            <li><h3>Sabés quién dejó de venir.</h3><p>El panel reúne las visitas de tus clientes y destaca a quienes hace tiempo no ves.</p></li>
            <li><h3>Tenés cómo volver a hablarle.</h3><p>Abrís su WhatsApp desde el panel. También podés activar campañas de cumpleaños, inactividad o cercanía al premio.</p></li>
            <li><h3>Cuando vuelve, queda registrado.</h3><p>Tu equipo carga la compra. Vos podés revisar la actividad, los premios y quién atendió.</p></li>
          </ol>
          <figure className={s.screen}>
            <div className={s.screenTop}><span>Fidy / Tus clientes</span><span>Vista de ejemplo</span></div>
            <div className={s.screenCrop}><Image src={clientes} alt="Listado de clientes con sus visitas, días sin venir y acceso a WhatsApp" sizes="(max-width: 700px) 90vw, 520px" /></div>
            <figcaption>Captura del producto con datos de demostración. Los botones se usan desde tu panel.</figcaption>
          </figure>
        </div>
        <div className={s.loopNote}><p>Vos elegís qué campañas activar. No es un envío automático de WhatsApp.</p><Link href="/soporte#tutoriales">Ver cómo se usa el panel →</Link></div>
      </div>
    </section>
  );
}

export function ComparacionPortada() {
  return (
    <section className={s.section} aria-labelledby="comparar-titulo">
      <div className="container">
        <div className={s.compareStrip}>
          <div><span className={s.eyebrow}>Del cartón al celular</span><h2 id="comparar-titulo">La misma idea de siempre. Con mucho más para tu negocio.</h2><p>Premiar al que vuelve no es nuevo. Poder ver qué está pasando, sí cambia las cosas.</p><Link className={s.textLink} href="/comparar">Comparar las opciones <span aria-hidden="true">→</span></Link></div>
          <ul className={s.compareList}>
            <li><b>En vez de una tarjeta que se pierde</b>Una tarjeta digital que el cliente puede volver a abrir.</li>
            <li><b>En vez de contar sellos a ojo</b>Un historial de compras y premios en tu panel.</li>
            <li><b>En vez de esperar a que vuelva</b>Datos para identificar a quién contactar.</li>
          </ul>
        </div>
      </div>
    </section>
  );
}

export function ConfianzaFidy() {
  return <section className={s.trust} aria-label="Cómo trabajamos"><div className={`container ${s.trustGrid}`}>
    <div><h3>Hecho en Argentina. En pesos.</h3><p>Abonos por local, por Mercado Pago y con factura.</p></div>
    <div><h3>Tu base de clientes es tuya.</h3><p>Podés exportarla desde el panel. <Link href="/privacidad">Cómo cuidamos tus datos</Link>.</p></div>
    <div><h3>Del otro lado hay una persona.</h3><p>Te ayudamos con el programa y el mostrador. <Link href="/soporte">Contactar al equipo</Link>.</p></div>
  </div></section>;
}
