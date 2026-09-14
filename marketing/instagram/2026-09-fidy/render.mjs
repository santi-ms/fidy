import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const assets = join(dir, "assets");
const output = join(dir, "exportar");
const logo = join(dir, "../../../public/marca/fidy-perfil.png");
const P = { ink: "#17131F", purple: "#6E34B3", lilac: "#B776F5", pale: "#F3EAFE", cream: "#FBF8F3", white: "#FFFFFF", muted: "#6B6474" };

const esc = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const rect = (x,y,w,h,fill,r=0,extra="") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
const text = (lines,x,y,size,color,leading=1.04,weight=900,anchor="start") => `<text x="${x}" y="${y}" fill="${color}" font-family="Arial, sans-serif" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" letter-spacing="-1.8">${lines.map((line,i)=>`<tspan x="${x}" dy="${i?size*leading:0}">${esc(line)}</tspan>`).join("")}</text>`;
const small = (value,x,y,color=P.ink,size=26) => `<text x="${x}" y="${y}" fill="${color}" font-family="Arial, sans-serif" font-size="${size}" font-weight="700" letter-spacing="3">${esc(value)}</text>`;
const svg = (w,h,body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
const footer = (n,total,dark=false) => `${small("FIDY / FIDELIZÁ · CONECTÁ · CRECÉ",66,1280,dark?P.white:P.ink,19)}${small(`${String(n).padStart(2,"0")} / ${String(total).padStart(2,"0")}`,970,1280,dark?P.white:P.ink,20)}`;
const top = (label,dark=false) => `${rect(58,58,268,148,P.white,26,`stroke="${dark?P.white:'#E9DFEF'}" stroke-width="2"`)}${small(label,690,111,dark?P.white:P.muted,21)}`;
const dots = (x,y,count=8,filled=6,r=27,gap=75) => Array.from({length:count},(_,i)=>`<circle cx="${x+(i%4)*gap}" cy="${y+Math.floor(i/4)*gap}" r="${r}" fill="${i<filled?P.lilac:'none'}" stroke="${i<filled?P.lilac:'#BEB4C9'}" stroke-width="4"/>`).join("");
const bar = (x,y,label,val) => `${rect(x,y,890,112,P.white,22,`stroke="#E6DDE9" stroke-width="2"`)}${text([label],x+28,y+70,34,P.ink,1,700)}${text([val],x+835,y+70,35,P.purple,1,900,"end")}`;
const photo = async (name,w,h) => sharp(join(assets,name)).resize(w,h,{fit:"cover",position:"centre"}).jpeg({quality:88}).toBuffer();
const logoBuffer = await sharp(logo).trim().resize({width:220}).png().toBuffer();
const layer = async (base,w,h,body,name,{darkPhoto=false}={}) => {
  const overlays=[];
  if(darkPhoto) overlays.push({input:svg(w,h,`<defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#09070E" stop-opacity=".88"/><stop offset=".56" stop-color="#100A19" stop-opacity=".28"/><stop offset="1" stop-color="#0B0810" stop-opacity=".78"/></linearGradient></defs>${rect(0,0,w,h,"url(#shade)")}`)});
  overlays.push({input:svg(w,h,body)});
  overlays.push({input:logoBuffer,left:82,top:74});
  await sharp(base).composite(overlays).png({compressionLevel:9}).toFile(join(output,name));
};
const solid = (w,h,color) => ({create:{width:w,height:h,channels:4,background:color}});

await mkdir(output,{recursive:true});
const W=1080,H=1350;
await layer(await photo("cafe-qr.png",W,H),W,H,
  `${top("01 / LA VISITA",true)}${text(["HOY VINO.","¿CÓMO HACÉS", "PARA QUE", "VUELVA?"],67,326,85,P.white,1.03)}${rect(63,660,527,11,P.lilac,6)}${text(["La próxima visita se empieza", "a construir hoy."],66,771,36,P.white,1.25,600)}${small("DESLIZÁ PARA VER CÓMO →",67,1195,P.white,22)}${footer(1,5,true)}`,
  "carrusel-01-01.png",{darkPhoto:true});
await layer(solid(W,H,P.cream),W,H,
  `${top("02 / EL PROBLEMA")}${small("DE LA PRIMERA VISITA A LA SEGUNDA",67,293,P.purple,23)}${text(["UNA BUENA", "EXPERIENCIA", "SE RECUERDA."],64,414,87,P.ink,1.07)}${rect(65,757,950,9,P.purple,4)}${text(["Pero para volver, a veces hace falta", "un motivo que siga a mano."],66,836,40,P.ink,1.3,500)}${text(["↓"],67,1110,98,P.purple)}${footer(2,5)}`,
  "carrusel-01-02.png");
await layer(solid(W,H,P.ink),W,H,
  `${top("03 / LA TARJETA",true)}${text(["EL MOTIVO", "CABE EN SU", "CELULAR."],65,335,88,P.white,1.07)}${rect(67,675,946,390,"#2B2039",36)}${small("CAFÉ DE EJEMPLO  ·  SELLOS",105,735,P.white,22)}${dots(123,806,8,6,34,124)}${text(["6 DE 8 VISITAS"],105,1018,38,P.white,1,800)}${text(["Se guarda en Google Wallet o Apple Wallet."],66,1153,33,P.white,1.1,500)}${footer(3,5,true)}`,
  "carrusel-01-03.png");
await layer(solid(W,H,P.pale),W,H,
  `${top("04 / EL RECORRIDO")}${text(["SIMPLE PARA", "EL CLIENTE.", "CLARO PARA VOS."],64,338,82,P.ink,1.09)}${bar(65,648,"01  Se suma", "con QR")}${bar(65,781,"02  Tu equipo", "registra")}${bar(65,914,"03  El cliente", "ve su progreso")}${text(["Cada visita queda registrada en tu panel."],68,1145,34,P.ink,1,500)}${footer(4,5)}`,
  "carrusel-01-04.png");
await layer(solid(W,H,P.purple),W,H,
  `${top("05 / PARA TU NEGOCIO",true)}${text(["QUE LA", "PRÓXIMA", "VISITA TENGA", "UN MOTIVO."],64,336,89,P.white,1.04)}${rect(65,875,950,154,P.white,26)}${text(["ESCRIBINOS POR DM  ↗"],98,972,42,P.purple,1,900)}${text(["fidy.com.ar"],66,1163,35,P.white,1,600)}${footer(5,5,true)}`,
  "carrusel-01-05.png");

await layer(await photo("cafe-vuelve.png",W,H),W,H,
  `${top("01 / TUS CLIENTES",true)}${text(["¿HAY CLIENTES", "QUE NO", "VOLVIERON?"],66,332,88,P.white,1.05)}${rect(65,658,623,11,P.lilac,5)}${text(["Saberlo cambia lo que hacés después."],66,755,35,P.white,1.25,600)}${small("DESLIZÁ →",67,1195,P.white,23)}${footer(1,5,true)}`,
  "carrusel-02-01.png",{darkPhoto:true});
await layer(solid(W,H,P.cream),W,H,
  `${top("02 / UNA SEÑAL")}${text(["EL PANEL TE", "MUESTRA QUIÉN", "HACE TIEMPO", "NO APARECE."],66,325,77,P.ink,1.09)}${rect(65,804,950,268,P.white,30,`stroke="#DDD4E4" stroke-width="2"`)}${small("VISTA ILUSTRATIVA",104,865,P.muted,18)}${text(["CLIENTE QUE SOLÍA VENIR"],104,935,33,P.ink,1,700)}${text(["Última visita: hace 24 días"],104,1000,32,P.purple,1,700)}${footer(2,5)}`,
  "carrusel-02-02.png");
await layer(solid(W,H,P.ink),W,H,
  `${top("03 / LA ACCIÓN",true)}${text(["DESDE FIDY", "ABRÍS SU", "WHATSAPP."],66,342,87,P.white,1.09)}${rect(65,742,950,276,"#2B2039",28)}${text(["EL MENSAJE LO", "DECIDÍS VOS."],103,846,57,P.lilac,1.12)}${text(["Fidy no envía WhatsApp automáticamente."],67,1149,31,P.white,1,500)}${footer(3,5,true)}`,
  "carrusel-02-03.png");
await layer(solid(W,H,P.pale),W,H,
  `${top("04 / OTRAS FORMAS")}${text(["TAMBIÉN PODÉS", "ACTIVAR AVISOS", "EN LA TARJETA."],66,331,79,P.ink,1.1)}${rect(65,790,950,226,P.white,27)}${text(["Cumpleaños  ·  Inactividad"],102,877,38,P.purple,1,700)}${text(["Premio cercano"],102,940,38,P.purple,1,700)}${text(["Vos elegís qué campañas usar."],67,1136,35,P.ink,1,500)}${footer(4,5)}`,
  "carrusel-02-04.png");
await layer(solid(W,H,P.purple),W,H,
  `${top("05 / VOLVER A HABLAR",true)}${text(["SABER A QUIÉN", "INVITAR ES EL", "PRIMER PASO."],66,330,84,P.white,1.09)}${text(["Fidelizá. Conectá. Crecé."],66,755,45,P.white,1,700)}${rect(65,935,950,148,P.white,26)}${text(["CONOCÉ FIDY  ↗"],103,1030,44,P.purple,1,900)}${text(["fidy.com.ar"],66,1172,35,P.white,1,600)}${footer(5,5,true)}`,
  "carrusel-02-05.png");

const SW=1080,SH=1920;
const storyFooter=(n)=>`${small("FIDY / HISTORIAS",67,1790,P.white,22)}${small(`${n} / 3`,954,1790,P.white,22)}`;
await layer(await photo("cafe-vuelve.png",SW,SH),SW,SH,
  `${top("ENCUESTA",true)}${text(["¿SABÉS QUIÉN", "DEJÓ DE VENIR", "A TU LOCAL?"],66,444,85,P.white,1.08)}${rect(65,1000,950,265,P.white,28)}${text(["CONTANOS"],104,1082,31,P.purple,1,800)}${text(["Sí, lo sé  /  No tengo idea"],104,1178,37,P.ink,1,600)}${text(["Una pregunta simple. Una señal importante."],66,1440,36,P.white,1.2,500)}${storyFooter(1)}`,
  "historia-01.png",{darkPhoto:true});
await layer(solid(SW,SH,P.ink),SW,SH,
  `${top("ASÍ TE AYUDA FIDY",true)}${text(["VES LAS VISITAS.", "DETECTÁS A", "QUIENES FALTAN.", "LES ESCRIBÍS VOS."],66,436,77,P.white,1.16)}${rect(65,1033,950,435,"#2B2039",34)}${small("VISTA ILUSTRATIVA",103,1107,P.lilac,20)}${text(["CLIENTE QUE SOLÍA VENIR"],103,1200,35,P.white,1,700)}${text(["Última visita: hace 24 días"],103,1280,35,P.white,1,600)}${rect(103,1355,460,70,P.lilac,35)}${text(["ABRIR WHATSAPP ↗"],134,1404,25,P.ink,1,900)}${text(["El mensaje sale de tu negocio."],67,1589,35,P.white,1,500)}${storyFooter(2)}`,
  "historia-02.png");
await layer(solid(SW,SH,P.purple),SW,SH,
  `${top("HABLEMOS",true)}${text(["¿Y SI CADA", "VISITA TUVIERA", "UN MOTIVO", "PARA VOLVER?"],65,462,83,P.white,1.1)}${text(["Tarjeta en el celular. Visitas en tu panel.", "Una forma simple de seguir cerca."],67,994,37,P.white,1.28,600)}${rect(65,1320,950,154,P.white,28)}${text(["RESPONDÉ ‘FIDY’  ↗"],101,1418,45,P.purple,1,900)}${text(["O visitá fidy.com.ar"],67,1588,35,P.white,1,600)}${storyFooter(3)}`,
  "historia-03.png");

const thumbs=[];
for(const name of ["carrusel-01-01.png","carrusel-01-02.png","carrusel-01-03.png","carrusel-01-04.png","carrusel-01-05.png","carrusel-02-01.png","carrusel-02-02.png","carrusel-02-03.png","carrusel-02-04.png","carrusel-02-05.png"]){
  const thumb=await sharp(join(output,name)).resize(270,338).png().toBuffer(); thumbs.push({input:thumb,left:(thumbs.length%5)*270,top:Math.floor(thumbs.length/5)*338});
}
await sharp(solid(1350,676,P.white)).composite(thumbs).png().toFile(join(output,"vista-general.png"));
console.log("Listas: 10 placas de carrusel, 3 historias y vista-general.png");
