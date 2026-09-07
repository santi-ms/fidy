"use client";

/**
 * ¿Cuánto tengo que vender de más para que se pague?
 *
 * El tercer control es el importante y no es decorativo: le da al visitante la
 * palanca de cuánta gente vuelve. Sin eso, este sería el lugar más fácil de la
 * página para mentir sin darse cuenta — se elige una tasa de retorno favorable,
 * se la esconde en el código y sale un número enorme que nadie puede discutir.
 * Acá los tres números los mueve él y ninguno lo prometemos nosotros.
 */

import { useMemo, useState } from "react";

const NUM = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export function Calculadora({ abonoMensual }: { abonoMensual: number }) {
  const [ventas, setVentas] = useState(600);
  const [ticket, setTicket] = useState(6000);
  const [vuelven, setVuelven] = useState(5);

  const { anual, meses } = useMemo(() => {
    // De cada cien clientes, `vuelven` vuelven una vez más por mes. Cada una de
    // esas vueltas es un ticket promedio más.
    const visitasExtra = (ventas * vuelven) / 100;
    const porMes = visitasExtra * ticket;
    return {
      anual: porMes * 12,
      meses: porMes > 0 ? abonoMensual / porMes : Infinity,
    };
  }, [ventas, ticket, vuelven, abonoMensual]);

  return (
    <div className="calc">
      <Control
        id="ventas"
        etiqueta="Ventas por mes"
        valor={ventas}
        muestra={NUM.format(ventas)}
        min={100}
        max={2000}
        paso={20}
        onChange={setVentas}
      />
      <Control
        id="ticket"
        etiqueta="Ticket promedio"
        valor={ticket}
        muestra={`$${NUM.format(ticket)}`}
        min={2000}
        max={30000}
        paso={500}
        onChange={setTicket}
      />
      <Control
        id="vuelven"
        etiqueta="De cada cien clientes, cuántos vuelven una vez más por mes"
        valor={vuelven}
        muestra={String(vuelven)}
        min={1}
        max={15}
        paso={1}
        onChange={setVuelven}
      />

      <p className="calc-resultado">
        Te suma alrededor de <strong>${NUM.format(anual)}</strong> al año.
      </p>

      <p className="calc-bajada">
        {meses <= 1
          ? "Con eso el abono ya está pagado el primer mes."
          : `Al abono lo cubrís con ${NUM.format(Math.ceil(meses * 100) / 100)} meses de esa diferencia.`}
      </p>

      <p className="calc-nota">
        La cuenta es tuya: movés los tres números y ves qué pasa. No prometemos
        ninguno de los tres.
      </p>
    </div>
  );
}

function Control({
  id,
  etiqueta,
  valor,
  muestra,
  min,
  max,
  paso,
  onChange,
}: {
  id: string;
  etiqueta: string;
  valor: number;
  muestra: string;
  min: number;
  max: number;
  paso: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="calc-control">
      <label htmlFor={id}>
        <span>{etiqueta}</span>
        <b>{muestra}</b>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={paso}
        value={valor}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
