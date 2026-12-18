# Fidy

[![CI](https://github.com/santi-ms/fidy/actions/workflows/ci.yml/badge.svg)](https://github.com/santi-ms/fidy/actions/workflows/ci.yml)

Tarjetas de fidelidad digitales para comercios argentinos: sellos, puntos,
descuento, cashback, abono y gift card, que viven en **Google Wallet** y
**Apple Wallet**. El cliente escanea un QR en el mostrador y guarda la tarjeta
en su celular; ni él ni el comercio instalan ninguna aplicación.

**En producción: [fidy.com.ar](https://fidy.com.ar)**

Hecho para Argentina: precios en pesos, WhatsApp como canal de contacto y
Google Wallet como plataforma prioritaria, porque casi nueve de cada diez
celulares del país son Android.

| Tarjeta del cliente | Alta desde el QR | Panel del comercio |
|---|---|---|
| <img src="public/capturas/tarjeta.png" width="240" alt="Tarjeta de sellos del cliente con los botones para guardarla en Google Wallet y Apple Wallet"> | <img src="public/capturas/alta.png" width="240" alt="Formulario de alta del cliente"> | <img src="public/capturas/panel-numeros.png" width="240" alt="Números del panel del comercio"> |

*Las capturas usan datos de muestra.*

---

## Qué hace

- **Alta en segundos.** El cliente escanea el cartel del mostrador, deja su
  nombre y su teléfono, y guarda la tarjeta en Google Wallet o Apple Wallet.
- **Sellado desde cualquier celular.** El empleado abre `/scan`, lee el QR de
  la tarjeta y carga la compra con su PIN. La tarjeta se actualiza sola en la
  billetera y el cliente recibe la notificación.
- **Seis tipos de programa:** sellos, puntos con niveles, descuento, cashback,
  abono mensual y gift card, con reglas antifraude (tiempo mínimo entre
  compras y tope por día).
- **Panel del comercio:** clientes, movimientos, quién se está yendo, quién
  está a un sello del premio, exportación a CSV y contacto por WhatsApp.
- **Campañas automáticas** para clientes inactivos, cerca del premio o de
  cumpleaños, respetando los topes de notificación de Google.
- **Carteles imprimibles** con el QR del comercio, que se pueden montar sobre
  un diseño propio.
- **Panel de agencia** para dar de alta comercios sin tocar la base, y cobro
  de suscripciones por Mercado Pago.

---

## Stack

| Capa | Tecnología |
|---|---|
| Aplicación | Next.js 15 (App Router), React 19, TypeScript |
| Base de datos | Postgres en Neon, con SQL directo sobre `@neondatabase/serverless` y migraciones propias |
| Billeteras | Google Wallet API (`google-auth-library`, JWT) y Apple Wallet (`passkit-generator`, web service y push) |
| Imágenes | `sharp` para la grilla de sellos y los carteles, `qrcode` y `jsqr` para los QR |
| Validación | `zod` |
| Cobros y mails | Mercado Pago (suscripciones y webhook firmado) y Resend |
| Infraestructura | Vercel (hosting y cron diario), GitHub Actions para CI y despliegue |

---

## Cómo está armado

```
db/schema.sql       las tablas

src/lib/
  db.ts             consultas, SQL directo sobre Neon
  db-panel.ts       consultas del panel
  loyalty.ts        reglas del programa: sellos, puntos, niveles, antifraude
  stamp-image.ts    dibuja la grilla de sellos como PNG
  google-wallet.ts  emisión y actualización en Google
  apple-wallet.ts   armado y firma del .pkpass
  apple-push.ts     notificaciones a iPhone
  sync-card.ts      propaga un cambio a las dos billeteras
  ids.ts            seriales, tokens, teléfonos argentinos
  panel-auth.ts     sesiones y contraseñas del panel del comercio
  mercadopago.ts    suscripciones y firma del webhook

src/app/api/
  enroll            alta del cliente
  scan              registrar una compra
  hero/…            grilla de sellos como imagen, versionada por estado
  qr/…              QR del mostrador
  wallet/google/…   link para guardar en Google
  wallet/pass/…     descarga del .pkpass
  wallet/v1/…       web service de Apple: registro, cambios, actualización
  panel/…           lo que el comercio cambia desde su panel
  webhooks/…        avisos de pago de Mercado Pago
  cron/campaigns    campañas automáticas
```

El esquema completo está en `db/schema.sql`, y los cambios posteriores en
`db/migrations/`.

---

## Decisiones técnicas

**El contador de sellos va en un campo de texto, no solo en la imagen.**
Las dos plataformas disparan la notificación comparando valores de campos. Un
cambio de imagen no avisa nada. Si el contador viviera solo en la grilla, el
cliente sumaría sellos sin enterarse, y ahí se muere el circuito que justifica
todo el producto.

**La URL de la grilla incluye el número de sellos.**
Google cachea las imágenes por dirección en su CDN. Sirviendo siempre la misma
URL con bytes distintos, el cliente ve la grilla vieja durante días.

**El link para guardar en Google lleva solo dos campos.**
El objeto se crea antes por la API. El link va adentro de una URL y el largo
seguro es de 1800 caracteres: una tarjeta entera no entra. El tutorial oficial
de Google mete todo adentro y funciona solo para su demo.

**Primero se guarda en la base, después se avisa a las billeteras.**
Si Google o Apple están caídos, el sello igual queda registrado, porque la
compra existió. El empleado no puede hacer nada con un error de sincronización
mientras el cliente espera.

**El movimiento registra los sellos sumados, no la diferencia neta.**
Cuando la tarjeta se completa y vuelve a cero, la diferencia neta sería
negativa y el historial mostraría que el cliente perdió sellos el día que ganó
el premio. El consumo se asienta como canje aparte, con delta negativo, así la
suma de movimientos da exactamente el saldo.

**El intermedio de Apple tiene que ser el G4.**
El anterior venció en 2023 y firmar con él produce una tarjeta que el iPhone
rechaza sin decir por qué. `npm run apple:check` lo verifica.

**La seguridad vive en la aplicación, no en la base.**
No hay políticas por fila: el navegador nunca habla directo con Postgres. Todo
pasa por endpoints propios, y el panel pide sesión con mail y contraseña.

**De las contraseñas, sesiones y links de recuperación se guarda el hash.**
Las contraseñas van con `scrypt`, que viene en Node, y una copia de la base
sirve para leer, no para entrar como otro. Login y PIN del mostrador se frenan
quince minutos a los cinco intentos fallidos, contados por comercio y no por
IP, porque una IP argentina puede ser un barrio entero detrás de CGNAT.

---

## Campañas automáticas

Un cron diario (`/api/cron/campaigns`, configurado en `vercel.json`) notifica a:

| Campaña | A quién |
|---|---|
| `inactive` | vinieron dos veces o más y hace 30 días que no aparecen |
| `near_reward` | les faltan uno o dos sellos |
| `birthday` | cumplen años hoy |

Los mensajes admiten `{nombre}`, `{faltan}`, `{premio}` y `{comercio}`.

Respeta el tope de Google de tres notificaciones por tarjeta cada 24 horas, y
se guarda una de margen para los avisos de sello, que son los que el cliente
realmente espera. Cada envío queda registrado para que una corrida repetida no
mande el mismo mensaje dos veces.

---

## Límites de las plataformas

| | Google | Apple |
|---|---|---|
| Notificaciones | 3 por tarjeta cada 24 h | sin tope declarado |
| Sucursales para geo | 10 por clase y 10 por tarjeta | 10 por tarjeta |
| Borrar tarjetas | no existe, se expiran | no aplica |
| Revisión previa | sí, para publicar | no |
| Vencimiento | no aplica | certificado a 1 año |

El certificado de Apple es el que más muerde: al vencer se cortan la firma y las
notificaciones al mismo tiempo. `npm run apple:check` avisa 30 días antes.

---

## Correrlo localmente

Hace falta Node 20 o más nuevo.

```bash
npm install
cp .env.example .env.local   # completar al menos DATABASE_URL
npm run db:apply             # crea las tablas en tu base
npm run seed                 # carga un comercio de prueba e imprime los links
npm run dev
```

Usá una base propia (un proyecto gratis en [Neon](https://console.neon.tech)
alcanza): los comandos que escriben lo hacen contra la base de `DATABASE_URL`.
Sin las credenciales de las billeteras el sitio arranca igual, y las pantallas
que las necesitan avisan que faltan. `.env.example` explica de dónde sale cada
variable.

La guía completa, con cómo desplegar, la lista de comandos y cómo trabajar sin
tocar producción, está en [docs/DESARROLLO.md](docs/DESARROLLO.md).

## Tests

```bash
npm test            # reglas del programa, teléfonos argentinos, firma de Mercado Pago, contraste de colores y sintaxis del SQL
npm run verificar   # lo anterior más tipos y build de producción
```

`npm run test:e2e` recorre el circuito completo contra un servidor levantado
y escribe en la base, así que va contra una base de prueba.

---

## Documentación

| Archivo | Qué tiene |
|---|---|
| [docs/DESARROLLO.md](docs/DESARROLLO.md) | levantar el proyecto, desplegar, comandos y acceso al panel |
| [docs/PRODUCCION.md](docs/PRODUCCION.md) | direcciones, links de prueba y operación del sitio en producción |
| [docs/SETUP-GOOGLE-WALLET.md](docs/SETUP-GOOGLE-WALLET.md) | cómo sacar las credenciales de Google Wallet |
| [docs/SETUP-APPLE-WALLET.md](docs/SETUP-APPLE-WALLET.md) | cómo sacar los certificados de Apple Wallet |
| [docs/LICENCIAS-TERCEROS.md](docs/LICENCIAS-TERCEROS.md) | licencias de lo que usa el proyecto |

## Pendiente

Programa de referidos.

## Autores

Santino Martins ([@santi-ms](https://github.com/santi-ms)) y Santiago Tarnoski.
