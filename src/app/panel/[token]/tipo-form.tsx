"use client";

/**
 * Cambiar el tipo de programa.
 *
 * Con tarjetas emitidas no se puede, y en vez de esconder la sección se muestra
 * apagada con el motivo escrito. Un comercio al que le prometieron en la página
 * de precios que "los cambiás cuando quieras" y no encuentra dónde, concluye
 * que el producto está incompleto; si lee por qué no puede, entiende que hay
 * una razón y que su tarjeta vale.
 *
 * Cuando sí se puede, pide confirmar. Cambiar el tipo reemplaza los números del
 * programa y los textos de las campañas: si el dueño ya los había ajustado, los
 * pierde, y merece enterarse antes y no después.
 */

import { useState } from "react";
import type { ProgramType } from "@/lib/db";

const TIPOS: Array<{ id: ProgramType; nombre: string; explica: string }> = [
  { id: "stamps", nombre: "Sellos", explica: "Juntá 10 y llevate uno gratis" },
  { id: "points", nombre: "Puntos", explica: "Suma puntos por lo que gasta y los canjea" },
  { id: "discount", nombre: "Descuento por nivel", explica: "Cuanto más compra, más descuento" },
  { id: "cashback", nombre: "Cashback", explica: "Le devolvés un porcentaje para la próxima" },
  { id: "membership", nombre: "Abono mensual", explica: "Paga por mes y tiene consumos incluidos" },
  { id: "giftcard", nombre: "Gift card", explica: "Carga saldo y lo va gastando" },
];

export function TipoForm({
  token,
  actual,
  tarjetas,
}: {
  token: string;
  actual: ProgramType;
  /** Cuántas tarjetas emitidas hay. Con una sola, ya no se puede. */
  tarjetas: number;
}) {
  const [elegido, setElegido] = useState<ProgramType>(actual);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bloqueado = tarjetas > 0;
  const nombreActual = TIPOS.find((t) => t.id === actual)?.nombre ?? actual;

  async function guardar() {
    if (guardando || elegido === actual || bloqueado) return;

    const nuevo = TIPOS.find((t) => t.id === elegido)?.nombre ?? elegido;
    if (
      !confirm(
        `¿Cambiar tu programa de "${nombreActual}" a "${nuevo}"?\n\n` +
          "Se van a reemplazar los números de tu programa y los textos de tus avisos " +
          "automáticos por los que corresponden al tipo nuevo. Si los habías ajustado, " +
          "los vas a tener que volver a escribir.",
      )
    ) {
      return;
    }

    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/panel/${token}/tipo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: elegido }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; aviso?: string | null };
      if (!data.ok) {
        setError(data.error ?? "No se pudo cambiar.");
        setElegido(actual);
        setGuardando(false);
        return;
      }
      if (data.aviso) alert(data.aviso);
      location.reload();
    } catch {
      setError("Se cortó la conexión. Probá de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <div className="ajuste">
      <h3>Tu tipo de programa</h3>

      {bloqueado ? (
        <>
          <p style={{ margin: "0 0 10px" }}>
            Tu programa es de <b>{nombreActual}</b>.
          </p>
          <p className="small muted" style={{ margin: 0, maxWidth: "52ch" }}>
            No se puede cambiar el tipo porque ya entregaste{" "}
            <b>
              {tarjetas} {tarjetas === 1 ? "tarjeta" : "tarjetas"}
            </b>
            . Una tarjeta que ya está en el celular de un cliente queda atada al programa
            con el que se creó: Google no la deja pasar a otro. Cambiarlo ahora dejaría a
            esos clientes con una tarjeta que muestra algo que ya no existe.
            <br />
            <br />
            Si igual lo necesitás, escribinos y lo vemos juntos.
          </p>
        </>
      ) : (
        <>
          <p className="small muted" style={{ margin: "0 0 14px", maxWidth: "52ch" }}>
            Todavía no entregaste ninguna tarjeta, así que podés cambiarlo sin que le
            afecte a nadie. Una vez que tengas clientes con tarjeta, esto se cierra.
          </p>

          <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
            {TIPOS.map((t) => (
              <label
                key={t.id}
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "flex-start",
                  padding: "10px 12px",
                  border: `1px solid ${t.id === elegido ? "var(--acento, #5B3DF5)" : "var(--linea, #e5e5e5)"}`,
                  borderRadius: 8,
                  cursor: "pointer",
                }}
              >
                <input
                  type="radio"
                  name="tipo-programa"
                  value={t.id}
                  checked={t.id === elegido}
                  onChange={() => setElegido(t.id)}
                  style={{ marginTop: 3 }}
                />
                <span>
                  <b>{t.nombre}</b>
                  {t.id === actual && <span className="muted small"> · el que tenés</span>}
                  <span className="sub" style={{ display: "block" }}>
                    {t.explica}
                  </span>
                </span>
              </label>
            ))}
          </div>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <button
            type="button"
            className="btn btn-accent"
            onClick={guardar}
            disabled={elegido === actual || guardando}
          >
            {guardando ? "Cambiando..." : "Cambiar el tipo"}
          </button>
        </>
      )}
    </div>
  );
}
