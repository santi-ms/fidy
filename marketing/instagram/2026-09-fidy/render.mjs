import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const output = join(dir, 'exportar');
const logo = await sharp(join(dir, '../../../public/marca/fidy-perfil.png')).trim().resize({width:220}).png().toBuffer();
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;');
const lines = (items,x,y,size,weight=800,leading=1.05) => `<text fill="white" font-family="Arial, sans-serif" font-weight="${weight}" font-size="${size}" letter-spacing="-1.4">${items.map((s,i)=>`<tspan x="${x}" y="${y+i*size*leading}">${esc(s)}</tspan>`).join('')}</text>`;
const label = (s,x,y,size=22) => `<text x="${x}" y="${y}" fill="white" font-family="Arial, sans-serif" font-size="${size}" font-weight="700" letter-spacing="2">${esc(s)}</text>`;
const svg = (h,body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${h}">${body}</svg>`);
await mkdir(output,{recursive:true});

// Editable advertising layouts: original photographic assets, exact brand artwork,
// and deterministic typography. No AI-generated logo or simulated product screen.
const slides = [
  {group:1, tag:'FIDELIZACIÓN DIGITAL', photo:'cafe-qr.png', title:['TU CAFETERÍA.','EN EL CELULAR','DE TUS CLIENTES.'], body:['Una tarjeta digital con tu marca.','Un motivo para volver a elegirte.']},
  {group:1, tag:'PREMIÁ CADA VISITA', photo:'cafe-vuelve.png', title:['UN CAFÉ HOY.','UN PREMIO','MÁS CERCA.'], body:['Tu equipo registra las visitas.','Tus clientes acumulan sellos.','Vos definís el premio y las condiciones.']},
  {group:1, tag:'SIN DESCARGAR OTRA APP', photo:'cafe-qr.png', position:'right', title:['ESCANEAN.','LA GUARDAN.','LA LLEVAN.'], body:['Se suman con un QR y guardan su tarjeta','en Apple Wallet o Google Wallet.']},
  {group:1, tag:'TODO EN TU PANEL', photo:'cafe-vuelve.png', position:'left', title:['ELLOS VEN','SU PROGRESO.','VOS, TU NEGOCIO.'], body:['Clientes, actividad y recompensas','en un mismo lugar.']},
  {group:1, tag:'FIDY PARA TU NEGOCIO', photo:'cafe-qr.png', title:['DALE A CADA','VISITA UN MOTIVO','PARA VOLVER.'], body:['Conocé cómo funciona la fidelización','digital con Fidy.'], cta:true},
  {group:2, tag:'TU NEGOCIO, TU PROGRAMA', photo:'cafe-vuelve.png', title:['NO TODOS','LOS NEGOCIOS','PREMIAN IGUAL.'], body:['Sellos, puntos o cashback.','Elegí cómo premiar a tus clientes.']},
  {group:2, tag:'01 / SELLOS', photo:'cafe-qr.png', title:['CADA VISITA','LOS ACERCA','A UN PREMIO.'], body:['Registrá visitas y mostrá el progreso','en una tarjeta digital con tu marca.']},
  {group:2, tag:'02 / PUNTOS', photo:'cafe-vuelve.png', title:['SUS COMPRAS','SE CONVIERTEN','EN PUNTOS.'], body:['Los puntos se calculan según el importe.','Vos definís las recompensas.']},
  {group:2, tag:'03 / CASHBACK', photo:'cafe-qr.png', position:'right', title:['UN BENEFICIO','PARA SU','PRÓXIMA COMPRA.'], body:['Devolvé parte de cada compra como saldo','para usar en una próxima visita.']},
  {group:2, tag:'CONOCÉ FIDY', photo:'cafe-vuelve.png', title:['TU MARCA.','TUS PREMIOS.','TU PROGRAMA.'], body:['Descubrí las opciones de fidelización','para tu negocio.'], cta:true},
];
const stories = [
  {tag:'FIDELIZACIÓN PARA CAFETERÍAS',photo:'cafe-qr.png',title:['TU CAFETERÍA.','SIEMPRE','A MANO.'],body:['Tu tarjeta de fidelización,','en el celular de tus clientes.','Sin descargar otra app.']},
  {tag:'PREMIOS POR VISITAS',photo:'cafe-vuelve.png',title:['CADA CAFÉ','PUEDE SER','UN MOTIVO','PARA VOLVER.'],body:['Premiá las visitas con sellos digitales.','Tu marca. Tus premios. Tus condiciones.']},
  {tag:'TU PROGRAMA DIGITAL',photo:'cafe-qr.png',position:'right',title:['MÁS FORMAS','DE PREMIAR','A TUS CLIENTES.'],body:['Sellos, puntos o cashback.','Encontrá tu programa con Fidy.']},
];

// One distinct scene per creative across the entire campaign, not alternate crops.
const campaignPhotos = [
  'cafe-qr.png', 'espresso-macro.png', 'telefono-mesa.png', 'duena-cafe.png', 'puerta-cafe.png',
  'heladeria.png', 'panaderia.png', 'floreria.png', 'bolsa-compra.png', 'barberia.png',
  'cafe-calle.png', 'latte-arte.png', 'cafe-vuelve.png',
];
if(new Set(campaignPhotos).size !== slides.length + stories.length) throw new Error('Cada pieza debe tener una foto diferente');
[...slides,...stories].forEach((item,i) => { item.photo=campaignPhotos[i]; item.position='centre'; });

async function render(item,name,index,story=false) {
  const h=story?1920:1350;
  const top=story?255:58;
  const titleY=story?535:350;
  const bodyY=story?1090:800;
  const base=await sharp(join(dir,'assets',item.photo)).resize(1080,h,{fit:'cover',position:item.position||'centre'}).toBuffer();
  const shade=`<defs><linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="#08060D" stop-opacity=".82"/><stop offset=".5" stop-color="#08060D" stop-opacity=".40"/><stop offset="1" stop-color="#08060D" stop-opacity=".85"/></linearGradient></defs><rect width="1080" height="${h}" fill="url(#s)"/>`;
  const body=`${shade}<rect x="58" y="${top}" width="268" height="148" rx="26" fill="white"/>
    ${label(item.tag,60,story?450:260,21)}
    ${lines(item.title,58,titleY,76)}
    <rect x="60" y="${titleY+(item.title.length-1)*79.8+50}" width="210" height="8" rx="4" fill="#B776F5"/>
    ${lines(item.body,60,bodyY,33,500,1.35)}
    ${item.cta||story?`<rect x="60" y="${story?1430:1070}" width="485" height="88" rx="12" fill="white"/><text x="88" y="${story?1486:1126}" fill="#6E34B3" font-family="Arial" font-weight="800" font-size="30">CONOCÉ FIDY →</text>`:''}
    ${label('fidy.com.ar',60,story?1575:1235,27)}
    ${!story?label(`${index} / 5`,930,1235,21):''}`;
  await sharp(base).composite([{input:svg(h,body)},{input:logo,left:82,top:top+16}]).png({compressionLevel:9}).toFile(join(output,name));
}
for(let i=0;i<slides.length;i++) await render(slides[i],`carrusel-0${slides[i].group}-0${i%5+1}.png`,i%5+1);
for(let i=0;i<stories.length;i++) await render(stories[i],`historia-0${i+1}.png`,i+1,true);
const thumbs=[];
for(let i=0;i<slides.length;i++) thumbs.push({input:await sharp(join(output,`carrusel-0${slides[i].group}-0${i%5+1}.png`)).resize(270,338).toBuffer(),left:(i%5)*270,top:Math.floor(i/5)*338});
await sharp({create:{width:1350,height:676,channels:3,background:'#101010'}}).composite(thumbs).png().toFile(join(output,'vista-general.png'));
const storyThumbs=[];
for(let i=0;i<stories.length;i++) storyThumbs.push({input:await sharp(join(output,`historia-0${i+1}.png`)).resize(270,480).toBuffer(),left:i*270,top:0});
await sharp({create:{width:810,height:480,channels:3,background:'#101010'}}).composite(storyThumbs).png().toFile(join(output,'vista-historias.png'));
console.log('Listas: 10 placas fotográficas y 3 historias publicitarias.');
