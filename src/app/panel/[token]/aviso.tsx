"use client";

/**
 * El aviso que devuelve el servidor cuando el cambio se guardó pero no llegó
 * entero a las billeteras.
 *
 * Existe porque once rutas del panel se tomaban el trabajo de escribir ese
 * texto —"El color quedó guardado, pero las tarjetas de Android pueden tardar
 * unos minutos en mostrarlo"— y siete formularios lo tiraban al piso: tipaban
 * la respuesta como `{ ok, error }`, veían `ok: true` y hacían `location.reload()`.
 * El panel decía "Guardado", el dueño le mostraba la tarjeta nueva a un cliente
 * en el mostrador, y salía la vieja.
 *
 * No es un error y por eso no va en rojo: lo que pidió el comercio quedó hecho.
 * Es una demora, y se cuenta como demora.
 */

export function Aviso({ texto }: { texto: string | null }) {
  if (!texto) return null;

  return (
    <p
      role="status"
      className="small"
      style={{
        background: "var(--aviso-fondo, #fff8e1)",
        border: "1px solid var(--aviso-borde, #f0d999)",
        color: "var(--aviso-texto, #6b4e00)",
        borderRadius: 8,
        padding: "10px 12px",
        margin: "12px 0 0",
        maxWidth: "52ch",
      }}
    >
      {texto}
    </p>
  );
}

/**
 * Qué hacer con la respuesta de un guardado que salió bien.
 *
 * Sin aviso, se recarga: la mayoría de estos cambios los tienen que mostrar el
 * panel, el cartel y la vista previa de la tarjeta, y los tres leen del
 * servidor. Con aviso NO se recarga, porque la recarga se lleva puesto el
 * cartel antes de que nadie lo lea, que es exactamente el problema que esto
 * vino a resolver.
 *
 * Devuelve true si se quedó para mostrar algo, false si ya disparó la recarga.
 */
export function guardadoConAviso(
  data: { aviso?: string | null },
  mostrar: (texto: string) => void,
): boolean {
  if (data.aviso) {
    mostrar(data.aviso);
    return true;
  }
  location.reload();
  return false;
}
