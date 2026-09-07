/**
 * El contraste de la tarjeta.
 *
 * Un comercio elige el color y nosotros decidimos si las letras van en blanco o
 * en negro. Si esa cuenta se equivoca, el resultado no es un detalle estético:
 * es una tarjeta que el cliente no puede leer en la caja, y nadie se entera
 * hasta que alguien se queja.
 *
 * WCAG pide 4,5:1 para texto normal. Estas pruebas comprueban que la elección
 * automática llegue a eso con los diez colores sugeridos y con los casos que
 * más se rompen: amarillo puro, blanco, negro y los grises del medio, que son
 * donde blanco y negro empatan.
 */

import {
  SUGERIDOS,
  textoLegible,
  contraste,
  normalizarHex,
  esHex,
  sePierdeEnLaLista,
  contrasteSuficiente,
  corregirContraste,
  BLANCO,
  NEGRO,
} from "../src/lib/colores";

let pass = 0, fail = 0;
function ok(name: string, cond: boolean, got?: unknown) {
  if (cond) pass++;
  else { fail++; console.log("  FALLO:", name, got === undefined ? "" : JSON.stringify(got)); }
}

// Los diez sugeridos tienen que dar contraste de sobra.
for (const c of SUGERIDOS) {
  const t = textoLegible(c.hex);
  const r = contraste(c.hex, t);
  ok(`${c.nombre} (${c.hex}) llega a 4,5:1`, r >= 4.5, Math.round(r * 100) / 100);
}

// Los casos que rompen cualquier cuenta ingenua.
const duros: Array<[string, string]> = [
  ["#FFFF00", NEGRO],   // amarillo puro: parece brillante y lo es
  ["#FFFFFF", NEGRO],
  ["#000000", BLANCO],
  ["#00FF00", NEGRO],   // verde puro: el ojo lo ve clarísimo
  ["#0000FF", BLANCO],  // azul puro: el ojo lo ve oscuro
];
for (const [fondo, esperado] of duros) {
  ok(`${fondo} → ${esperado === BLANCO ? "blanco" : "negro"}`, textoLegible(fondo) === esperado, textoLegible(fondo));
}

// Cualquier color, sin excepción, tiene que superar el mínimo con la elección
// automática. Se barre la rueda entera en vez de elegir ejemplos cómodos.
let peor = { hex: "", ratio: 99 };
for (let r = 0; r <= 255; r += 17) {
  for (let g = 0; g <= 255; g += 17) {
    for (let b = 0; b <= 255; b += 17) {
      const hex = "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
      const ratio = contraste(hex, textoLegible(hex));
      if (ratio < peor.ratio) peor = { hex, ratio };
    }
  }
}
// Ningún color puede dejar la tarjeta ilegible: 3:1 es el mínimo de WCAG para
// texto grande, y es el piso absoluto que ninguna elección puede perforar.
ok(`el peor color de la rueda llega a 3:1 (${peor.hex})`, peor.ratio >= 3, Math.round(peor.ratio * 100) / 100);

// Y el que no llega a 4,5 tiene que quedar señalado, no disimulado.
ok("el peor color se marca como insuficiente", !contrasteSuficiente(peor.hex), peor.hex);

// La corrección sugerida sí tiene que llegar, y sin irse a otro color.
{
  const arreglado = corregirContraste(peor.hex);
  ok(`corregir ${peor.hex} → ${arreglado} llega al mínimo`, contrasteSuficiente(arreglado), contraste(arreglado, textoLegible(arreglado)));
  ok("un color que ya cumple no se toca", corregirContraste("#241633") === "#241633");
}

// Y la corrección tiene que funcionar en TODA la franja problemática, no sólo
// en el peor caso.
{
  let fallos = 0;
  for (let r = 0; r <= 255; r += 17)
    for (let g = 0; g <= 255; g += 17)
      for (let b = 0; b <= 255; b += 17) {
        const hex = "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
        if (!contrasteSuficiente(corregirContraste(hex))) fallos++;
      }
  ok("la corrección alcanza el mínimo en toda la rueda", fallos === 0, fallos);
}

// Normalización de lo que puede escribir un navegador o una persona.
ok("acepta con numeral", normalizarHex("#241633") === "#241633");
ok("acepta sin numeral", normalizarHex("241633") === "#241633");
ok("pasa a mayúsculas", normalizarHex("#aabbcc") === "#AABBCC");
ok("limpia espacios", normalizarHex("  #241633  ") === "#241633");
ok("rechaza corto", normalizarHex("#abc") === null);
ok("rechaza basura", normalizarHex("rojo") === null);
ok("rechaza inyección", normalizarHex("#241633; drop table") === null);
ok("esHex coincide", esHex("#241633") && !esHex("nope"));

// El aviso del color muy claro.
ok("blanco se pierde en la lista", sePierdeEnLaLista("#FFFFFF") === true);
ok("crema se pierde", sePierdeEnLaLista("#F8F4EE") === true);
ok("violeta no se pierde", sePierdeEnLaLista("#241633") === false);

console.log(`\n${pass} pasaron, ${fail} fallaron`);
if (fail > 0) process.exit(1);
