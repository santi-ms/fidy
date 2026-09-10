/**
 * Panel del comercio.
 *
 * Lo abre el dueño desde el celular. Responde las tres preguntas que se hace
 * todos los días, en ese orden: cuánta gente se sumó, quiénes vuelven, y a
 * quién estoy perdiendo.
 *
 * Los "clientes que se están yendo" van arriba de todo a propósito. Es la
 * sección que justifica el abono: son ventas recuperables, y sin este sistema
 * el comercio ni se entera de que las perdió.
 */

import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { ProgramType } from "@/lib/db";
import {
  porQueNoEntra,
  tokenDeSesion,
  sesionesDelComercio,
} from "@/lib/panel-auth";
import { hayMercadoPago } from "@/lib/mercadopago";
import { urlFoto } from "@/lib/foto";
import { urlLogo } from "@/lib/logo";
import { textoLegible } from "@/lib/colores";
import { FotoForm } from "./foto-form";
import { ColoresForm } from "./colores-form";
import { LogoForm } from "./logo-form";
import { IconoForm } from "./icono-form";
import { SellosForm } from "./sellos-form";
import { PremioForm } from "./premio-form";
import { ProgramaForm } from "./programa-form";
import { NombreForm } from "./nombre-form";
import { WhatsappForm } from "./whatsapp-form";
import { ParametrosForm } from "./parametros-form";
import { CampaniasForm } from "./campanias-form";
import { AvisoForm } from "./aviso-form";
import { PremiosPanel } from "./premios-panel";
import { PanelShell, panelViews, type PanelView } from "./panel-shell";
import { ClientDirectory } from "./client-directory";
import "./panel.css";
import { AccesoForm } from "./acceso-form";
import { VigilarSesion } from "./vigilar-sesion";
import { DeshacerBoton } from "./deshacer-boton";
import { TipoForm } from "./tipo-form";
import { PinForm } from "./pin-form";
import { movimientoTexto } from "@/lib/movimientos";
import { HistorialCliente } from "./historial-cliente";
import {
  panelCards,
  consumosDelMes,
  panelCounters,
  panelMovements,
  repartoDeSellos,
  rewardsGiven,
  gentDelMostrador,
  historialDelCliente,
  type PersonaDelMostrador,
  type PanelCard,
  type PanelMovement,
} from "@/lib/db-panel";
import { formatPhoneAr, whatsappLink } from "@/lib/ids";
import { campaniasDelComercio } from "@/lib/db-campanias";
import { resumenPremios, premiosDelComercio } from "@/lib/premios";
import { countActiveCards } from "@/lib/db";
import { topeDe } from "@/lib/plans";
import { sePuedeCambiar } from "@/lib/tipo-programa";
import { waLink } from "@/lib/brand";

export const dynamic = "force-dynamic";

/** Los números se leen en argentino: 1.935 y 15,8, no 1935 y 15.8. */
const NUM = new Intl.NumberFormat("es-AR");
const NUM1 = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export default async function PanelPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ captura?: string; vista?: string; cliente?: string }>;
}) {
  const { token } = await params;
  const { captura, vista, cliente } = await searchParams;
  const view: PanelView =
    vista && Object.hasOwn(panelViews, vista)
      ? (vista as PanelView)
      : "resumen";

  // Modo captura: esta pantalla sale fotografiada en la portada, y once
  // celulares completos en una página pública se leen mal aunque los datos
  // sean sembrados. El enmascarado va en el render y no en un filtro CSS,
  // que se saca abriendo el inspector.
  const enCaptura = captura === "1";

  // La puerta. El link con el token ya no alcanza por sí solo: identifica al
  // comercio, pero quien entra tiene que tener además una sesión abierta. Un
  // link reenviado por WhatsApp lleva a la pantalla de entrar, no adentro.
  const { estado, comercio, programa } = await porQueNoEntra(token);
  if (estado === "no-existe") notFound();
  if (estado === "falta-crear-acceso") redirect(`/panel/crear-acceso/${token}`);
  if (estado === "falta-entrar")
    redirect(`/panel/entrar?volver=${encodeURIComponent(`/panel/${token}`)}`);
  const business = comercio!;

  const program = programa;
  const tope = topeDe(business.plan);

  // Cada vista debe traer solamente lo que renderiza. Antes todas las
  // consultas del panel corrían en cada click, incluso las de premios,
  // campañas y clientes que la vista actual no usaba.
  const enResumen = view === "resumen" || enCaptura;
  const enClientes = view === "clientes" || enCaptura;
  const enActividad = view === "actividad" || enCaptura;
  const enPremios = view === "premios" || enCaptura;
  const enPrograma = view === "programa" || enCaptura;
  const enConfiguracion = view === "configuracion" && !enCaptura;
  /**
   * El cliente que se está mirando, si hay uno.
   *
   * Va por la dirección y no por estado del navegador para que el comercio
   * pueda mandarse el link a sí mismo, o volver con el botón de atrás y
   * encontrar la misma pantalla. Se limpia acá: lo que llega por la URL lo
   * escribe cualquiera.
   */
  const elegido =
    view === "clientes" && !enCaptura && typeof cliente === "string"
      ? cliente.trim().toUpperCase().slice(0, 24) || null
      : null;
  const necesitaFilas = enResumen || enClientes;
  const necesitaContadores = enResumen;
  const necesitaPremiosContador =
    enResumen && program?.type === "stamps";
  const necesitaMovimientos = enActividad || enResumen;
  const necesitaCupo = tope !== null && !enCaptura;
  const necesitaConsumos =
    program?.type === "membership" && necesitaFilas;
  const necesitaReparto = enPrograma && program?.type === "stamps";
  const necesitaCampanias = enPrograma;

  // Sólo configuración necesita identificar la sesión actual. Evitamos
  // resolver cookies en cada cambio entre las demás secciones.
  const cookieActual = enConfiguracion ? await tokenDeSesion() : undefined;

  // Se inicia antes de esperar el resto para que el libro de premios no quede
  // como una segunda tanda de latencia cuando se abre esa vista.
  const libroDePremiosPromise = enPremios && program
    ? Promise.all([
        resumenPremios(business.id, program.id),
        premiosDelComercio(business.id, "pending", 50),
        premiosDelComercio(business.id, "delivered", 12),
      ])
    : Promise.resolve(null);

  const [
    rows,
    counters,
    rewards,
    movimientos,
    tarjetasActivas,
    sesiones,
    gente,
    historial,
    usadosEsteMes,
    reparto,
    campanias,
    puedeCambiarTipo,
  ] = await Promise.all([
    necesitaFilas && program
      ? panelCards(program.id)
      : Promise.resolve([] as PanelCard[]),
    necesitaContadores
      ? panelCounters(business.id)
      : Promise.resolve({ scans30: 0, scans7: 0, rewards: 0, enrolled30: 0 }),
    necesitaPremiosContador && program
      ? rewardsGiven(program.id)
      : Promise.resolve(0),
    necesitaMovimientos
      ? panelMovements(business.id)
      : Promise.resolve([] as PanelMovement[]),
    necesitaCupo
      ? countActiveCards(business.id)
      : Promise.resolve(0),
    enConfiguracion
      ? sesionesDelComercio(business.id, cookieActual)
      : Promise.resolve([]),
    // El PIN sólo se consulta en Configuración: es la única vista que lo
    // muestra, y traerlo en las otras cinco sería un viaje a la base por nada.
    enConfiguracion
      ? gentDelMostrador(business.id)
      : Promise.resolve([] as PersonaDelMostrador[]),
    // El historial se pide sólo cuando hay un cliente elegido. La consulta va
    // filtrada por comercio además de por serial: el serial no es adivinable,
    // pero eso no es una autorización.
    elegido ? historialDelCliente(business.id, elegido) : Promise.resolve(null),
    necesitaConsumos && program
      ? consumosDelMes(program.id)
      : Promise.resolve(new Map<string, number>()),
    necesitaReparto && program
      ? repartoDeSellos(program.id)
      : Promise.resolve([] as Array<{ sellos: number; tarjetas: number }>),
    necesitaCampanias
      ? campaniasDelComercio(business.id)
      : Promise.resolve([]),
    // Si puede cambiar el tipo de programa, y cuántas tarjetas lo impiden.
    // Sale de la misma función que decide del lado del servidor, para que la
    // pantalla no ofrezca algo que la ruta después va a rechazar. Cuenta TODAS
    // las tarjetas y no sólo las activas: una vencida sigue estando en el
    // celular de alguien, atada a la clase vieja de Google.
    enPrograma && program
      ? sePuedeCambiar(program.id)
      : Promise.resolve({ puede: false, tarjetas: 0 }),
  ]);

  const libroDePremios = await libroDePremiosPromise;
  const [
    resumenDePremios,
    premiosPendientesLista,
    premiosEntregados,
  ] = libroDePremios ?? [
    {
      pendientes: 0,
      entregados: 0,
      demoraDias: null,
      historicos: 0,
      regalado30: 0,
    },
    [],
    [],
  ];

  /* --- Cálculos ----------------------------------------------------------- */

  const total = rows.length;
  const activos = rows.filter(
    (r) => r.days_since_visit !== null && r.days_since_visit <= 30,
  ).length;

  const visitasPorCliente =
    total > 0 ? rows.reduce((s, r) => s + r.visits, 0) / total : 0;

  // Plata que el comercio le debe a sus clientes: en cashback es lo que les
  // devolvió y todavía no usaron; en gift card, lo que ya cobró y todavía no
  // entregó. Las dos cosas le importan y ninguna se veía en el panel.
  const saldoTotal = rows.reduce((s, r) => s + Number(r.balance), 0);

  // Se están yendo: vinieron al menos dos veces y hace más de tres semanas que
  // no aparecen. Con una sola visita no hay hábito que recuperar.
  const enFuga = rows
    .filter(
      (r) =>
        r.visits >= 2 &&
        r.days_since_visit !== null &&
        r.days_since_visit >= 21,
    )
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 12);

  const mejores = [...rows].sort((a, b) => b.visits - a.visits).slice(0, 10);

  const required = program?.stamps_required ?? 10;
  const cerca = rows
    .filter(
      (r) =>
        program?.type === "stamps" && required - r.stamps <= 2 && r.stamps > 0,
    )
    .sort((a, b) => b.stamps - a.stamps)
    .slice(0, 12);

  const NUM2 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

  const columna =
    program?.type === "points"
      ? { titulo: "Puntos", valor: (r: PanelCard) => NUM2.format(r.points) }
      : program?.type === "cashback" || program?.type === "giftcard"
        ? {
            titulo: "Saldo",
            valor: (r: PanelCard) => `$${NUM.format(Math.round(r.balance))}`,
          }
        : program?.type === "discount"
          ? { titulo: "Nivel", valor: (r: PanelCard) => r.tier ?? "—" }
          : program?.type === "membership"
            ? {
                // Del MES, no de toda la vida: el cupo del abono se renueva el
                // día uno. Con redeemed_count, un abono de cuatro cortes
                // aparecía agotado para siempre a partir del cuarto.
                titulo: "Consumos del mes",
                valor: (r: PanelCard) =>
                  String(usadosEsteMes.get(r.serial) ?? 0),
              }
            : undefined;

  const cartelUrl = `/cartel/${business.slug}`;
  const hayCobro = hayMercadoPago();

  // Cuántas tarjetas hay en cada cantidad de sellos. Es lo que le permite al
  // comercio ver, antes de tocar nada, a cuántos clientes les cambia el premio.
  // La previa del color muestra la cara REAL del programa de este comercio. En
  // uno de gift card, una previa que dijera "SELLOS 3 de 10" estaría enseñando
  // una tarjeta que ese local nunca va a emitir.
  const caraEjemplo = {
    stamps: {
      etiqueta: "SELLOS",
      valor: `3 de ${program?.stamps_required ?? 10}`,
    },
    points: { etiqueta: "PUNTOS", valor: "480" },
    cashback: { etiqueta: "SALDO", valor: "$1.200" },
    discount: { etiqueta: "DESCUENTO", valor: "10%" },
    membership: { etiqueta: "PLAN", valor: program?.name ?? "Abono" },
    giftcard: { etiqueta: "SALDO", valor: "$7.500" },
  }[program?.type ?? "stamps"];

  return (
    <PanelShell
      name={business.name}
      token={token}
      view={view}
      capture={enCaptura}
    >
      <VigilarSesion />

      {/* Un pago que quedó a medio hacer. El dueño entró al checkout de Mercado
          Pago y no lo terminó: sin este aviso, cree que pagó y se entera de que
          no cuando le rebota el cliente once. No se puede cerrar a propósito. */}
      {hayCobro && business.mp_status === "pending" && !enCaptura && (
        <div className="aviso-cobro">
          <p>
            <b>Te quedó el pago por la mitad.</b> Empezaste a activar tu local
            en Mercado Pago pero no llegaste a confirmarlo, así que seguís con
            el tope del plan gratis.
          </p>
          <a className="btn-ember" href={`/pago/${token}`}>
            Terminar de activar
          </a>
        </div>
      )}

      {/* Cupo del plan de prueba. Se avisa ANTES de llegar al tope: enterarse
          con un cliente parado en el mostrador al que no le entra la tarjeta
          es la peor forma posible de descubrir que había un límite. */}
      {tope !== null &&
        !enCaptura &&
        (view === "configuracion" || tarjetasActivas >= tope - 2) && (
          <CupoPlan
            usadas={tarjetasActivas}
            tope={tope}
            negocio={business.name}
            pagoUrl={hayCobro ? `/pago/${token}` : null}
          />
        )}

      {/* Números */}
      {(view === "resumen" || enCaptura) && (
        <>
          <div className="bp-section-caption">
            <h2>Así viene tu fidelización</h2>
            {!enCaptura && <a href={cartelUrl}>Ver mi cartel con QR ↗</a>}
          </div>
          <section
            className="kpi-row"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: 12,
              marginBottom: 32,
            }}
          >
            <Stat
              label="Clientes"
              value={total}
              hint={`${NUM.format(counters.enrolled30)} ${counters.enrolled30 === 1 ? "nuevo" : "nuevos"} en 30 días`}
            />
            <Stat
              label="Clientes activos"
              value={activos}
              hint="con una visita en los últimos 30 días"
            />
            <Stat
              label="Visitas en 30 días"
              value={counters.scans30}
              hint={`${NUM.format(counters.scans7)} en los últimos 7 días`}
            />
            {/* "Premios entregados" sólo tiene sentido en sellos. En el abono,
            `redeemed_count` cuenta consumos del cupo, así que el panel mostraba
            cada corte de pelo como un premio regalado. En los otros tipos no hay
            premio que contar, y el número que sí le importa al comercio es
            cuánto le está devolviendo o cuánto saldo tiene circulando. */}
            {program?.type === "stamps" ? (
              <Stat
                label="Premios entregados"
                value={rewards}
                hint="acumulados desde el inicio"
              />
            ) : program?.type === "membership" ? (
              <Stat
                label="Consumos del mes"
                value={[...usadosEsteMes.values()].reduce((s, n) => s + n, 0)}
                hint="desde el primer día de este mes"
              />
            ) : program?.type === "cashback" || program?.type === "giftcard" ? (
              <Stat
                label={
                  program.type === "cashback"
                    ? "Saldo a favor"
                    : "Saldo sin usar"
                }
                value={Math.round(saldoTotal)}
                currency
                hint="entre todos tus clientes"
              />
            ) : (
              <Stat
                label="Visitas por cliente"
                value={Math.round(visitasPorCliente)}
                hint={`${NUM1.format(visitasPorCliente)} en promedio`}
              />
            )}
          </section>
          {!enCaptura && (
            <div className="bp-overview-grid">
              <section className="bp-opportunity">
                <p className="bp-eyebrow">UNA OPORTUNIDAD PARA HOY</p>
                <h2>
                  {enFuga.length > 0
                    ? `${enFuga.length} clientes para volver a conectar`
                    : "La próxima visita empieza en el mostrador"}
                </h2>
                <p>
                  {enFuga.length > 0
                    ? "Ya te eligieron al menos dos veces y llevan 21 días o más sin venir. Un mensaje personal puede acercarlos de nuevo."
                    : "Dejá tu QR a la vista: tus clientes pueden sumarse y guardar su tarjeta en la billetera del celular."}
                </p>
                <a href={enFuga.length > 0 ? "#recuperar-clientes" : cartelUrl}>
                  {enFuga.length > 0
                    ? "Ver a quién contactar"
                    : "Ver mi cartel con QR"}{" "}
                  <span aria-hidden="true">→</span>
                </a>
              </section>
              <section className="bp-program-card">
                <p className="bp-eyebrow">TU PROGRAMA</p>
                <span className="bp-tag">
                  {program
                    ? {
                        stamps: "Sellos",
                        points: "Puntos",
                        cashback: "Cashback",
                        discount: "Descuentos",
                        membership: "Abono",
                        giftcard: "Gift card",
                      }[program.type]
                    : "Sin programa activo"}
                </span>
                <h2>{program?.name ?? "Todavía no hay un programa activo"}</h2>
                <p>
                  {program?.type === "stamps"
                    ? `Cada ${required} sellos, ${program.reward_text || "un premio"}.`
                    : "Consultá el beneficio y las condiciones de tu programa."}
                </p>
                <Link
                  href={`/panel/${token}?vista=programa`}
                  prefetch={true}
                >
                  Ver mi programa <span aria-hidden="true">↗</span>
                </Link>
              </section>
            </div>
          )}

          {/* Fuga */}
          {enFuga.length > 0 && (
            <div data-captura="yendose" id="recuperar-clientes">
              <Section
                title="Invitalos a volver"
                subtitle="Clientes con al menos dos visitas y 21 días o más sin venir. WhatsApp abre un mensaje que podés revisar antes de enviarlo."
              >
                <ClientTable
                  rows={enFuga}
                  business={business.name}
                  showDays
                  mask={enCaptura}
                  columna={columna}
                />
              </Section>
            </div>
          )}
        </>
      )}

      {/* Movimientos */}
      {(view === "resumen" || view === "actividad" || enCaptura) && (
        <div data-captura="movimientos">
          <Section
            title="Últimos movimientos"
            subtitle={
              program?.type === "stamps"
                ? "Cada sello queda con la hora y con el nombre de quien lo cargó."
                : "Cada movimiento queda con la hora y con el nombre de quien lo cargó."
            }
          >
            {movimientos.length > 0 ? (
              <MovementTable
                rows={
                  view === "resumen" && !enCaptura
                    ? movimientos.slice(0, 5)
                    : movimientos
                }
                tipo={program?.type ?? "stamps"}
                token={token}
                enCaptura={enCaptura}
              />
            ) : (
              <p className="bp-empty">
                Todavía no hay movimientos. Las visitas registradas con el
                escáner van a aparecer acá.
              </p>
            )}
            {view === "resumen" && !enCaptura && movimientos.length > 0 && (
              <Link
                className="bp-text-link"
                href={`/panel/${token}?vista=actividad`}
                prefetch={true}
              >
                Ver los últimos movimientos →
              </Link>
            )}
          </Section>
        </div>
      )}
      {(view === "premios" || enCaptura) &&
        (program ? (
          <PremiosPanel
            resumen={resumenDePremios}
            pendientes={premiosPendientesLista}
            entregados={premiosEntregados}
            enCaptura={enCaptura}
            tipo={program.type}
          />
        ) : (
          <p className="bp-empty">
            Cuando tu negocio tenga un programa activo, vas a poder seguir sus
            beneficios acá.
          </p>
        ))}

      {/* Cerca del premio */}
      {(view === "resumen" || enCaptura) && cerca.length > 0 && (
        <Section
          title="A un paso del premio"
          subtitle="Les faltan uno o dos sellos. Un mensaje ahora suele traer una visita esta semana."
        >
          <ClientTable
            rows={cerca}
            business={business.name}
            stampsRequired={required}
            mask={enCaptura}
            tono="cerca"
          />
        </Section>
      )}

      {/* Mejores */}
      {(view === "clientes" || enCaptura) && (
        <>
          {historial && (
            <HistorialCliente
              token={token}
              cliente={historial}
              tipo={program?.type ?? "stamps"}
              sellosNecesarios={program?.stamps_required ?? null}
            />
          )}
          {elegido && !historial && (
            <section className="bp-card" style={{ marginBottom: 18 }}>
              <p style={{ margin: 0 }}>
                No encontré esa tarjeta en tu local. Puede que se haya dado de
                baja, o que el link esté cortado.
              </p>
            </section>
          )}
          {!enCaptura && (
            <ClientDirectory
              rows={rows}
              tipo={program?.type ?? "stamps"}
              required={required}
              token={token}
              consumos={Object.fromEntries(usadosEsteMes)}
            />
          )}
          <Section
            title="Tus mejores clientes"
            subtitle="Los que más veces volvieron."
          >
            {mejores.length > 0 ? (
              <ClientTable
                rows={mejores}
                business={business.name}
                mask={enCaptura}
                tono="mejor"
                columna={columna}
              />
            ) : (
              <p className="muted">
                Todavía no hay clientes. Poné el cartel con el QR en el
                mostrador.
              </p>
            )}
          </Section>
        </>
      )}

      {/* Herramientas · fuera de las capturas: son links de trabajo, no prueba */}

      {/* --- Personalización ------------------------------------------------
          Va DEBAJO de los números y plegada. Son diez formularios que el
          comercio toca una vez al mes; los números los mira todos los días. Con
          la configuración arriba, lo que importa a diario quedaba a dos
          pantallas de scroll.

          Agrupada en tres, en el orden en que se piensa: quién sos, qué
          ofrecés, cómo se ve. */}
      {!enCaptura && (view === "programa" || view === "configuracion") && (
        <div className="ajustes">
          {view === "configuracion" && (
            <details className="grupo" open>
              <summary>
                <b>Tu local</b>
                <span>El nombre y tu WhatsApp</span>
              </summary>
              <div className="grupo-cuerpo">
                <NombreForm
                  token={token}
                  actual={business.name}
                  slug={business.slug}
                  colorTarjeta={business.brand_color || "#241633"}
                  textoTarjeta={textoLegible(business.brand_color || "#241633")}
                  programa={program?.name ?? ""}
                />
                <WhatsappForm
                  token={token}
                  actual={business.phone ? formatPhoneAr(business.phone) : ""}
                  publicoActual={business.phone_public ?? false}
                />
              </div>
            </details>
          )}

          {view === "programa" && (
            <details className="grupo" open>
              <summary>
                <b>Tu programa</b>
                <span>Qué gana tu cliente y cuánto le cuesta</span>
              </summary>
              <div className="grupo-cuerpo">
                {/* El tipo va primero: es la decisión de la que cuelgan todas
                    las demás de esta sección, y la única que se cierra para
                    siempre en cuanto entregue la primera tarjeta. */}
                {program && (
                  <TipoForm token={token} actual={program.type} tarjetas={puedeCambiarTipo.tarjetas} />
                )}
                {program && (
                  <ProgramaForm
                    token={token}
                    actual={program.name}
                    tipo={program.type}
                    nombreLocal={business.name}
                    colorTarjeta={business.brand_color || "#241633"}
                    textoTarjeta={textoLegible(
                      business.brand_color || "#241633",
                    )}
                  />
                )}
                {program && (
                  <PremioForm
                    token={token}
                    actual={program.reward_text ?? ""}
                    cuantos={program.stamps_required ?? 10}
                    tipo={program.type}
                  />
                )}
                {program?.type === "stamps" ? (
                  <SellosForm
                    token={token}
                    actual={program.stamps_required ?? 10}
                    reparto={reparto}
                    premio={program.reward_text ?? "tu premio"}
                  />
                ) : (
                  program && (
                    <ParametrosForm
                      token={token}
                      tipo={program.type}
                      puntosPorPeso={program.points_per_unit ?? null}
                      puntosDelPremio={program.points_required ?? null}
                      tiers={program.tiers}
                      cupoMensual={program.monthly_quota ?? null}
                      saldoInicial={program.initial_balance ?? null}
                    />
                  )
                )}
              </div>
            </details>
          )}

          {view === "programa" && (
            <details className="grupo">
              <summary>
                <b>Avisarles algo hoy</b>
                <span>Un mensaje al celular de tus clientes, cuando vos quieras</span>
              </summary>
              <div className="grupo-cuerpo">
                <AvisoForm token={token} tipo={program?.type ?? "stamps"} />
              </div>
            </details>
          )}

          {view === "programa" && (
            <details className="grupo">
              <summary>
                <b>Tus avisos automáticos</b>
                <span>
                  Lo que les llega solo al celular ·{" "}
                  {campanias.filter((c) => c.active).length} de{" "}
                  {campanias.length} encendidos
                </span>
              </summary>
              <div className="grupo-cuerpo">
                <CampaniasForm
                  token={token}
                  campanias={campanias}
                  comercio={business.name}
                  premio={program?.reward_text ?? "tu premio"}
                />
              </div>
            </details>
          )}

          {view === "configuracion" && (
            <details className="grupo">
              <summary>
                <b>El mostrador</b>
                <span>El PIN que usa quien atiende</span>
              </summary>
              <div className="grupo-cuerpo">
                <PinForm
                  token={token}
                  gente={gente.map((p) => ({
                    id: p.id,
                    nombre: p.name,
                    pin: p.pin,
                    activo: p.active,
                  }))}
                />
              </div>
            </details>
          )}

          {view === "configuracion" && (
            <details
              className="grupo"
              open={sesiones.filter((s) => !s.esta).length > 0}
            >
              <summary>
                <b>Tu acceso</b>
                <span>
                  {sesiones.filter((s) => !s.esta).length > 0
                    ? `Contraseña, mail y ${sesiones.filter((s) => !s.esta).length} ${
                        sesiones.filter((s) => !s.esta).length === 1
                          ? "sesión abierta en otro aparato"
                          : "sesiones abiertas en otros aparatos"
                      }`
                    : "Contraseña, mail y dónde está abierto"}
                </span>
              </summary>
              <div className="grupo-cuerpo">
                <AccesoForm
                  token={token}
                  mailActual={business.email}
                  sesiones={sesiones}
                />
              </div>
            </details>
          )}

          {view === "programa" && (
            <details className="grupo">
              <summary>
                <b>Cómo se ve tu tarjeta</b>
                <span>Logo, color, sello y foto</span>
              </summary>
              <div className="grupo-cuerpo">
                <LogoForm
                  token={token}
                  urlActual={urlLogo(business, "master")}
                  fondoActual={business.logo_fondo ?? "auto"}
                  colorTarjeta={business.brand_color || "#241633"}
                  nombre={business.name}
                />
                <ColoresForm
                  token={token}
                  colorActual={business.brand_color || "#241633"}
                  nombre={business.name}
                  etiqueta={caraEjemplo.etiqueta}
                  valor={caraEjemplo.valor}
                />
                {program?.type === "stamps" && (
                  <IconoForm
                    token={token}
                    iconoActual={program.stamp_icon ?? "circle"}
                    colorTarjeta={business.brand_color || "#241633"}
                  />
                )}
                <FotoForm
                  token={token}
                  urlActual={urlFoto(business, "google")}
                  nombre={business.name}
                  esSellos={program?.type === "stamps"}
                />
              </div>
            </details>
          )}
        </div>
      )}

      {!enCaptura && view === "configuracion" && (
        <Section title="Tu material">
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <a className="btn" href={cartelUrl}>
              Cartel para el mostrador
            </a>
            <a className="btn btn-ghost" href="/scan">
              Escáner del mostrador
            </a>
            {/* La portada promete en cinco lugares que estos datos son del
              comercio y se los puede llevar. Acá se los lleva. */}
            <a
              className="btn btn-ghost"
              href={`/api/panel/${token}/clientes.csv`}
              download
            >
              Descargar mis clientes
            </a>
          </div>
          <p className="muted small" style={{ marginTop: 12 }}>
            El escáner lo abre quien esté atendiendo, desde su propio celular.
            No hay que instalar nada.
          </p>
        </Section>
      )}
    </PanelShell>
  );
}

/* -------------------------------------------------------------------------- */

function CupoPlan({
  usadas,
  tope,
  negocio,
  pagoUrl,
}: {
  usadas: number;
  tope: number;
  negocio: string;
  /**
   * Si el cobro está andando, el botón lleva al checkout en vez de a WhatsApp.
   * Con el cupo lleno y un cliente esperando en el mostrador, "escribinos y te
   * contestamos" es media hora perdida: el dueño quiere destrabarlo ahora.
   */
  pagoUrl: string | null;
}) {
  const lleno = usadas >= tope;
  const cerca = usadas >= tope - 2;
  const pct = Math.min(100, Math.round((usadas / tope) * 100));

  const mensaje = lleno
    ? `Hola! Soy de ${negocio}. Se me llenó el cupo de ${tope} clientes y quiero pasar al plan pago.`
    : `Hola! Soy de ${negocio}. Quiero pasar al plan pago de Fidy.`;

  return (
    <section
      className="card"
      style={{
        padding: 16,
        marginBottom: 24,
        borderColor: lleno
          ? "var(--danger)"
          : cerca
            ? "var(--warn)"
            : "var(--border)",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "baseline",
          justifyContent: "space-between",
        }}
      >
        <div>
          <strong style={{ fontSize: 17 }}>
            {lleno ? "Se te llenó el cupo" : "Plan de prueba"}
          </strong>
          <div className="small muted" style={{ marginTop: 2 }}>
            {usadas} de {tope} clientes con tarjeta.{" "}
            {lleno
              ? "Los que ya tienen tarjeta siguen sumando sellos normalmente, pero no entran clientes nuevos."
              : `Te quedan ${tope - usadas}.`}
          </div>
        </div>
        {pagoUrl ? (
          <a className="btn" href={pagoUrl}>
            {lleno ? "Destrabar ahora" : "Ampliar el plan"}
          </a>
        ) : (
          <a
            className="btn"
            href={waLink(mensaje)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ampliar el plan
          </a>
        )}
      </div>

      <div
        role="progressbar"
        aria-valuenow={usadas}
        aria-valuemin={0}
        aria-valuemax={tope}
        style={{
          marginTop: 12,
          height: 8,
          borderRadius: 999,
          background: "var(--surface-2)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: lleno
              ? "var(--danger)"
              : cerca
                ? "var(--warn)"
                : "var(--accent)",
          }}
        />
      </div>
    </section>
  );
}

function Stat({
  label,
  value,
  hint,
  currency,
}: {
  label: string;
  value: number;
  hint?: string;
  currency?: boolean;
}) {
  return (
    <div className="card bp-stat" style={{ padding: 16 }}>
      <div className="small muted" style={{ marginBottom: 2 }}>
        {label}
      </div>
      <div
        className="mono"
        style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1 }}
      >
        {currency ? "$" : ""}
        {NUM.format(value)}
      </div>
      {hint && (
        <div className="small muted" style={{ marginTop: 2 }}>
          {hint}
        </div>
      )}
    </div>
  );
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bp-section" style={{ marginBottom: 34 }}>
      <h2 style={{ fontSize: 19, marginBottom: 2 }}>{title}</h2>
      {subtitle && (
        <p className="muted small" style={{ marginBottom: 12 }}>
          {subtitle}
        </p>
      )}
      {children}
    </section>
  );
}

/**
 * El glifo de WhatsApp, de Simple Icons (CC0). Va inline y no como archivo
 * porque son doce apariciones en la misma pantalla: un <img> por fila serían
 * doce pedidos para dibujar el mismo camino.
 */
function WhatsAppGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
    </svg>
  );
}

/** El botón que el comercio realmente aprieta. Verde de WhatsApp, 8,1:1. */
function WhatsAppButton({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        padding: "8px 14px",
        borderRadius: 999,
        background: "#25D366",
        color: "#0B3D24",
        fontSize: 14,
        fontWeight: 600,
        textDecoration: "none",
        whiteSpace: "nowrap",
      }}
    >
      <WhatsAppGlyph />
      WhatsApp
    </a>
  );
}

/** +54 9 376 554-3923 → +54 9 376 554-•••• */
function maskPhone(formatted: string): string {
  return formatted.replace(/\d(?=\d{0,3}$)/g, "•");
}

function ClientTable({
  rows,
  business,
  showDays,
  stampsRequired,
  mask,
  tono = "extraño",
  columna,
}: {
  rows: PanelCard[];
  business: string;
  showDays?: boolean;
  stampsRequired?: number;
  mask?: boolean;
  /**
   * Qué dice el WhatsApp. A los mejores clientes no se les puede escribir
   * "hace rato no te vemos": son justamente los que más vienen, y recibir eso
   * del local donde comprás todas las semanas queda pésimo.
   */
  tono?: "extraño" | "cerca" | "mejor";
  /**
   * La columna propia de cada tipo. El panel mostraba sólo sellos, así que en
   * un comercio de puntos no se veían los puntos por ningún lado, y en uno de
   * gift card el saldo tampoco: el dueño no tenía forma de saber qué tenía cada
   * cliente sin abrir la base.
   */
  columna?: { titulo: string; valor: (r: PanelCard) => string };
}) {
  return (
    <div className="card" style={{ overflowX: "auto", padding: 0 }}>
      <table
        style={{ width: "100%", borderCollapse: "collapse", fontSize: 15 }}
      >
        <thead>
          <tr>
            <Th>Cliente</Th>
            <Th>Visitas</Th>
            {stampsRequired ? <Th>Sellos</Th> : null}
            {columna ? <Th>{columna.titulo}</Th> : null}
            {showDays ? <Th>Sin venir</Th> : null}
            <Th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const d = r.days_since_visit;
            const phone = r.phone;
            const name = r.name;
            const missing = stampsRequired ? stampsRequired - r.stamps : null;

            const nombre = name.split(" ")[0];
            const message =
              tono === "mejor"
                ? `Hola ${nombre}! Gracias por venir siempre a ${business}. Te queríamos avisar algo:`
                : missing !== null && tono === "cerca"
                  ? `Hola ${nombre}! Te ${missing === 1 ? "falta 1 sello" : `faltan ${missing} sellos`} para tu premio en ${business}. Te esperamos.`
                  : `Hola ${nombre}! Hace rato no te vemos por ${business}. Te esperamos.`;

            return (
              <tr
                key={r.serial}
                style={{ borderTop: "1px solid var(--border)" }}
              >
                <Td>
                  <div>{name}</div>
                  {phone && (
                    <div className="small muted mono">
                      {mask
                        ? maskPhone(formatPhoneAr(phone))
                        : formatPhoneAr(phone)}
                    </div>
                  )}
                </Td>
                <Td className="mono">{r.visits}</Td>
                {stampsRequired ? (
                  <Td className="mono">
                    {r.stamps}/{stampsRequired}
                  </Td>
                ) : null}
                {columna ? <Td className="mono">{columna.valor(r)}</Td> : null}
                {showDays ? (
                  <Td className="mono">{d !== null ? `${d} días` : "—"}</Td>
                ) : null}
                <Td>
                  {phone && (
                    <WhatsAppButton href={whatsappLink(phone, message)} />
                  )}
                </Td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}


// El servidor corre en UTC. Sin declarar la zona, un sello de las 22 aparecía
// con la hora y la fecha del día siguiente, y el comercio no reconocía su
// propia jornada.
const ZONA = "America/Argentina/Buenos_Aires";
const HORA = new Intl.DateTimeFormat("es-AR", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: ZONA,
});
const FECHA = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  timeZone: ZONA,
});

function MovementTable({
  rows,
  tipo,
  token,
  enCaptura,
}: {
  rows: PanelMovement[];
  tipo: ProgramType;
  token: string;
  /** En las capturas de la portada no va: es una acción, no información. */
  enCaptura: boolean;
}) {
  // Sólo se ofrece deshacer lo de las últimas 24 horas, que es lo mismo que
  // acepta el servidor. Mostrar el botón en una carga de la semana pasada sería
  // ofrecer algo que va a ser rechazado.
  const reciente = (iso: string) =>
    Date.now() - new Date(iso).getTime() < 24 * 3_600_000;
  return (
    <div className="card" style={{ overflowX: "auto", padding: 0 }}>
      <table
        style={{ width: "100%", borderCollapse: "collapse", fontSize: 15 }}
      >
        <thead>
          <tr>
            <Th>Cuándo</Th>
            <Th>Cliente</Th>
            <Th>Qué pasó</Th>
            <Th>Quién lo cargó</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m, i) => {
            const d = new Date(m.created_at);
            const sinIdentificar = m.empleado === "Sin identificar";
            return (
              <tr key={i} style={{ borderTop: "1px solid var(--border)" }}>
                <Td className="mono">
                  <div>{HORA.format(d)}</div>
                  <div className="small muted">{FECHA.format(d)}</div>
                </Td>
                <Td>{m.cliente}</Td>
                <Td>
                  {movimientoTexto(m, tipo)}
                  {m.amount_ars ? (
                    <div className="small muted mono">
                      ${NUM.format(Math.round(m.amount_ars))}
                    </div>
                  ) : null}
                  {!enCaptura &&
                    m.es_ultimo &&
                    reciente(m.created_at) &&
                    m.kind !== "adjust" && (
                      <div style={{ marginTop: 4 }}>
                        <DeshacerBoton
                          token={token}
                          serial={m.serial}
                          cliente={m.cliente}
                          queDice={movimientoTexto(m, tipo)}
                        />
                      </div>
                    )}
                </Td>
                <Td>
                  <span
                    style={
                      sinIdentificar ? { color: "var(--ink-3)" } : undefined
                    }
                  >
                    {m.empleado}
                  </span>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Th({ children }: { children?: React.ReactNode }) {
  return (
    <th
      style={{
        textAlign: "left",
        padding: "10px 14px",
        fontSize: 12,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        color: "var(--ink-3)",
        fontWeight: 600,
      }}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <td
      className={className}
      style={{ padding: "10px 14px", verticalAlign: "top" }}
    >
      {children}
    </td>
  );
}
