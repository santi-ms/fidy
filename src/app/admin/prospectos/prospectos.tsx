"use client";

/**
 * La lista de prospectos, con los botones para contactarlos.
 *
 * Tres decisiones:
 *
 * · **El mensaje es de cada uno.** Se guarda en el navegador, no en la base:
 *   Santi firma "Santi" y el socio firma con el suyo. Lo que sí es compartido
 *   es el estado —a quién ya se le escribió— porque eso es lo que evita que
 *   los dos le escriban al mismo local el mismo día.
 *
 * · **WhatsApp lleva el mensaje puesto; Instagram no puede.** Instagram no
 *   acepta texto prefabricado en el link del chat, así que el botón abre el
 *   chat y hay otro para copiar el mensaje. Es un paso más y no hay forma de
 *   sacarlo.
 *
 * · **Marcar es un click.** Apretar "WhatsApp" o "Mensaje" ya lo pasa a
 *   "contactado" con tu nombre. Si hubiera que volver y elegirlo en un menú,
 *   no se marcaría nunca, y el socio le escribiría de nuevo.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { ESTADOS, type Estado, type Fuente, type Prospecto } from "@/lib/prospectos";

const PLANTILLA_WA =
  "Hola {nombre}! Soy {yo}, de Fidy 👋\n\n" +
  "Cambiamos la tarjetita de sellos de cartón por una digital que el cliente guarda en el celular, " +
  "sin instalar ninguna app: se agrega a Google Wallet o Apple Wallet.\n\n" +
  "La podés probar gratis con tus primeros 10 clientes en {sitio}/registro, la armás vos en dos minutos. " +
  "¿Te muestro cómo quedaría la de ustedes?";

const PLANTILLA_IG =
  "Hola! Soy {yo}, de Fidy 👋 Hacemos tarjetas de fidelidad digitales para comercios: " +
  "el cliente la guarda en Google Wallet o Apple Wallet, sin app. " +
  "Se prueba gratis en {sitio}/registro. ¿Tenés local en Argentina?";

const MOSTRAR = 250;

export function Prospectos({
  inicial,
  quien,
  sitio,
}: {
  inicial: Prospecto[];
  quien: string;
  sitio: string;
}) {
  const [lista, setLista] = useState(inicial);
  const [fuente, setFuente] = useState<Fuente | "todas">("todas");
  const [estado, setEstado] = useState<Estado | "todos">("todos");
  const [rubro, setRubro] = useState("todos");
  const [pais, setPais] = useState("todos");
  const [busca, setBusca] = useState("");
  const [plantillaWa, setPlantillaWa] = useState(PLANTILLA_WA);
  const [plantillaIg, setPlantillaIg] = useState(PLANTILLA_IG);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // La plantilla es personal: se guarda en este navegador. Envuelto porque en
  // modo privado o con los datos bloqueados, leer localStorage tira.
  useEffect(() => {
    try {
      const wa = localStorage.getItem("prospectos.wa");
      const ig = localStorage.getItem("prospectos.ig");
      if (wa) setPlantillaWa(wa);
      if (ig) setPlantillaIg(ig);
    } catch {}
  }, []);
  const guardarPlantilla = (k: "wa" | "ig", v: string) => {
    if (k === "wa") setPlantillaWa(v);
    else setPlantillaIg(v);
    try {
      localStorage.setItem(`prospectos.${k}`, v);
    } catch {}
  };

  const rubros = useMemo(
    () => Array.from(new Set(lista.map((p) => p.rubro).filter(Boolean) as string[])).sort(),
    [lista],
  );
  const paises = useMemo(
    () => Array.from(new Set(lista.map((p) => p.pais_pista ?? "?"))).sort(),
    [lista],
  );

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return lista.filter(
      (p) =>
        (fuente === "todas" || p.fuente === fuente) &&
        (estado === "todos" || p.estado === estado) &&
        (rubro === "todos" || p.rubro === rubro) &&
        (pais === "todos" || (p.pais_pista ?? "?") === pais) &&
        (!q ||
          p.nombre.toLowerCase().includes(q) ||
          (p.telefono ?? "").includes(q) ||
          (p.instagram ?? "").includes(q) ||
          (p.notas ?? "").toLowerCase().includes(q)),
    );
  }, [lista, fuente, estado, rubro, pais, busca]);

  const primerNombre = (p: Prospecto) =>
    p.fuente === "instagram" ? "" : p.nombre.split(/[|·(\-–]/)[0].trim();

  const mensaje = (p: Prospecto) =>
    (p.fuente === "instagram" ? plantillaIg : plantillaWa)
      .replace(/\{nombre\}/g, primerNombre(p))
      .replace(/\{yo\}/g, quien.split(" ")[0])
      .replace(/\{sitio\}/g, sitio.replace(/^https?:\/\//, ""))
      .replace(/ !/g, "!");

  async function guardar(id: string, cambios: { estado?: Estado; notas?: string }) {
    // Se cambia en pantalla primero: el que está apretando no espera a Neon.
    setLista((l) =>
      l.map((p) =>
        p.id === id
          ? {
              ...p,
              ...cambios,
              contactado_por:
                cambios.estado && cambios.estado !== "nuevo"
                  ? quien
                  : cambios.estado === "nuevo"
                    ? null
                    : p.contactado_por,
              contactado_at:
                cambios.estado && cambios.estado !== "nuevo"
                  ? new Date().toISOString()
                  : cambios.estado === "nuevo"
                    ? null
                    : p.contactado_at,
            }
          : p,
      ),
    );
    try {
      const res = await fetch("/api/admin/prospectos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...cambios }),
      });
      if (!res.ok) setAviso("No se pudo guardar el cambio. Recargá la página.");
    } catch {
      setAviso("Sin conexión: el cambio no se guardó. Recargá la página.");
    }
  }

  /** Apretar el botón de contacto ya marca como contactado, si estaba sin contactar. */
  function contactar(p: Prospecto) {
    if (p.estado === "nuevo") guardar(p.id, { estado: "contactado" });
  }

  async function copiar(p: Prospecto) {
    try {
      await navigator.clipboard.writeText(mensaje(p));
      setCopiado(p.id);
      setTimeout(() => setCopiado(null), 1500);
    } catch {
      setAviso("No se pudo copiar. Seleccioná el mensaje de arriba y copialo a mano.");
    }
  }

  return (
    <>
      {/* --- Mensajes ------------------------------------------------------ */}
      <section className="admin-block">
        <h2>Tus mensajes</h2>
        <p className="small muted" style={{ margin: "0 0 10px" }}>
          Se guardan en este navegador, así cada uno firma con su nombre. Podés
          usar <code>{"{nombre}"}</code>, <code>{"{yo}"}</code> y <code>{"{sitio}"}</code>.
        </p>
        <div className="prospectos-plantillas">
          <label>
            <span className="small muted">WhatsApp (va escrito en el chat)</span>
            <textarea
              rows={5}
              value={plantillaWa}
              onChange={(e) => guardarPlantilla("wa", e.target.value)}
            />
          </label>
          <label>
            <span className="small muted">Instagram (se copia y se pega en el mensaje directo)</span>
            <textarea
              rows={5}
              value={plantillaIg}
              onChange={(e) => guardarPlantilla("ig", e.target.value)}
            />
          </label>
        </div>
      </section>

      {/* --- Filtros ------------------------------------------------------- */}
      <section className="admin-block">
        <div className="prospectos-filtros">
          <input
            type="search"
            placeholder="Buscar por nombre, teléfono, usuario o nota…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          <select value={fuente} onChange={(e) => setFuente(e.target.value as Fuente | "todas")}>
            <option value="todas">Maps e Instagram</option>
            <option value="maps">Sólo Google Maps (WhatsApp)</option>
            <option value="instagram">Sólo Instagram</option>
          </select>
          <select value={estado} onChange={(e) => setEstado(e.target.value as Estado | "todos")}>
            <option value="todos">Todos los estados</option>
            {ESTADOS.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
              </option>
            ))}
          </select>
          <select value={rubro} onChange={(e) => setRubro(e.target.value)}>
            <option value="todos">Todos los rubros</option>
            {rubros.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          {(fuente === "instagram" || fuente === "todas") && (
            <select value={pais} onChange={(e) => setPais(e.target.value)}>
              <option value="todos">Cualquier país (pista)</option>
              {paises.map((p) => (
                <option key={p} value={p}>
                  {p === "?" ? "Sin pista de país" : p}
                </option>
              ))}
            </select>
          )}
        </div>
        <p className="small muted" style={{ margin: "10px 0 0" }}>
          {filtrados.length === lista.length
            ? `${lista.length} prospectos`
            : `${filtrados.length} de ${lista.length}`}
          {filtrados.length > MOSTRAR && ` · se muestran los primeros ${MOSTRAR}, afiná el filtro`}
        </p>
        {aviso && (
          <p className="error" role="alert" style={{ marginTop: 8 }}>
            {aviso}
          </p>
        )}
      </section>

      {/* --- La lista ------------------------------------------------------ */}
      <section className="admin-block">
        <div className="admin-table-wrap">
          <table className="admin-table prospectos-tabla">
            <thead>
              <tr>
                <th>Quién</th>
                <th>Contactar</th>
                <th>Estado</th>
                <th>Notas</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.slice(0, MOSTRAR).map((p) => (
                <Fila
                  key={p.id}
                  p={p}
                  copiado={copiado === p.id}
                  onContactar={() => contactar(p)}
                  onCopiar={() => copiar(p)}
                  onEstado={(e) => guardar(p.id, { estado: e })}
                  onNotas={(n) => guardar(p.id, { notas: n })}
                  mensaje={mensaje(p)}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Importar
        onListo={(msg) => {
          setAviso(msg);
          // La lista nueva se ve al recargar: es más simple y más honesto que
          // fundir dos listas en el navegador.
        }}
      />
    </>
  );
}

function Fila({
  p,
  copiado,
  mensaje,
  onContactar,
  onCopiar,
  onEstado,
  onNotas,
}: {
  p: Prospecto;
  copiado: boolean;
  mensaje: string;
  onContactar: () => void;
  onCopiar: () => void;
  onEstado: (e: Estado) => void;
  onNotas: (n: string) => void;
}) {
  const [notas, setNotas] = useState(p.notas ?? "");
  const guardadas = useRef(p.notas ?? "");

  return (
    <tr className={`prospecto-${p.estado}`}>
      <td>
        <b>{p.fuente === "instagram" ? `@${p.instagram}` : p.nombre}</b>
        <span className="sub">
          {p.fuente === "maps" ? (
            <>
              {p.rubro ?? "Comercio"}
              {p.ciudad && ` · ${p.ciudad}`}
              {p.telefono && (
                <>
                  {" · "}
                  <a href={`tel:${p.whatsapp ? "+" + p.whatsapp : p.telefono}`}>{p.telefono}</a>
                </>
              )}
            </>
          ) : (
            <>
              Instagram · {p.pais_pista ? `parece de ${p.pais_pista}` : "país desconocido"}
              {p.rubro && ` · ${p.rubro}`}
            </>
          )}
        </span>
      </td>
      <td className="prospectos-botones">
        {p.fuente === "maps" && p.whatsapp && (
          <a
            className="btn btn-accent"
            href={`https://wa.me/${p.whatsapp}?text=${encodeURIComponent(mensaje)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onContactar}
          >
            WhatsApp
          </a>
        )}
        {p.fuente === "instagram" && p.instagram && (
          <>
            <a
              className="btn btn-accent"
              href={`https://ig.me/m/${p.instagram}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onContactar}
            >
              Mensaje
            </a>
            <button type="button" className="btn btn-ghost" onClick={onCopiar}>
              {copiado ? "Copiado" : "Copiar texto"}
            </button>
            <a
              className="btn btn-ghost"
              href={`https://www.instagram.com/${p.instagram}/`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Perfil
            </a>
          </>
        )}
      </td>
      <td>
        <select value={p.estado} onChange={(e) => onEstado(e.target.value as Estado)}>
          {ESTADOS.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nombre}
            </option>
          ))}
        </select>
        {p.contactado_por && (
          <span className="sub">
            {p.contactado_por}
            {p.contactado_at &&
              ` · ${new Date(p.contactado_at).toLocaleDateString("es-AR", {
                day: "numeric",
                month: "short",
              })}`}
          </span>
        )}
      </td>
      <td>
        <input
          value={notas}
          placeholder="Qué dijo, cuándo volver…"
          onChange={(e) => setNotas(e.target.value)}
          onBlur={() => {
            if (notas !== guardadas.current) {
              guardadas.current = notas;
              onNotas(notas);
            }
          }}
          maxLength={500}
        />
      </td>
    </tr>
  );
}

/* -------------------------------------------------------------------------- */
/*  Subir una lista                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Un CSV, del formato que sale del scraper: `nombre,telefono[,rubro]` para
 * Maps, o una columna `username` para Instagram. El archivo se lee acá, en el
 * navegador, y se manda como filas: así el servidor no tiene que adivinar
 * separadores ni codificaciones, y el error se ve antes de subir nada.
 */
function Importar({ onListo }: { onListo: (msg: string) => void }) {
  const [fuente, setFuente] = useState<Fuente>("maps");
  const [rubro, setRubro] = useState("");
  const [ciudad, setCiudad] = useState("Posadas");
  const [subiendo, setSubiendo] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);

  async function subir(archivo: File) {
    setSubiendo(true);
    setResultado(null);
    try {
      const texto = await archivo.text();
      const filas = leerCsv(texto);
      if (filas.length === 0) {
        setResultado("El archivo está vacío o no tiene encabezado.");
        return;
      }
      const cuerpo = filas.map((f) => ({
        nombre: f.nombre ?? f.name ?? f.username ?? f.usuario ?? "",
        telefono: f.telefono ?? f.phone ?? f.tel ?? undefined,
        instagram: f.username ?? f.usuario ?? f.instagram ?? undefined,
        rubro: f.rubro ?? f.categoria ?? undefined,
      }));
      const res = await fetch("/api/admin/prospectos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fuente,
          rubro: rubro.trim() || undefined,
          ciudad: fuente === "maps" ? ciudad.trim() || undefined : undefined,
          filas: cuerpo,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        nuevos?: number;
        repetidos?: number;
        sinClave?: number;
      };
      if (!data.ok) {
        setResultado(data.error ?? "No se pudo subir.");
        return;
      }
      const msg = `Listo: ${data.nuevos} nuevos, ${data.repetidos} ya estaban, ${data.sinClave} sin teléfono o usuario. Recargá la página para verlos.`;
      setResultado(msg);
      onListo(msg);
    } catch {
      setResultado("No se pudo leer el archivo.");
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <section className="admin-block">
      <h2>Subir una lista nueva</h2>
      <p className="small muted" style={{ margin: "0 0 12px", maxWidth: "60ch" }}>
        Un CSV con columnas <code>nombre,telefono</code> (y <code>rubro</code> si lo tiene)
        para Google Maps, o una columna <code>username</code> para Instagram. Los que ya
        están no se duplican ni pierden su estado.
      </p>
      <div className="prospectos-filtros">
        <select value={fuente} onChange={(e) => setFuente(e.target.value as Fuente)}>
          <option value="maps">Google Maps (nombre y teléfono)</option>
          <option value="instagram">Instagram (usuarios)</option>
        </select>
        <input
          placeholder="Rubro para todos (opcional): Barbería"
          value={rubro}
          onChange={(e) => setRubro(e.target.value)}
        />
        {fuente === "maps" && (
          <input placeholder="Ciudad" value={ciudad} onChange={(e) => setCiudad(e.target.value)} />
        )}
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={subiendo}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) subir(f);
            e.target.value = "";
          }}
        />
      </div>
      {resultado && (
        <p className="small" style={{ marginTop: 10 }}>
          {resultado}
        </p>
      )}
    </section>
  );
}

/** CSV chico y sin sorpresas: encabezado, comas, comillas dobles. */
function leerCsv(texto: string): Array<Record<string, string>> {
  const lineas = texto.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lineas.length < 2) return [];
  const partir = (l: string) => {
    const out: string[] = [];
    let cur = "";
    let dentro = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '"') {
        if (dentro && l[i + 1] === '"') {
          cur += '"';
          i++;
        } else dentro = !dentro;
      } else if (c === "," && !dentro) {
        out.push(cur);
        cur = "";
      } else cur += c;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };
  const cab = partir(lineas[0]).map((h) => h.toLowerCase());
  return lineas.slice(1).map((l) => {
    const vals = partir(l);
    const fila: Record<string, string> = {};
    cab.forEach((h, i) => {
      if (vals[i] !== undefined && vals[i] !== "") fila[h] = vals[i];
    });
    return fila;
  });
}
