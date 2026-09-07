import { applyPurchase, checkScanAllowed, resolveTier, nextTierGap, cardFace, pushMessage, necesitaMonto } from "../src/lib/loyalty";
import { normalizePhoneAr, formatPhoneAr, slugify } from "../src/lib/ids";

let pass = 0, fail = 0;
function ok(name: string, cond: boolean, got?: unknown) {
  if (cond) { pass++; } else { fail++; 

console.log("  FALLO:", name, "->", JSON.stringify(got)); }
}

const stampProg: any = { id:"p", business_id:"b", type:"stamps", name:"Cafe", active:true,
  stamps_required:10, reward_text:"un cafe gratis", points_per_unit:null, tiers:null,
  monthly_price_ars:null, monthly_quota:null, initial_balance:null,
  min_minutes_between_scans:30, max_stamps_per_day:2, google_class_id:null, description:null };

const baseCard: any = { stamps:0, points:0, balance:0, redeemed_count:0, total_spent:0 };

// --- sellos ---
let r = applyPurchase({ card:{...baseCard, stamps:6}, program:stampProg });
ok("sello 7/10", r.stamps===7 && !r.rewardEarned && r.message==="Te faltan 3 sellos", r);

r = applyPurchase({ card:{...baseCard, stamps:9}, program:stampProg });
ok("completa y reinicia", r.stamps===0 && r.rewardEarned && r.redeemed_count===1, r);

r = applyPurchase({ card:{...baseCard, stamps:8}, program:stampProg });
ok("falta 1 singular", r.message==="Te falta 1 sello", r);

r = applyPurchase({ card:{...baseCard, stamps:9}, program:stampProg, stamps:12 });
ok("multiples premios arrastra resto", r.stamps===1 && r.redeemed_count===2, r);

// --- puntos ---
const pointsProg = { ...stampProg, type:"points", points_per_unit:0.5 };
r = applyPurchase({ card:baseCard, program:pointsProg, amount:3000 });
ok("puntos 0.5x3000=1500", r.points===1500, r);

// --- cashback con niveles ---
const cbProg = { ...stampProg, type:"cashback",
  tiers:[{name:"Bronce",threshold:0,value:5},{name:"Plata",threshold:50000,value:8},{name:"Oro",threshold:150000,value:12}] };
r = applyPurchase({ card:{...baseCard, total_spent:60000}, program:cbProg, amount:10000 });
ok("cashback Plata 8% de 10000=800", r.balance===800 && r.tier==="Plata", r);

ok("tier bajo umbral", resolveTier(cbProg.tiers, 0)?.name==="Bronce");
ok("tier alto", resolveTier(cbProg.tiers, 200000)?.name==="Oro");
const gap = nextTierGap(cbProg.tiers, 40000);
ok("gap a Plata", gap?.tier.name==="Plata" && gap?.missing===10000, gap);
ok("sin gap en tope", nextTierGap(cbProg.tiers, 999999)===null);

// --- gift card ---
r = applyPurchase({ card:{...baseCard, balance:5000}, program:{...stampProg, type:"giftcard"}, amount:1200 });
ok("giftcard descuenta", r.balance===3800, r);
r = applyPurchase({ card:{...baseCard, balance:500}, program:{...stampProg, type:"giftcard"}, amount:9000 });
ok("giftcard no va negativo", r.balance===0, r);

// --- antifraude ---
const now = new Date("2026-09-03T12:00:00Z");
ok("bloquea muy seguido", checkScanAllowed({ program:stampProg, lastScanAt:new Date("2026-09-03T11:50:00Z"), stampsToday:1, now }).ok===false);
ok("permite pasados 30min", checkScanAllowed({ program:stampProg, lastScanAt:new Date("2026-09-03T11:20:00Z"), stampsToday:1, now }).ok===true);
ok("bloquea limite diario", checkScanAllowed({ program:stampProg, lastScanAt:null, stampsToday:2, now }).ok===false);
ok("primera vez ok", checkScanAllowed({ program:stampProg, lastScanAt:null, stampsToday:0, now }).ok===true);

// --- cara de la tarjeta ---
const face = cardFace({...baseCard, stamps:7, serial:"ABC"} as any, stampProg);
ok("cara sellos", face.primaryValue==="7 de 10" && face.secondaryValue==="3", face);

// --- telefonos argentinos ---
const phones: [string,string|null][] = [
  ["11 2345-6789", "+5491123456789"],
  ["(011) 15 2345 6789", "+5491123456789"],
  ["01115 2345 6789", "+5491123456789"],
  ["+54 9 11 2345 6789", "+5491123456789"],
  ["+541123456789", "+5491123456789"],
  ["005491123456789", "+5491123456789"],
  ["351 155 12 3456", "+5493515123456"],
  ["2604 12-3456", "+5492604123456"],
  ["123", null],
];
for (const [input, want] of phones) {
  const got = normalizePhoneAr(input);
  ok(`tel ${input}`, got===want, got);
}
// El corte del código de área cambia según la zona: 2 dígitos en el 11,
// 3 en las capitales grandes, 4 en el interior profundo.
const formatos: [string, string][] = [
  ["+5491123456789", "+54 9 11 2345-6789"],   // CABA, área de 2
  ["+5493515123456", "+54 9 351 512-3456"],   // Córdoba, área de 3
  ["+5493756600000", "+54 9 3756 60-0000"],   // Eldorado, área de 4
  ["+5492604123456", "+54 9 260 412-3456"],   // San Rafael, área de 3
  ["+5492215551234", "+54 9 221 555-1234"],   // La Plata, área de 3
];
for (const [input, want] of formatos) {
  ok(`formato ${input}`, formatPhoneAr(input)===want, formatPhoneAr(input));
}
ok("slug", slugify("Café Martínez — Palermo")==="cafe-martinez-palermo", slugify("Café Martínez — Palermo"));

/* ==========================================================================
   Los seis tipos de programa
   --------------------------------------------------------------------------
   Hasta acá sólo estaba probado el de sellos, que es el único camino que
   alguien había recorrido entero. Esta tanda cubre los seis y encodea el
   comportamiento CORRECTO, no el que había: varios de estos casos fallaban
   antes de los arreglos de la auditoría.
   ========================================================================== */

const tiers = [
  { name: "Bronce", threshold: 50000, value: 5 },
  { name: "Plata", threshold: 150000, value: 10 },
];

const progs: Record<string, any> = {
  stamps: stampProg,
  points: { ...stampProg, type: "points", points_per_unit: 0.5, stamps_required: null },
  discount: { ...stampProg, type: "discount", tiers, stamps_required: null },
  cashback: { ...stampProg, type: "cashback", tiers, stamps_required: null },
  membership: { ...stampProg, type: "membership", name: "Corte libre", monthly_quota: 4, stamps_required: null },
  giftcard: { ...stampProg, type: "giftcard", initial_balance: 5000, stamps_required: null },
};

// La cara del pase, para los seis. Es literalmente lo que el cliente ve en la
// billetera: si algo sale "undefined" o "NaN", lo ve él, no nosotros.
for (const [tipo, prog] of Object.entries(progs)) {
  const cara = cardFace({ ...baseCard, stamps: 3, points: 120, balance: 2500, tier: "Plata", serial: "ABC123", total_spent: 160000 } as any, prog);
  const sano = [cara.primaryLabel, cara.primaryValue, cara.secondaryLabel, cara.secondaryValue]
    .every((v) => typeof v === "string" && v.length > 0 && !/undefined|NaN|null/.test(v));
  ok(`cara ${tipo} sin basura`, sano, cara);
}

// El peor caso y el más común: la tarjeta del primer día, todo en cero.
for (const [tipo, prog] of Object.entries(progs)) {
  const cara = cardFace({ ...baseCard, tier: null, serial: "ABC123" } as any, prog);
  const sano = [cara.primaryValue, cara.secondaryValue]
    .every((v) => typeof v === "string" && v.length > 0 && !/undefined|NaN/.test(v));
  ok(`cara ${tipo} recién emitida`, sano, cara);
}

// Niveles: no se regala el más bajo a quien no lo alcanzó.
ok("sin nivel bajo el primer umbral", resolveTier(tiers, 0) === null, resolveTier(tiers, 0));
ok("sin nivel apenas abajo", resolveTier(tiers, 49999) === null, resolveTier(tiers, 49999));
ok("nivel al alcanzar el umbral", resolveTier(tiers, 50000)?.name === "Bronce", resolveTier(tiers, 50000));

r = applyPurchase({ card: { ...baseCard }, program: progs.cashback, amount: 10000 });
ok("cashback cero sin nivel alcanzado", r.balance === 0, r);
r = applyPurchase({ card: { ...baseCard, total_spent: 200000 }, program: progs.cashback, amount: 10000 });
ok("cashback 10% en Plata", r.balance === 1000, r);

// El antifraude es de sellos y sólo de sellos.
const reciente = new Date(Date.now() - 60 * 1000);
ok("sellos: bloquea el reescaneo inmediato",
  checkScanAllowed({ program: progs.stamps, lastScanAt: reciente, stampsToday: 0 }).ok === false);
for (const tipo of ["points", "discount", "cashback", "membership", "giftcard"]) {
  ok(`${tipo}: la segunda compra del día no se bloquea`,
    checkScanAllowed({ program: progs[tipo], lastScanAt: reciente, stampsToday: 5 }).ok === true);
}

// Qué tipos no hacen nada sin el monto de la compra.
for (const tipo of ["points", "discount", "cashback", "giftcard"]) {
  ok(`${tipo} necesita monto`, necesitaMonto(tipo as any) === true);
}
for (const tipo of ["stamps", "membership"]) {
  ok(`${tipo} no necesita monto`, necesitaMonto(tipo as any) === false);
}

// Abono mensual, que no tenía una sola prueba.
r = applyPurchase({ card: { ...baseCard }, program: progs.membership, usadosMes: 0 });
ok("abono cuenta el consumo", r.redeemed_count === 1 && /1 de 4/.test(r.message), r);

// El mensaje cuenta el MES, no la vida de la tarjeta. Una tarjeta con trece
// consumos acumulados que hoy usa el segundo del mes tiene que decir "2 de 4":
// decía "14 de 4", un número imposible en la pantalla que el socio mira para
// saber si le queda algo.
r = applyPurchase({
  card: { ...baseCard, redeemed_count: 13 },
  program: progs.membership,
  usadosMes: 1,
});
ok("abono cuenta el mes y no la vida entera", /2 de 4/.test(r.message), r);

// Sin el dato del mes no se inventa un número: se dice el cupo a secas.
r = applyPurchase({ card: { ...baseCard, redeemed_count: 13 }, program: progs.membership });
ok("abono sin dato del mes no miente", !/\d+ de 4/.test(r.message) && /4/.test(r.message), r);
ok("abono no toca sellos ni saldo", r.stamps === 0 && r.balance === 0 && r.points === 0, r);
ok("abono nunca dispara premio", r.rewardEarned === false, r);

// La frase que le llega al cliente, para los seis.
for (const [tipo, prog] of Object.entries(progs)) {
  const res = applyPurchase({ card: { ...baseCard, balance: 9000, total_spent: 200000 }, program: prog, amount: 3000 });
  const frase = pushMessage(res, prog);
  ok(`push ${tipo} legible`,
    typeof frase === "string" && frase.length > 4 && !/undefined|NaN|null/.test(frase), frase);
}

const premio = applyPurchase({ card: { ...baseCard, stamps: 9 }, program: progs.stamps });
ok("push del premio nombra el premio",
  pushMessage(premio, progs.stamps).includes("un cafe gratis"), pushMessage(premio, progs.stamps));


// La fracción de puntos no se pierde: con "1 punto cada $100" (tasa 0,01), diez
// compras de $90 tienen que sumar 9 puntos, no cero.
const centesimos = { ...progs.points, points_per_unit: 0.01 };
let acumulado: any = { ...baseCard };
for (let k = 0; k < 10; k++) {
  const paso = applyPurchase({ card: acumulado, program: centesimos, amount: 90 });
  acumulado = { ...acumulado, points: paso.points };
}
ok("puntos: diez compras chicas suman 9", acumulado.points === 9, acumulado.points);

const chica = applyPurchase({ card: { ...baseCard }, program: centesimos, amount: 90 });
ok("puntos: la compra chica no dice cero", /0,9/.test(chica.message), chica.message);


// Canje del cashback: el saldo tiene que poder bajar, no sólo subir.
const conSaldo = { ...baseCard, balance: 1200, total_spent: 200000 };
const canje = applyPurchase({ card: conSaldo, program: progs.cashback, amount: 500, usarSaldo: true });
ok("cashback: el canje descuenta", canje.balance === 700, canje);
ok("cashback: el canje lo dice", /Usó \$500/.test(canje.message), canje.message);

const canjeTodo = applyPurchase({ card: conSaldo, program: progs.cashback, amount: 99999, usarSaldo: true });
ok("cashback: el canje nunca deja saldo negativo", canjeTodo.balance === 0, canjeTodo);

// Y sin nivel alcanzado, la acreditación no miente con un "+$0 de cashback".
const sinNivel = applyPurchase({ card: { ...baseCard }, program: progs.cashback, amount: 5000 });
ok("cashback: sin nivel no promete un cero", !/\+\$0 de cashback/.test(sinNivel.message), sinNivel.message);

console.log(`\n${pass} pasaron, ${fail} fallaron`);
process.exit(fail ? 1 : 0);
