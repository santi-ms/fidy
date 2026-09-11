# Plataforma de fidelización

Tarjetas de sellos, puntos, descuento, cashback, abono y gift card que viven en
Google Wallet y Apple Wallet. Sin aplicación que instalar, ni para el cliente ni
para el comercio.

Hecho para Argentina: precios en pesos, WhatsApp como canal, y Google Wallet
como plataforma prioritaria porque casi nueve de cada diez celulares del país
son Android.

---

## Estado

**En línea: https://fidy.com.ar**

El circuito completo funciona: alta del cliente, sellado, premio, panel del
comercio, cartel imprimible y campañas automáticas.

Las dos billeteras ya emiten tarjetas reales, y desde el 9 de septiembre de
2026 Google otorgó el acceso de publicación: cualquier cuenta de Google puede
guardar una tarjeta, no sólo las dadas de alta como prueba.

| | Estado |
|---|---|
| Sitio | desplegado en Vercel, equipo KodoLab |
| Base de datos | Neon, proyecto `fidelizacion`, región São Paulo |
| Esquema | aplicado, 39 sentencias |
| Datos de prueba | comercio "Café Demo" con programa de sellos y campañas |
| Campañas automáticas | corren a las 11 de la mañana, hora argentina |
| Google Wallet | funcionando, con acceso de publicación desde el 9/9/2026 |
| Panel de agencia | alta de comercios sin tocar la base |
| Apple Wallet | funcionando, certificado vence el 4/10/2027 |

Los links de prueba y todo lo de producción están en `docs/PRODUCCION.md`.

---

## Cómo arrancar

Hace falta Node 20 o más nuevo (`node --version`).

```bash
npm install
```

Después las variables de entorno. `.env.local` **no está en el repositorio** —
tiene las credenciales— así que en un clon nuevo no existe y hay que crearlo.
Dos caminos:

**Si tenés acceso al equipo de Vercel** (lo más rápido):

```bash
npx vercel link
npx vercel env pull .env.local
```

**Si no**, copiá `.env.example` a `.env.local` y completá los valores. El
archivo dice de dónde sale cada uno. Lo mínimo para levantar el proyecto es
`DATABASE_URL`; sin las credenciales de las billeteras el sitio arranca igual y
las pantallas que las necesitan avisan que faltan.

```bash
npm run dev
```

### Trabajar sin romper producción

**Leé esto antes de correr nada que escriba.**

El `.env.local` que baja de Vercel apunta a la base de **producción**: los
comercios que están usando Fidy hoy, con sus clientes y sus tarjetas ya
emitidas en billeteras de verdad. Con ese archivo puesto, tu `localhost` no es
un entorno de prueba: es la misma base que el sitio real. Un `npm run seed` o
un `npm run db:apply` corridos "para ver qué pasa" les pasan a ellos.

Para experimentar tranquilo, armate tu propia base: creá un proyecto gratis en
[Neon](https://console.neon.tech), poné **esa** cadena en tu `DATABASE_URL`, y
levantá el esquema:

```bash
npm run db:apply   # crea las tablas
npm run seed       # carga un comercio de prueba y te imprime los links
```

Ahí sí, rompé lo que quieras.

Los comandos que escriben (`db:apply`, `seed`, `test:e2e`, `showroom`,
`qa-tipos`) te avisan y piden confirmación cuando detectan que estás apuntando
a producción. No confíes sólo en eso: mirá el `DATABASE_URL` antes.

### Desplegar

Desplegar es empujar a `main`:

```bash
git push origin main
```

Vercel buildea desde GitHub y publica en fidy.com.ar en cerca de un minuto.
Cualquier otra rama genera su propia URL de prueba sin tocar producción, así
que para algo grande conviene abrir rama, mirar la preview y después mergear.

No uses `npx vercel deploy --prod`: sube tu carpeta local salteando GitHub, y
deja producción corriendo un código que no está en ningún commit.

**Por qué hay una acción de GitHub en el medio.** El equipo de Vercel está en
plan Hobby, y Hobby sólo despliega los commits del dueño de la cuenta: un
commit firmado por cualquier otra persona queda en `Blocked`, con el trabajo
sin publicar y sin que nadie se entere salvo mirando el tablero de Vercel. Nos
pasó el 8 de septiembre de 2026.

`.github/workflows/desplegar.yml` lo resuelve desplegando por CLI con un token:
un despliegue por CLI se atribuye al dueño del token y no al autor del commit,
así que sale igual quien haya empujado. Necesita el secreto `VERCEL_TOKEN` en
el repositorio; el propio archivo explica cómo cargarlo.

Un camino que NO funciona, por si a alguien se le ocurre: el deploy hook de
Vercel. Vercel igual mira quién firmó el commit de arriba de `main` y lo
bloquea lo mismo. Está probado.

Si un push no publica, mirar la pestaña **Actions** del repositorio antes que
el tablero de Vercel: si falta el secreto, la acción falla ahí y lo dice.

Si algún día pasan a Vercel Pro, esta acción se puede borrar y vuelve a
alcanzar con la integración de Vercel a secas.

---

## Las pantallas

| Ruta | Quién la usa |
|---|---|
| `/` | la portada comercial, y lo que revisa Google |
| `/alta/[comercio]` | el cliente, al escanear el QR del mostrador |
| `/t/[codigo]` | el cliente, para guardar la tarjeta y ver sus sellos |
| `/scan` | el empleado, para sumar sellos |
| `/panel/[token]` | el dueño del comercio |
| `/cartel/[comercio]` | el cartel con el QR, para imprimir |
| `/admin/[token]` | vos, para dar de alta comercios |
| `/registro` | alta autoservicio, apagada hasta que Google apruebe |
| `/pago/[token]` | suscripción por Mercado Pago, apagada sin `MP_ACCESS_TOKEN` |
| `/estado` | tablero de configuración, sin enlaces desde ningún lado |

### Cómo entra el comercio a su panel

Con mail y contraseña. El link que lleva el token sigue existiendo y sigue
siendo la dirección del panel, pero **dejó de ser la llave**: sin una sesión
abierta lleva a la pantalla de entrar.

El cambio salió de un caso concreto y nada raro: el dueño le reenvía el link a
un empleado por WhatsApp para mostrarle algo, y ese empleado queda con acceso
permanente a cambiar el programa y a bajarse el CSV con los teléfonos de todos
los clientes. Son datos personales de terceros, y la Ley 25.326 los pone en
cabeza del comercio.

| Pantalla | Cuándo |
|---|---|
| `/panel/[token]` | la de siempre; ahora exige sesión |
| `/panel/crear-acceso/[token]` | la primera vez, para elegir mail y contraseña |
| `/panel/entrar` | mail y contraseña |
| `/panel/olvide` | pide el link de recuperación |
| `/panel/nueva-clave/[token]` | elige una nueva desde el link del mail |

Los comercios que ya andaban no se rompen: su link los lleva a crear el acceso,
y recién ahí deja de alcanzar por sí solo.

Las contraseñas van con `scrypt`, que viene en Node. De las sesiones y de los
links de recuperación se guarda el hash, no el token: una copia de la base
sirve para leer, no para entrar como otro. A los cinco intentos fallidos el
comercio se frena quince minutos, contado por comercio y no por IP, porque una
IP argentina puede ser un barrio entero detrás de CGNAT.

**Si un comercio se queda afuera**, en el panel de agencia cada fila tiene
`Destrabar`: le borra la contraseña y **le cambia el link del panel**. El botón
muestra el link nuevo para copiarlo y mandárselo; el que tenía guardado deja de
abrir nada. Con el nuevo elige una contraseña, igual que la primera vez. Se
cambia porque un link sin contraseña es un vale para el primero que lo abre, y
el viejo ya anduvo dando vueltas por WhatsApp. Mientras `RESEND_API_KEY` no
esté cargada no salen los mails de recuperación, y destrabar es la única forma
de resolverlo.

El PIN del mostrador tiene el mismo freno que el login: cinco PIN equivocados
seguidos y ese comercio no acepta más PIN por quince minutos, desde `/scan` y
desde entregar un premio. Se cuenta por comercio, en la misma tabla
`login_intentos`, con la clave `pin:{business_id}`.

`npm run seed` imprime los links de prueba, incluido el del panel.

---

## Comandos

| Comando | Qué hace | Escribe |
|---|---|---|
| `npm run dev` | levanta el proyecto | no |
| `npm test` | lógica del programa, teléfonos argentinos y sintaxis del SQL | no |
| `npm run verificar` | tipos, lint y build, todo junto | no |
| `npm run cifras` | qué números tiene la base, contra los que dice la portada | no |
| `npm run google:check` | verifica las credenciales de Google Wallet | no |
| `npm run apple:check` | verifica los certificados de Apple y firma una tarjeta | no |
| `npm run db:apply` | aplica el esquema y las migraciones | **sí** |
| `npm run seed` | carga el comercio de prueba | **sí** |
| `npm run test:e2e` | recorre el circuito completo contra el servidor levantado | **sí** |
| `npm run google:class` | crea la clase de tarjeta en Google | **sí, y no se borra** |
| `npm run google:demo` | emite una tarjeta de prueba y da el link para guardarla | **sí** |
| `npm run showroom` | carga tarjetas de muestra para sacar capturas | **sí** |

**Antes de empujar, corré `npm run verificar`.** Hace lo mismo que hace Vercel
al buildear: si pasa acá, el deploy no se va a caer por tipos ni por lint.

La columna "Escribe" no es decorativa. Los que escriben lo hacen contra la base
que diga tu `DATABASE_URL`, y si bajaste el `.env.local` de Vercel, esa es la de
producción. Los de Google crean objetos que **no se pueden borrar nunca**: la
API no tiene borrado, sólo vencimiento.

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

src/app/api/
  enroll            alta del cliente
  scan              registrar una compra
  hero/…            grilla de sellos como imagen, versionada por estado
  qr/…              QR del mostrador
  wallet/google/…   link para guardar en Google
  wallet/pass/…     descarga del .pkpass
  wallet/v1/…       web service de Apple: registro, cambios, actualización
  cron/campaigns    campañas automáticas
```

---

## Decisiones que conviene no revertir sin leer el motivo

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
pasa por endpoints propios, y el panel se protege con el token del link.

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

## Falta

**Programa de referidos.** Nada más. No bloquea el piloto.

Tres cosas están **hechas y desplegadas, pero apagadas a propósito**, esperando
que Google apruebe el acceso de publicación:

| Qué | Cómo se prende |
|---|---|
| Cobro por Mercado Pago | cargar `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET` |
| Alta autoservicio en `/registro` | `NEXT_PUBLIC_AUTOSERVICIO=1` |

Sin `MP_ACCESS_TOKEN` las pantallas de pago devuelven 404 a propósito, así que
si estás en un clon nuevo y `/pago` no te anda, no está roto: está apagado.

## Panel de agencia

Dar de alta un comercio no requiere tocar la base: `/admin/[token]` crea el
comercio, su programa, un empleado con PIN, las campañas por defecto y la clase
en Google Wallet en una sola operación, y devuelve los links para mandarle al
cliente por WhatsApp. El token vive en `ADMIN_TOKEN`.
