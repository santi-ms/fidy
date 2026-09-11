"use client";

import { useState } from "react";
import {
  TarjetaViva,
  TiraDeRubros,
  usePortada,
  type ProgramaVista,
} from "./tarjeta-viva";
import s from "./marketing.module.css";

const PROGRAMAS: Array<{ id: ProgramaVista; nombre: string; resumen: string }> = [
  { id: "sellos", nombre: "Sellos", resumen: "Premio por visitas" },
  { id: "puntos", nombre: "Puntos", resumen: "Premio por consumo" },
  { id: "cashback", nombre: "Cashback", resumen: "Saldo para volver" },
];

const CASOS = {
  cafeteria: {
    titulo: "Que el café de siempre tenga un motivo más.",
    objetivo: "Dar un motivo concreto para elegirte en la próxima pausa.",
    ejemplos: {
      sellos: "Juntá 10 sellos y llevate un café de regalo.",
      puntos: "Sumá 1 punto cada $100 y canjeá 800 por una merienda.",
      cashback: "Recibí 5% de cada compra como saldo para la próxima.",
    },
  },
  heladeria: {
    titulo: "Que la próxima salida también sea a tu heladería.",
    objetivo: "Convertir una compra ocasional en una costumbre.",
    ejemplos: {
      sellos: "Completá 10 sellos y llevate un cuarto kilo de regalo.",
      puntos: "Sumá puntos con cada compra y canjealos por tu gusto favorito.",
      cashback: "Recuperá 5% de cada compra para usar en la próxima visita.",
    },
  },
  barberia: {
    titulo: "Que el próximo corte ya tenga lugar.",
    objetivo: "Hacer que la frecuencia del corte juegue a favor de tu negocio.",
    ejemplos: {
      sellos: "Al décimo corte, el próximo va por cuenta de la casa.",
      puntos: "Cada servicio suma puntos para canjear por un corte o producto.",
      cashback: "Devolvé 5% como saldo para el próximo turno.",
    },
  },
  restaurante: {
    titulo: "Que una buena comida se convierta en la próxima reserva.",
    objetivo: "Transformar una visita especial en una mesa que vuelve.",
    ejemplos: {
      sellos: "Juntá 10 visitas y recibí un postre de regalo.",
      puntos: "Sumá puntos según la cuenta y canjealos por platos o beneficios.",
      cashback: "Guardá 5% de la cuenta como saldo para la próxima comida.",
    },
  },
  spa: {
    titulo: "Que cada momento de cuidado invite a volver.",
    objetivo: "Convertir el bienestar ocasional en una rutina de cuidado.",
    ejemplos: {
      sellos: "Cada visita suma un sello; al completar 10, recibís una sesión gratis.",
      puntos: "Cada tratamiento suma puntos para canjear por sesiones o productos.",
      cashback: "Recibí 5% de saldo para usar en tu próxima sesión.",
    },
  },
  lavadero: {
    titulo: "Que el auto vuelva limpio. Y el cliente también vuelva.",
    objetivo: "Convertir un servicio esporádico en una rutina de cuidado.",
    ejemplos: {
      sellos: "Cada lavado suma un sello; al completar 10, el próximo va sin cargo.",
      puntos: "Cada servicio suma puntos para canjear por lavados o extras.",
      cashback: "Devolvé 5% como saldo para usar en el próximo lavado.",
    },
  },
};

const FLUJO: Record<ProgramaVista, { mostrador: string; accion: string }> = {
  sellos: {
    mostrador: "Tu equipo registra la visita. El cliente ve sus sellos y cuánto le falta.",
    accion: "Avisale cuando esté cerca del premio o cuando haga tiempo que no vuelve.",
  },
  puntos: {
    mostrador: "Tu equipo carga el monto de la compra y los puntos se calculan solos.",
    accion: "El cliente ve su saldo y vos podés recordarle cuándo ya tiene para canjear.",
  },
  cashback: {
    mostrador: "Tu equipo carga la compra y el saldo a favor aparece en la tarjeta.",
    accion: "En la próxima visita puede usar ese saldo; el panel deja cada movimiento registrado.",
  },
};

export function CasosFidy({ waBase }: { waBase: string }) {
  const { rubro } = usePortada();
  const [programa, setPrograma] = useState<ProgramaVista>("sellos");
  const caso = CASOS[rubro.id as keyof typeof CASOS] ?? CASOS.cafeteria;
  const programaActivo = PROGRAMAS.find((item) => item.id === programa) ?? PROGRAMAS[0];
  const flujo = FLUJO[programa];
  return <section className={`${s.section} ${s.cases}`} id="para-tu-negocio" aria-labelledby="casos-titulo">
    <div className="container">
      <div className={s.heading}>
        <span className={s.eyebrow}>No todos los negocios premian igual</span>
        <h2 id="casos-titulo">Así podría funcionar en el tuyo.</h2>
        <p>Elegí un rubro y mirá cómo cambia su tarjeta con sellos, puntos o cashback.</p>
      </div>
    </div>

    <TiraDeRubros />

    <div className="container">
      <div className={s.programPicker} role="radiogroup" aria-label={`Programa para ${rubro.nombre}`}>
        <span className={s.programPickerLabel}>Ver {rubro.nombre.toLowerCase()} con</span>
        {PROGRAMAS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={programa === item.id}
            className={programa === item.id ? s.programOptionActive : s.programOption}
            onClick={() => setPrograma(item.id)}
          >
            <strong>{item.nombre}</strong>
            <span>{item.resumen}</span>
          </button>
        ))}
      </div>

      <div className={s.caseBody}>
        <div className={s.caseVisual}>
          <TarjetaViva ancho={340} programa={programa} />
          <p>Vista de ejemplo en la billetera del cliente</p>
        </div>
        <div className={s.caseText} aria-live="polite" aria-atomic="true">
          <span className={s.eyebrow}>{programaActivo.nombre} / {rubro.nombre}</span>
          <h3>{caso.titulo}</h3>
          <dl>
            <dt>El programa</dt><dd>{caso.ejemplos[programa]}</dd>
            <dt>En el mostrador</dt><dd>{flujo.mostrador}</dd>
            <dt>Después de la visita</dt><dd>{flujo.accion}</dd>
            <dt>Qué buscás lograr</dt><dd>{caso.objetivo}</dd>
          </dl>
          <a className={s.textLink} href={`${waBase}${encodeURIComponent(`Hola! Quiero armar un programa de ${programaActivo.nombre.toLowerCase()} para mi negocio.`)}`}>Armar uno para mi negocio →</a>
        </div>
      </div>

      <div className={s.morePrograms}>
        <div><h3>Descuento por nivel</h3><p>El beneficio mejora a medida que el cliente acumula compras.</p></div>
        <div><h3>Abono mensual</h3><p>Una cuota con consumos incluidos para servicios recurrentes.</p></div>
        <div><h3>Gift cards</h3><p>Una tarjeta con saldo que tus clientes pueden regalar.</p></div>
      </div>
    </div>
  </section>;
}
