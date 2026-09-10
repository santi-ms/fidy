import type { ProgramType } from "@/lib/db";
import s from "@/components/marketing.module.css";

export interface RegistroPreviewProps {
  name: string; color: string; tipo: ProgramType; rewardText: string;
  stampsRequired: string; pointsPerUnit: string; nivelInicial: string;
  nivelAlto: string; umbralAlto: string; monthlyQuota: string; initialBalance: string;
}

const NUM = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 });
const numero = (value: string) => NUM.format(Number(value) || 0);

/** Vista orientativa: nunca crea una tarjeta ni llama a los servicios Wallet. */
export function RegistroPreview(p: RegistroPreviewProps) {
  const sellos = Math.min(40, Math.max(2, Math.floor(Number(p.stampsRequired) || 10)));
  const recompensa = p.rewardText.trim();
  const etiqueta = { stamps: "Sellos", points: "Puntos", discount: "Descuento por nivel", cashback: "Cashback", membership: "Abono mensual", giftcard: "Gift card" }[p.tipo];
  const valor = p.tipo === "stamps" ? `0 de ${sellos}` : p.tipo === "points" ? "0 puntos" : p.tipo === "membership" ? `0 de ${numero(p.monthlyQuota)} usos` : p.tipo === "giftcard" ? `$${numero(p.initialBalance)}` : `${numero(p.nivelInicial)}%`;
  return <aside className={s.preview} aria-label="Vista previa de tu tarjeta">
    <p>ASÍ VA TOMANDO FORMA TU TARJETA</p>
    <div className={s.previewCard} style={{ backgroundColor: p.color }}>
      <h2>{p.name.trim() || "Tu negocio"}</h2><p>{etiqueta}</p><strong className={s.previewValue}>{valor}</strong>
      {p.tipo === "stamps" && <div className={s.previewStamps} aria-hidden="true">{Array.from({ length: sellos }, (_, i) => <span key={i} />)}</div>}
      {p.tipo === "stamps" && <p>Juntá {sellos} sellos para llevarte {recompensa || "tu premio"}.</p>}
      {p.tipo === "points" && <p>Sumás {numero(p.pointsPerUnit)} puntos por cada $1 de compra.{recompensa ? ` Premio: ${recompensa}.` : ""}</p>}
      {(p.tipo === "discount" || p.tipo === "cashback") && <p>{p.tipo === "discount" ? "Descuento" : "Saldo a favor"} de bienvenida. Subís al {numero(p.nivelAlto)}% al acumular ${numero(p.umbralAlto)} en compras.</p>}
      {p.tipo === "membership" && <p>{numero(p.monthlyQuota)} consumos incluidos por mes.</p>}
      {p.tipo === "giftcard" && <p>Saldo inicial disponible para regalar.</p>}
    </div>
    <small>Vista orientativa. El aspecto final se adapta a Google Wallet y Apple Wallet. Todavía no se creó ningún comercio.</small>
  </aside>;
}
