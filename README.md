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

Lo único que falta para emitir tarjetas de verdad son las credenciales de
Google y de Apple. El resto ya corre en producción.

| | Estado |
|---|---|
| Sitio | desplegado en Vercel, equipo KodoLab |
| Base de datos | Neon, proyecto `fidelizacion`, región São Paulo |
| Esquema | aplicado, 39 sentencias |
| Datos de prueba | comercio "Café Demo" con programa de sellos y campañas |
| Campañas automáticas | corren a las 11 de la mañana, hora argentina |
| Google Wallet | funcionando, en modo demostración hasta que Google apruebe |
| Panel de agencia | alta de comercios sin tocar la base |
| Apple Wallet | funcionando, certificado vence el 4/10/2027 |

Los links de prueba y todo lo de producción están en `docs/PRODUCCION.md`.

---

## Cómo arrancar

```bash
npm install
npm run dev
```

La conexión a la base ya está en `.env.local`. Si necesitás recrearla:

```bash
npm run db:apply && npm run seed
```

Para desplegar un cambio:

```bash
npx vercel deploy --prod
```

---

## Las pantallas

| Ruta | Quién la usa |
|---|---|
| `/alta/[comercio]` | el cliente, al escanear el QR del mostrador |
| `/t/[codigo]` | el cliente, para guardar la tarjeta y ver sus sellos |
| `/scan` | el empleado, para sumar sellos |
| `/panel/[token]` | el dueño del comercio |
| `/cartel/[comercio]` | el cartel con el QR, para imprimir |

El panel se accede con un link que lleva un token, sin contraseña. El dueño de
un café entra desde el celular entre dos clientes: si tiene que recordar una
clave, no entra nunca. El token se puede regenerar si se filtra.

`npm run seed` imprime los links de prueba, incluido el del panel.

---

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | levanta el proyecto |
| `npm test` | lógica del programa, teléfonos argentinos y sintaxis del SQL |
| `npm run test:e2e` | recorre el circuito completo contra el servidor levantado |
| `npm run db:apply` | aplica el esquema a la base |
| `npm run seed` | carga el comercio de prueba |
| `npm run google:check` | verifica las credenciales de Google Wallet |
| `npm run google:class` | crea la clase de tarjeta en Google |
| `npm run google:demo` | emite una tarjeta de prueba y da el link para guardarla |
| `npm run apple:check` | verifica los certificados de Apple y firma una tarjeta |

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

Cobro por Mercado Pago, panel multi-comercio para la agencia, landing comercial
y programa de referidos. Nada de eso bloquea el piloto.

## Panel de agencia

Dar de alta un comercio no requiere tocar la base: `/admin/[token]` crea el
comercio, su programa, un empleado con PIN, las campañas por defecto y la clase
en Google Wallet en una sola operación, y devuelve los links para mandarle al
cliente por WhatsApp. El token vive en `ADMIN_TOKEN`.
