# Guía de desarrollo

Lo que hace falta para trabajar en Fidy: levantarlo, no romper producción,
desplegar y los comandos. La descripción del producto está en el
[README](../README.md); las direcciones y los links de producción, en
[PRODUCCION.md](PRODUCCION.md).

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
el repositorio; el propio archivo explica cómo cargarlo. Los commits de Santi
la saltean, porque esos ya los publica la integración de Vercel.

Además, `.github/workflows/ci.yml` corre `npm run verificar` en cada push y en
cada pull request, sin secretos ni base de datos.

Un camino que NO funciona, por si a alguien se le ocurre: el deploy hook de
Vercel. Vercel igual mira quién firmó el commit de arriba de `main` y lo
bloquea lo mismo. Está probado.

Si un push no publica, mirar la pestaña **Actions** del repositorio antes que
el tablero de Vercel: si falta el secreto, la acción falla ahí y lo dice.

Si algún día pasan a Vercel Pro, esta acción se puede borrar y vuelve a
alcanzar con la integración de Vercel a secas.

---

## Comandos

| Comando | Qué hace | Escribe |
|---|---|---|
| `npm run dev` | levanta el proyecto | no |
| `npm test` | lógica del programa, teléfonos argentinos y sintaxis del SQL | no |
| `npm run verificar` | tipos, tests, SQL y build de producción, todo junto | no |
| `npm run cifras` | qué números tiene la base, contra los que dice la portada | no |
| `npm run google:check` | verifica las credenciales de Google Wallet | no |
| `npm run apple:check` | verifica los certificados de Apple y firma una tarjeta | no |
| `npm run db:apply` | aplica el esquema y las migraciones | **sí** |
| `npm run seed` | carga el comercio de prueba | **sí** |
| `npm run test:e2e` | recorre el circuito completo contra el servidor levantado | **sí** |
| `npm run google:class` | crea la clase de tarjeta en Google | **sí, y no se borra** |
| `npm run google:demo` | emite una tarjeta de prueba y da el link para guardarla | **sí** |
| `npm run showroom` | carga tarjetas de muestra para sacar capturas | **sí** |

**Antes de empujar, corré `npm run verificar`.** Compila igual que Vercel al
buildear: si pasa acá, el deploy no se va a caer por tipos.

La columna "Escribe" no es decorativa. Los que escriben lo hacen contra la base
que diga tu `DATABASE_URL`, y si bajaste el `.env.local` de Vercel, esa es la de
producción. Los de Google crean objetos que **no se pueden borrar nunca**: la
API no tiene borrado, sólo vencimiento.

---

## Cómo entra el comercio a su panel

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

## Funciones que se prenden con variables

Hay partes desplegadas que no hacen nada hasta que se carga su variable:

| Qué | Cómo se prende |
|---|---|
| Cobro por Mercado Pago | cargar `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET` |
| Alta autoservicio en `/registro` | `NEXT_PUBLIC_AUTOSERVICIO=1` |
| Mails de recuperación y avisos | `RESEND_API_KEY` |

Sin `MP_ACCESS_TOKEN` las pantallas de pago devuelven 404 a propósito, así que
si estás en un clon nuevo y `/pago` no te anda, no está roto: está apagado.

---

## Panel de agencia

Dar de alta un comercio no requiere tocar la base: `/admin/[token]` crea el
comercio, su programa, un empleado con PIN, las campañas por defecto y la clase
en Google Wallet en una sola operación, y devuelve los links para mandarle al
cliente por WhatsApp. El token vive en `ADMIN_TOKEN`.
