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
| Panel de agencia (el tuyo) | https://fidy.com.ar/admin, con tu mail y tu contraseña |
| Panel del comercio | `npm run seed` lo imprime, o sale del panel de agencia |

**Al panel de agencia se entra con mail y contraseña desde el 10 de septiembre
de 2026.** Cada socio tiene el suyo, se los administra desde el propio panel, en
"Quién entra acá", y sacarle el acceso a alguien le cierra las sesiones abiertas
en el acto.

`ADMIN_TOKEN` sigue existiendo como **llave de emergencia**: abre el mismo panel
en `/admin/<token>` y sirve para dos cosas, crear el primer acceso cuando
todavía no hay ninguno, y volver a entrar el día que alguien se olvide la
contraseña. No es la puerta de todos los días, y conviene no tenerlo a mano en
el navegador: la dirección ES la contraseña, queda en el historial y en
cualquier captura.

**El link del panel del comercio lleva la llave adentro, así que acá va sin ella.**
El de agencia se arma con el valor de `ADMIN_TOKEN`; mirálo en Vercel, en
Settings → Environment Variables, o en tu `.env.local`.

Escribir uno de esos links completo en un archivo del repositorio equivale a
publicar la contraseña: el historial de git es permanente y se lo lleva
cualquiera que clone. Ya pasó una vez —el `ADMIN_TOKEN` estuvo escrito acá y
viajó a GitHub—, y por eso el token se rotó el 7 de septiembre de 2026. Si
volvés a necesitar pegar un link para probar algo, pegalo en un mensaje, no
acá.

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
echo "El valor nuevo" | npx vercel env add NEXT_PUBLIC_BRAND_NAME production --force
```

El `--force` pisa el valor anterior sin tener que borrarlo primero. Después hay
que volver a desplegar para que el cambio salga, porque las `NEXT_PUBLIC_*` se
hornean en el build: un push cualquiera a `main` alcanza, o desde el panel de
Vercel, Deployments → el último → Redeploy.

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

**Acceso de publicación: otorgado.** Santi recibió la confirmación de Google
el 9 de septiembre de 2026. Desde ese momento cualquier cuenta de Google puede
guardar una tarjeta, no sólo las cargadas como prueba, y el cartel de
demostración desaparece solo de las tarjetas ya emitidas: no hay que reemitir
ninguna.

**Este estado no se puede consultar por la API.** `GET /issuer/{id}` devuelve
sólo el nombre y el contacto, y el `reviewStatus` de las clases dice
`approved` desde mucho antes, porque es la revisión de cada clase y no el
permiso de la cuenta. O sea: no hay forma de verificarlo desde el código, y
por eso este archivo estuvo diciendo "modo demostración" varios días después
de dejar de ser cierto. Si vuelve a haber dudas, se mira en la consola de
Google Pay & Wallet, en Google Wallet API: con el acceso otorgado ya no
aparece el botón **Request publishing access**.

**Ojo con confundir dos permisos distintos de la misma consola.** El de
**Google Wallet API** es el que habilita las tarjetas. El de **Google Pay API**
es el de cobros y no se usa en este proyecto, aunque la cuenta tenga un
Merchant ID cargado. Los mails de aprobación se parecen.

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

Son veinte. La lista viva sale de `npx vercel env ls production`; la de abajo
dice para qué es cada una.

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | conexión a Neon |
| `ADMIN_TOKEN` | llave de emergencia del panel de agencia, `/admin/<token>` |
| `CRON_SECRET` | protege el endpoint de campañas |
| `GOOGLE_WALLET_ISSUER_ID` | la cuenta de emisor |
| `GOOGLE_WALLET_CLIENT_EMAIL` | la cuenta de servicio |
| `GOOGLE_WALLET_PRIVATE_KEY` | su clave privada |
| `APPLE_PASS_TYPE_ID` | identificador del tipo de tarjeta |
| `APPLE_TEAM_ID` | equipo del Apple Developer Program |
| `APPLE_CERT_PEM_BASE64` | certificado de firma |
| `APPLE_KEY_PEM_BASE64` | su clave privada |
| `APPLE_WWDR_PEM_BASE64` | intermedio WWDR G4 |
| `APPLE_KEY_PASSPHRASE` | passphrase de la clave |
| `NEXT_PUBLIC_SITE_URL` | la dirección del sitio, que va en los QR |
| `NEXT_PUBLIC_BRAND_NAME` | el nombre de tu marca |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | correo de contacto |
| `NEXT_PUBLIC_SUPPORT_PHONE` | teléfono de contacto |
| `NEXT_PUBLIC_WHATSAPP` | número de WhatsApp de los botones |
| `NEXT_PUBLIC_LEGAL_NAME` | razón social, para términos y privacidad |
| `NEXT_PUBLIC_LOCATION` | ciudad, para las pantallas públicas |
| `NEXT_PUBLIC_DEMO_SLUG` | comercio que muestra la portada |

Sin cargar todavía: `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET`, que prenden el
cobro por Mercado Pago (ver la sección de abajo), y `NEXT_PUBLIC_AUTOSERVICIO`,
que abre el alta sola en `/registro`. El código está hecho y desplegado,
apagado a propósito.

Para agregar o cambiar una, desde la carpeta del proyecto:

```bash
echo "el valor" | npx vercel env add NOMBRE production --force
```

Las `NEXT_PUBLIC_*` se hornean en el build, así que no alcanza con cambiarlas:
hay que volver a desplegar para que salgan.

### Los tres scopes

Vercel guarda cada variable en uno o varios de tres entornos: **Production**
(fidy.com.ar), **Preview** (las URLs que genera cada rama) y **Development**
(`vercel dev`). Todas están en Production, y las que no son secretas también en
Preview, para que las ramas levanten con la marca puesta en vez de en blanco.

`DATABASE_URL` está **sólo en Production, y es a propósito**: si estuviera en
Preview, la rama de prueba de cualquiera escribiría en la base de los comercios
reales. Una preview sin base levanta y muestra las pantallas estáticas; para
probar algo que toque datos, se prueba en tu máquina contra tu propia base.

---

## Prender el cobro por Mercado Pago

Todo el código está: la pantalla de pago (`/pago/{token del panel}`), la
suscripción por débito automático, el webhook que activa el comercio cuando
Mercado Pago confirma, y el cron que lo baja a gratis el día después de que
vence lo pagado. Lo único que falta son dos claves de la cuenta de Mercado Pago
de Fidy. **Con una sola no se prende: el código exige las dos**, porque con el
token solo la pantalla de pago aparece, el dueño paga, y la notificación que lo
activa se rechaza por falta de secreto.

### Las dos claves, de dónde salen

1. Entrar a <https://www.mercadopago.com.ar/developers/panel/app> con la cuenta
   de Mercado Pago que va a cobrar (la que recibe la plata).
2. **Crear una aplicación** (o abrir la que ya exista): nombre "Fidy", tipo de
   solución "Pagos online", plataforma "No uso ninguna", producto
   "Suscripciones" o "CheckoutPro" (sirve cualquiera, lo que se usa es la API
   de suscripciones).
3. Dentro de la aplicación, **Credenciales de producción** → *Access Token*.
   Empieza con `APP_USR-`. Esa es `MP_ACCESS_TOKEN`. (Las de prueba empiezan
   con `TEST-` y cobran a tarjetas de mentira: sirven para probar el circuito
   sin plata, pero no para cobrar.)
4. En la misma aplicación, **Webhooks** → *Configurar notificaciones* → modo
   productivo:
   - URL: `https://fidy.com.ar/api/webhooks/mercadopago`
   - Eventos: **Planes y suscripciones** (los dos que aparezcan: suscripción
     y pagos de suscripción). Ningún otro hace falta.
   - Guardar. Ahí aparece la **Clave secreta**: esa es `MP_WEBHOOK_SECRET`.
   - El botón "Simular" tiene que devolver 200 (la ruta contesta el GET de
     prueba).

### Cargarlas y desplegar

```bash
echo "APP_USR-..." | npx vercel env add MP_ACCESS_TOKEN production --force
echo "la clave secreta" | npx vercel env add MP_WEBHOOK_SECRET production --force
```

Y un deploy (cualquier push a `main`, o *Redeploy* en Vercel): las variables
nuevas recién las ven las funciones desplegadas después de cargarlas.

### Cómo saber que quedó prendido

- `https://fidy.com.ar/pago/{token de cualquier comercio}` muestra la pantalla
  de pago en vez de "No encontramos esta página".
- `https://fidy.com.ar/api/webhooks/mercadopago` contesta
  `{"ok":true,"servicio":"webhooks de Mercado Pago"}`.
- La prueba de verdad: pagar un comercio de demostración con una tarjeta
  propia, ver que en el panel de agencia la fila pasa a "paga por MP" con la
  fecha de la próxima cuota, y cancelar la suscripción desde la cuenta de
  Mercado Pago. Con el plan gratis del demo el cobro es el mensual completo
  ($22.900), así que conviene cancelar antes del mes: Mercado Pago no cobra
  hasta la fecha de la próxima cuota, y cancelado antes no se cobra nada más.

### Lo que pasa cuando un comercio paga

1. Elige mensual o anual en `/pago/{token}`, pone el correo de Mercado Pago y
   los datos de la factura (condición frente al IVA, CUIT, razón social).
2. Mercado Pago le pide la tarjeta y autoriza el débito.
3. El webhook llega, se valida la firma, se consulta la suscripción, y el
   comercio pasa a `status = active`, `plan = mensual|anual` y `paid_until` =
   próxima cuota. Recién ahí se le va el tope de diez clientes.
4. En el panel de agencia la fila muestra "paga por MP · hasta {fecha}" y
   debajo "Factura A/B · razón social · CUIT · correo": es todo lo que hace
   falta para hacer la factura desde AFIP.
5. Cada cuota que Mercado Pago cobra vuelve a correr `paid_until`. Si deja de
   pagar, el cron lo baja a gratis el día siguiente al vencimiento, no antes:
   ya pagó hasta esa fecha.

La factura la hace Fidy a mano desde AFIP, con los datos de la fila. No hay
integración con AFIP y no está prometido que la haya.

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

Desde el 7 de septiembre de 2026, desplegar es empujar a `main`:

```bash
git push origin main
```

Vercel clona el repositorio, buildea y publica en fidy.com.ar. Tarda alrededor
de un minuto. Cualquier otra rama genera una URL de prueba propia y **no** toca
producción, así que la forma segura de probar algo grande es abrir una rama,
mirar la preview, y recién ahí mergear.

**No uses `npx vercel deploy --prod`.** Sube la carpeta que tenés abierta, con
los cambios sin commitear que haya en ese momento, y saltea GitHub entero. El
resultado es una producción que no corresponde a ningún commit: `main` dice una
cosa y los comercios están corriendo otra, y no queda registro de qué se subió.
Antes se hacía así porque el proyecto no estaba en git; ya no es el caso.

Para ver los últimos despliegues:

```bash
npx vercel ls
```

Si un push rompe el build, Vercel **no** publica: el sitio anterior sigue vivo y
el error queda en el log del deployment fallido. Para volver atrás un deploy que
sí publicó pero salió mal, Deployments → el anterior → Promote to Production.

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
