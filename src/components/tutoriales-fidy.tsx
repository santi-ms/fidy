import Image from "next/image";
import Link from "next/link";
import scan from "../../public/capturas/escaneo.png";
import tarjeta from "../../public/capturas/tarjeta.png";
import clientes from "../../public/capturas/panel-yendose.png";
import movimientos from "../../public/capturas/movimientos.png";
import s from "./marketing.module.css";

const GUIAS = [
  { id: "sumar-sello", titulo: "Registrar una compra", imagen: scan, alt: "Formulario real para sumar un sello", pie: "Pantalla del empleado · ejemplo de programa de sellos", pasos: ["Abrí el enlace del mostrador e identificate con el acceso de tu comercio.", "Escaneá el código de la tarjeta del cliente o ingresalo a mano. Cargá el monto si tu programa lo necesita.", "Confirmá la operación. Revisá el resultado antes de volver a cargar: la compra queda en Actividad."] },
  { id: "entregar-premio", titulo: "Entregar un premio", imagen: movimientos, alt: "Historial de operaciones del comercio", pie: "El historial permite revisar las operaciones. La entrega se hace en el mostrador.", pasos: ["Después de registrar una compra, revisá si la pantalla del mostrador muestra premios pendientes del cliente.", "Si aparece un premio pendiente, usá Entregar al dárselo. No cargues otra compra sólo para entregarlo.", "Para los programas de puntos, usá la opción de canje correspondiente. En el panel podés consultar premios pendientes y entregados."] },
  { id: "buscar-cliente", titulo: "Encontrar y contactar a un cliente", imagen: clientes, alt: "Clientes que hace tiempo no visitan el comercio y botón de WhatsApp", pie: "Ejemplo de listado con datos de demostración", pasos: ["Entrá a tu panel y abrí Clientes. Buscá por nombre o teléfono.", "Revisá su actividad y cuánto hace que no viene antes de escribirle.", "El botón de WhatsApp abre la conversación. Revisá el mensaje y envialo vos; Fidy no lo manda automáticamente."] },
  { id: "activar-campania", titulo: "Activar una campaña", imagen: tarjeta, alt: "Tarjeta digital del cliente y opciones para guardarla en su billetera", pie: "Del lado del cliente: la tarjeta que guarda en su billetera para recibir tus avisos.", pasos: ["En tu panel, abrí Mi programa y desplegá Tus avisos automáticos.", "Elegí el motivo —cumpleaños, inactividad o cercanía al premio—, revisá su texto, activalo y guardá los cambios.", "Los avisos dependen de que la tarjeta esté guardada y de la configuración de la billetera. No son mensajes de WhatsApp ni SMS."] },
];

export function TutorialesFidy({ completo = false }: { completo?: boolean }) {
  return <section className={s.section} id="tutoriales" aria-labelledby="tutoriales-titulo"><div className="container">
    <div className={s.heading}><span className={s.eyebrow}>Para vos y para tu equipo</span><h2 id="tutoriales-titulo">Se aprende viendo. Y se usa atendiendo.</h2><p>Guías cortas para las tareas de todos los días. Abrí una y seguí los pasos.</p></div>
    <div className={s.tutorialList}>{GUIAS.map((g, i) => <details className={s.tutorial} key={g.id} id={g.id} open={completo && i === 0}>
      <summary><span>0{i + 1}</span><strong>{g.titulo}</strong></summary>
      <div className={s.tutorialBody}><ol>{g.pasos.map(p => <li key={p}>{p}</li>)}</ol><figure><Image src={g.imagen} alt={g.alt} sizes="(max-width: 700px) 85vw, 480px" /><figcaption>{g.pie}</figcaption></figure></div>
    </details>)}</div>
    {!completo && <p className={s.tutorialFooter}><Link href="/soporte" className={s.textLink}>Ir al centro de ayuda →</Link></p>}
  </div></section>;
}
