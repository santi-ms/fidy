# Material de terceros

Todo lo que Fidy usa y no escribimos nosotros, con su licencia y las
condiciones que hay que respetar. Las licencias ISC de Lucide y ITF de
Fontshare obligan a conservar este aviso; las de Apple y Google además
prohíben cosas concretas que es fácil romper sin darse cuenta.

---

## Badges de billetera

### Añadir a Google Wallet

- **Archivo:** `public/badges/google-wallet-es-419.svg`
- **Origen:** https://developers.google.com/static/wallet/download-assets/add-to-wallet-svg.zip
  (variante `es419`, español latinoamericano)
- **Guía de marca:** https://developers.google.com/wallet/retail/loyalty-cards/resources/brand-guidelines

Está **prohibido** recolorearlo, cambiarle la tipografía, el radio o el
relleno, y fabricarse una traducción propia. Alto mínimo 48 dp, 8 dp de aire
alrededor, y nunca más chico que otros botones de la misma pantalla. Google
revisa esto al otorgar acceso de publicación: un botón hecho a mano es motivo
de rechazo.

El archivo va **sin editar**. Si alguna vez hay que cambiarlo de idioma, se
baja otra variante del mismo zip, no se toca el SVG.

### Agregar a Apple Wallet

- **Archivo:** `public/badges/apple-wallet-es.svg`
- **Variante:** `ESMX` (español latinoamericano), RGB, SVG — la de España es `ES`
- **Bajado:** 6 de septiembre de 2026, aceptando el acuerdo con la cuenta de Santi
- **Origen:** https://developer.apple.com/wallet/add-to-apple-wallet-guidelines/
- **Licencia:** Apple Wallet Marketing Artwork License Agreement

No se puede bajar por script ni versionar desde otro lado: hay que entrar con
la cuenta de desarrollador y aceptar el acuerdo, que es una declaración legal
del titular de la cuenta. Está disponible en 45 idiomas, en SVG y EPS; para web
va el SVG.

Prohibido crear versiones propias, espejarlo, rotarlo, animarlo o agregarle
sombras. Espacio libre de al menos el 10% del alto del badge. Sobre fondos
oscuros va la variante de contorno.

El componente detecta si la imagen carga: si algún día el archivo falta, la
tarjeta cae a un botón de texto en vez de romperse. Ese fallback funciona pero
**no cumple las guías de Apple**, así que el SVG tiene que estar siempre.

El zip original trae los 45 idiomas en SVG y EPS. Si alguna vez hace falta el
badge para imprimir —un cartel del mostrador con el QR al lado— la variante es
`ESMX/CMYK`, no el SVG escalado.

---

## Íconos

### Simple Icons — glifo de WhatsApp

- **Uso:** inline en `src/app/panel/[token]/page.tsx`
- **Origen:** https://simpleicons.org/
- **Licencia:** CC0 1.0

El glifo es CC0, pero la marca WhatsApp sigue siendo de su dueño. Se usa de
forma nominativa: para señalar que el botón abre WhatsApp, no para sugerir que
WhatsApp respalda Fidy.

### Lucide

- **Origen:** https://lucide.dev/ · licencia: https://lucide.dev/license
- **Licencia:** ISC — uso comercial libre, sin atribución visible en la
  interfaz, pero hay que conservar el aviso de copyright en el código.

Los glifos van copiados como SVG inline. No se instala el paquete: son ocho
íconos y no justifica una dependencia.

```
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part
of Feather (MIT). All other copyright (c) for Lucide are held by Lucide
Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.
```

---

## Tipografías

- **Cabinet Grotesk** (800, 700, 500) y **Switzer** (400, 500, 600)
- **Origen:** https://www.fontshare.com/
- **Licencia:** ITF Free Font License — https://www.fontshare.com/licenses/itf-ffl

Uso comercial permitido, incluido el logotipo. Se pueden autoalojar.

---

## Datos citados

- **INDEC, índice de precios al consumidor:**
  https://www.indec.gob.ar/indec/web/Nivel4-Tema-3-5-31 — datos públicos.

---

## Lo que está prohibido meter en este proyecto

- **Plantillas GPL**, en particular `cruip/tailwind-landing-page-template`: la
  GPL-3.0 obliga a liberar todo el proyecto con la misma licencia.
- **unDraw** y cualquier ilustración de estilo reconocible de banco gratuito:
  refuerza justo el aire de plantilla que la portada trata de sacarse de encima.
- **Fotos de banco donde aparezca gente**, si se insinúa que esa persona usa o
  respalda Fidy. Las licencias de Unsplash y Pexels lo prohíben expresamente.
