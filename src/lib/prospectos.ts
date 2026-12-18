/**
 * Prospectos: la lista de a quién salir a vender.
 *
 * Dos fuentes, a propósito distintas:
 *
 *   · `maps`: comercios relevados de Google Maps con teléfono. Se los contacta
 *     por WhatsApp, con un mensaje ya escrito.
 *   · `instagram`: usuarios que siguen a páginas parecidas a Fidy. Se los
 *     contacta por mensaje directo, que no se puede prefabricar: el botón abre
 *     el chat y el mensaje se copia aparte.
 *
 * Todo el estado —quién fue contactado, por quién, qué contestó— está en la
 * base y no en el navegador, porque son dos personas vendiendo a la vez. La
 * plantilla del mensaje sí queda en el navegador de cada uno: cada uno firma
 * con su nombre.
 */

import { sql } from "./db";

export type Fuente = "maps" | "instagram";
export type Estado = "nuevo" | "contactado" | "interesado" | "descartado" | "cliente";

export const ESTADOS: Array<{ id: Estado; nombre: string }> = [
  { id: "nuevo", nombre: "Sin contactar" },
  { id: "contactado", nombre: "Contactado" },
  { id: "interesado", nombre: "Interesado" },
  { id: "descartado", nombre: "Descartado" },
  { id: "cliente", nombre: "Cliente" },
];

export interface Prospecto {
  id: string;
  fuente: Fuente;
  nombre: string;
  telefono: string | null;
  whatsapp: string | null;
  instagram: string | null;
  rubro: string | null;
  ciudad: string | null;
  pais_pista: string | null;
  estado: Estado;
  notas: string | null;
  contactado_por: string | null;
  contactado_at: string | null;
}

export async function listarProspectos(): Promise<Prospecto[]> {
  return (await sql()`
    select id, fuente, nombre, telefono, whatsapp, instagram, rubro, ciudad,
           pais_pista, estado, notas, contactado_por, contactado_at
      from prospectos
     -- Primero los de Maps: son de Posadas, tienen teléfono y se contactan con
     -- un click. Instagram va después, porque la mayoría ni siquiera parece
     -- del país.
     order by (fuente = 'maps') desc, rubro nulls last, nombre
  `) as Prospecto[];
}

/**
 * Cambia el estado o las notas. Si el estado cambia, queda quién y cuándo:
 * es la única forma de que el socio sepa que ese ya tiene dueño.
 *
 * Pasar a "contactado" SÓLO entra si todavía estaba sin contactar. La lista
 * que tiene cada uno en el celular es una foto de cuando abrió la página: si
 * el socio le escribió a ese local hace veinte minutos, vos lo seguís viendo
 * libre, apretás WhatsApp, y sin esto tu clic le borraba el nombre y la fecha
 * al socio y le escribías de nuevo. Ahora el servidor contesta quién lo tiene.
 */
export async function guardarProspecto(
  id: string,
  cambios: { estado?: Estado; notas?: string },
  quien: string,
): Promise<{ ok: true } | { ok: false; motivo: "no-existe" | "ya-tiene-dueno"; de?: string; cuando?: string }> {
  if (cambios.estado === "contactado") {
    const actual = (await sql()`
      select estado, contactado_por, contactado_at from prospectos where id = ${id}
    `) as Array<{ estado: Estado; contactado_por: string | null; contactado_at: string | null }>;
    if (!actual[0]) return { ok: false, motivo: "no-existe" };
    if (actual[0].estado !== "nuevo" && actual[0].contactado_por && actual[0].contactado_por !== quien) {
      return {
        ok: false,
        motivo: "ya-tiene-dueno",
        de: actual[0].contactado_por,
        cuando: actual[0].contactado_at ?? undefined,
      };
    }
  }

  const filas = (await sql()`
    update prospectos
       set estado = coalesce(${cambios.estado ?? null}::text, estado),
           notas  = coalesce(${cambios.notas ?? null}::text, notas),
           contactado_por = case
             when ${cambios.estado ?? null}::text is not null
                  and ${cambios.estado ?? null}::text <> 'nuevo' then ${quien}
             when ${cambios.estado ?? null}::text = 'nuevo' then null
             else contactado_por
           end,
           contactado_at = case
             when ${cambios.estado ?? null}::text is not null
                  and ${cambios.estado ?? null}::text <> 'nuevo' then now()
             when ${cambios.estado ?? null}::text = 'nuevo' then null
             else contactado_at
           end
     where id = ${id}
    returning id
  `) as unknown[];
  return filas.length > 0 ? { ok: true } : { ok: false, motivo: "no-existe" };
}

/**
 * Lo que cambió desde una fecha, para ponerse al día sin bajar todo.
 *
 * Lo pide la pantalla cada vez que vuelve al frente (después de WhatsApp, por
 * ejemplo): así lo que marcó el socio aparece solo, sin recargar y sin perder
 * los filtros. Se compara por `contactado_at` porque es lo que cambia cuando
 * alguien marca; las notas viajan en la misma fila.
 */
export async function cambiadosDesde(desde: string): Promise<Prospecto[]> {
  return (await sql()`
    select id, fuente, nombre, telefono, whatsapp, instagram, rubro, ciudad,
           pais_pista, estado, notas, contactado_por, contactado_at
      from prospectos
     where contactado_at > ${desde}::timestamptz
  `) as Prospecto[];
}

/* -------------------------------------------------------------------------- */
/*  Importar                                                                   */
/* -------------------------------------------------------------------------- */

export interface FilaImportada {
  nombre: string;
  telefono?: string;
  instagram?: string;
  rubro?: string;
}

/**
 * El número listo para wa.me: sólo dígitos, con el 9 que los celulares
 * argentinos llevan después del 54. Un fijo de Posadas ("376 4xx-xxxx") no
 * tiene WhatsApp casi nunca; se manda igual con el 9, que es lo que WhatsApp
 * espera para cualquier número argentino, y si no existe el chat no abre.
 */
export function aWhatsapp(telefono: string): string | null {
  const crudo = telefono.trim();
  const d = crudo.replace(/\D/g, "");
  // Menos de diez dígitos no es un teléfono argentino, y "+54 00000000" es lo
  // que Google muestra cuando el comercio no cargó ninguno.
  if (d.length < 10 || /^\d*0{7,}$/.test(d)) return null;

  // Con "+" adelante trae el país: se respeta. Un +34 es España y se queda
  // en España. Lo único que se toca es el 9 de los celulares argentinos.
  if (crudo.startsWith("+")) {
    if (d.startsWith("54") && !d.startsWith("549")) return "549" + d.slice(2);
    return d;
  }

  // Sin "+", es un número escrito a la argentina: "0376 15 400-1234",
  // "376 4001234". Se le saca el 0 de área y el 15, y se le pone 549.
  const local = d.replace(/^0/, "").replace(/^(\d{2,4})15(\d{6,8})$/, "$1$2");
  return "549" + local;
}

/**
 * Una pista del país, sacada del nombre de usuario de Instagram.
 *
 * Es una adivinanza y se muestra como tal. Sirve para una sola cosa: mirar
 * primero a los que podrían ser de acá, porque Fidy cobra en pesos por
 * Mercado Pago Argentina y a un local de Panamá no le sirve.
 */
export function pistaDePais(usuario: string): string | null {
  const u = usuario.toLowerCase();
  const reglas: Array<[RegExp, string]> = [
    [/(^|[._])(ar|arg|argentina|baires|bsas|cba|mdq|rosario|posadas|misiones)([._]|$)|argentin|\.ar$|_ar$/, "Argentina"],
    [/pty|panama|507|chiriqui|azuero|boquete|pedasi|tonosi/, "Panamá"],
    [/\.co$|_co$|colombia|bogota|bta|medellin|cali|ctg|cartagena|pereira|barranquilla|bucaramanga|turbaco/, "Colombia"],
    [/\.mx$|_mx$|mexico|gdl|qro|cdmx|monterrey|tijuana|_tj$|chiapas|orizaba|vhsa|mzt|talca_|slp|zacatecas|mxli/, "México"],
    [/\.ec$|_ec$|ecuador|quito|guayaquil|ambato|manta|portoviejo/, "Ecuador"],
    [/\.pe$|_pe$|peru|lima|piura|piurana/, "Perú"],
    [/\.cl$|_cl$|chile|santiago|stgo|talca/, "Chile"],
    [/\.ve$|_ve$|venezuela|caracas|ccs|zulia|apure|chuao|maracaibo/, "Venezuela"],
    [/(^|[._])pr([._]|$)|puertorico|_pr$|pr$/, "Puerto Rico"],
    [/\.uy$|_uy$|uruguay|montevideo/, "Uruguay"],
    [/\.py$|_py$|paraguay/, "Paraguay"],
    [/\.br$|brasil|brazil/, "Brasil"],
    [/\.es$|espana|madrid|barcelona/, "España"],
    [/nyc|usa|miami|texas|florida/, "EE. UU."],
  ];
  for (const [re, pais] of reglas) if (re.test(u)) return pais;
  return null;
}

/**
 * Suma filas sin pisar nada. La clave por fuente hace que el mismo CSV subido
 * dos veces no duplique, y el `do nothing` hace que un prospecto que ya se
 * contactó conserve su estado aunque vuelva a venir en una lista nueva.
 */
export async function importarProspectos(
  fuente: Fuente,
  filas: FilaImportada[],
  opts: { rubro?: string; ciudad?: string } = {},
): Promise<{ nuevos: number; repetidos: number; sinClave: number }> {
  // Se arma todo en memoria y se manda en UNA consulta con unnest: cada viaje
  // a Neon es un pedido HTTP, y mil novecientas filas de a una son minutos,
  // más que lo que Vercel deja correr a una función.
  const claves: string[] = [];
  const nombres: string[] = [];
  const telefonos: Array<string | null> = [];
  const whatsapps: Array<string | null> = [];
  const instagrams: Array<string | null> = [];
  const rubros: Array<string | null> = [];
  const pistas: Array<string | null> = [];
  const vistas = new Set<string>();
  let sinClave = 0;

  for (const f of filas) {
    const nombre = (f.nombre ?? "").trim().slice(0, 120);
    const rubro = (f.rubro?.trim() || opts.rubro || null)?.slice(0, 60) ?? null;

    if (fuente === "maps") {
      const telefono = (f.telefono ?? "").trim().slice(0, 40) || null;
      const whatsapp = telefono ? aWhatsapp(telefono) : null;
      if (!whatsapp || !nombre || vistas.has(whatsapp)) {
        sinClave++;
        continue;
      }
      vistas.add(whatsapp);
      claves.push(whatsapp);
      nombres.push(nombre);
      telefonos.push(telefono);
      whatsapps.push(whatsapp);
      instagrams.push(null);
      rubros.push(rubro);
      pistas.push(null);
    } else {
      const usuario =
        (f.instagram ?? f.nombre ?? "").trim().replace(/^@/, "").toLowerCase().slice(0, 60) || null;
      if (!usuario || vistas.has(usuario)) {
        sinClave++;
        continue;
      }
      vistas.add(usuario);
      claves.push(usuario);
      nombres.push(usuario);
      telefonos.push(null);
      whatsapps.push(null);
      instagrams.push(usuario);
      rubros.push(rubro);
      pistas.push(pistaDePais(usuario));
    }
  }

  if (claves.length === 0) return { nuevos: 0, repetidos: 0, sinClave };

  const r = (await sql()`
    insert into prospectos
      (fuente, clave, nombre, telefono, whatsapp, instagram, rubro, ciudad, pais_pista)
    select ${fuente}, c, n, t, w, i, r, ${opts.ciudad ?? null}, p
      from unnest(
        ${claves}::text[], ${nombres}::text[], ${telefonos}::text[], ${whatsapps}::text[],
        ${instagrams}::text[], ${rubros}::text[], ${pistas}::text[]
      ) as filas(c, n, t, w, i, r, p)
    on conflict (fuente, clave) do nothing
    returning id
  `) as unknown[];

  return { nuevos: r.length, repetidos: claves.length - r.length, sinClave };
}
