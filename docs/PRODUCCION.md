# Producción

Todo lo que ya está andando, y dónde tocar cada cosa.

---

## Direcciones

| Qué | Dónde |
|---|---|
| Sitio | https://fidy.com.ar |
| Dominio | comprado en nic.ar, delegado a ns1/ns2.vercel-dns.com |
| Dirección anterior | fidelizacion-sigma.vercel.app, sigue respondiendo |
| Panel de Vercel | https://vercel.com/kodo-lab/fidelizacion |
| Base de datos | proyecto `fidelizacion` en https://console.neon.tech |

El sitio también responde en `fidelizacion-kodo-lab.vercel.app`. La dirección
corta es la que está configurada como oficial: es la que va en los códigos QR y
la que Google usa para descargar las imágenes de las tarjetas.

---

## Links de prueba

El comercio de demostración ya está cargado.

| Pantalla | Link |
|---|---|
| Alta del cliente | https://fidy.com.ar/alta/cafe-demo |
| Escáner del empleado | https://fidy.com.ar/scan |
| Cartel para imprimir | https://fidy.com.ar/cartel/cafe-demo |
| Panel de agencia (el tuyo) | https://fidy.com.ar/admin/5d742351dff4136b43c4cd0ddc03cad726d978a8e8a692c7 |
| Panel del comercio | https://fidy.com.ar/panel/bc37736490d3662d21249b3daedf9002fc984f114fba9783 |

### Sitio público

| Página | Para qué |
|---|---|
| `/` | portada comercial, y lo que revisa Google |
| `/soporte` | centro de ayuda con los datos de contacto |
| `/privacidad` | política de privacidad, exigida por Google y por la Ley 25.326 |
| `/terminos` | términos del servicio |
| `/estado` | tablero interno de configuración, sin enlaces desde ningún lado |

El nombre, el correo, el teléfono, el precio y la razón social salen de
variables de entorno. Para cambiar cualquiera:

```bash
npx vercel env rm NEXT_PUBLIC_BRAND_NAME production
npx vercel env add NEXT_PUBLIC_BRAND_NAME production
npx vercel deploy --prod
```

Las variables del sitio son `NEXT_PUBLIC_BRAND_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`,
`NEXT_PUBLIC_SUPPORT_PHONE`, `NEXT_PUBLIC_WHATSAPP`, `NEXT_PUBLIC_PRICE_ARS`,
`NEXT_PUBLIC_LEGAL_NAME` y `NEXT_PUBLIC_LOCATION`.

El PIN del empleado de prueba es **1234**.

**El panel de agencia es tuyo.** Desde ahí das de alta un comercio nuevo en
dos minutos: se crea el comercio, su programa, un empleado con PIN, las tres
campañas automáticas y la clase en Google Wallet, y te devuelve los links
listos para mandarle por WhatsApp. Su link es la llave de toda tu cartera.

**El link del panel del comercio es la llave de ese comercio.** Quien lo tenga ve los teléfonos
de los clientes. Cada comercio tiene el suyo, y se puede regenerar.

---

## Google Wallet

Ya está funcionando. Las tarjetas se emiten y se actualizan de verdad.

| Dato | Valor |
|---|---|
| Cuenta de emisor | SANTINO MARTINS |
| Issuer ID | `3388000000023194066` |
| Merchant ID de Google Pay | `BCR2DN6DVLBNLBBG` (no se usa acá) |
| Proyecto de Google Cloud | `fidelizacion-507522` |
| Cuenta de servicio | `wallet-emisor@fidelizacion-507522.iam.gserviceaccount.com` |
| Clase creada | `3388000000023194066.demo-sellos-v1` |

La clave privada está en `google-service-account.json`, fuera del repositorio,
y también cargada en Vercel.

**La cuenta sigue en modo demostración.** Eso significa que las tarjetas
funcionan completas, pero solo las pueden guardar las cuentas de Google que
figuren como usuarios del emisor o que agregues como cuentas de prueba. Cada
tarjeta muestra un cartel de prueba. Cuando Google apruebe el acceso de
publicación, ese cartel desaparece solo de todas las tarjetas ya emitidas: no
hay que reemitir nada.

Para salir del modo demostración faltan dos cosas, las dos en la consola:
completar el **Perfil de Negocio** con el CUIT, y después tocar
**Request publishing access**.

Durante la configuración hubo que desactivar la política de organización
`iam.disableServiceAccountKeyCreation`, solo para el proyecto `fidelizacion`.
Google la aplica por defecto y bloquea la descarga de claves.

---

## Apple Wallet

Funcionando. Las tarjetas se firman y se pueden guardar en un iPhone.

| Dato | Valor |
|---|---|
| Pass Type ID | `pass.com.fidy.fidelidad` |
| Team ID | `4HG34UGCRC` |
| Certificado | vence el **4 de octubre de 2027** |
| Intermedio | WWDR G4, vence en 2030 |

Los certificados están en `certs/`, fuera del repositorio, y cargados en Vercel.

**Alarma para el 4 de septiembre de 2027.** Cuando el certificado vence se
cortan a la vez la firma de tarjetas nuevas y las notificaciones de las que ya
están instaladas. `npm run apple:check` avisa treinta días antes. Renovar es
emitir un certificado nuevo contra el mismo Pass Type ID: Apple permite dos
activos a la vez, así que se puede solapar sin cortar el servicio.

Apple no revisa nada y no hay modo de prueba: lo que se firma es real desde el
primer día.

---

## Variables configuradas en Vercel

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | conexión a Neon |
| `NEXT_PUBLIC_SITE_URL` | la dirección del sitio, que va en los QR |
| `NEXT_PUBLIC_BRAND_NAME` | el nombre de tu marca |
| `CRON_SECRET` | protege el endpoint de campañas |
| `GOOGLE_WALLET_ISSUER_ID` | la cuenta de emisor |
| `GOOGLE_WALLET_CLIENT_EMAIL` | la cuenta de servicio |
| `GOOGLE_WALLET_PRIVATE_KEY` | su clave privada |

Faltan las de Apple, que no bloquean nada: con casi nueve de cada diez celulares
argentinos en Android, Google alcanza para arrancar.

Para agregar una variable, desde la carpeta del proyecto:

```bash
npx vercel env add NOMBRE_DE_LA_VARIABLE production
```

Pide el valor, lo pegás, y después hay que volver a desplegar con
`npx vercel deploy --prod`.

---

## Campañas automáticas

Corren todos los días a las 11 de la mañana, hora argentina. La configuración
está en `vercel.json`.

Vercel las llama con el secreto en la cabecera. Para dispararlas a mano:

```bash
curl -H "Authorization: Bearer TU_CRON_SECRET" https://fidy.com.ar/api/cron/campaigns
```

El secreto está en `.cron-secret.txt`, que no se sube al repositorio.

Mientras no haya billeteras configuradas, el cron identifica a los clientes que
corresponden pero no envía nada, y así no gasta el cupo de notificaciones.

---

## Desplegar un cambio

```bash
npx vercel deploy --prod
```

Tarda alrededor de un minuto. No hace falta commit ni repositorio: el proyecto
todavía no está en git.

Para ver los últimos despliegues:

```bash
npx vercel ls
```

---

## Volver a armar la base

Si alguna vez hay que empezar de cero:

```bash
npm run db:apply   # crea las tablas
npm run seed       # carga el comercio de prueba
```

`npm run seed` imprime todos los links, incluido el del panel.

---

## Cuidados

**El plan de Vercel es Hobby.** Alcanza de sobra para el piloto. Los términos de
Vercel piden plan Pro para uso comercial, así que cuando empieces a cobrarle a
comercios conviene pasar a Pro. No es urgente para probar.

**Neon en plan gratuito** tiene un límite de horas de cómputo por mes. Con unos
pocos comercios no se llega ni cerca.

**El logo por defecto es un provisorio.** Está en `public/logo.png`. Cuando
tengas la marca definida, reemplazalo y volvé a desplegar. Google lo recorta en
círculo y exige que sea cuadrado, de al menos 660 píxeles de lado, y servido por
HTTPS sin redirecciones. El que está cumple todo eso.
