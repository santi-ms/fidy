# Google Wallet · del cero al acceso real

Guía para dejar de estar en modo demo y poder emitir tarjetas a cualquier
cliente. Son unas dos horas de configuración tuya, más la espera de Google.

**Lo que más demora no es la parte técnica.** Es el perfil de pagos con los
datos de tu empresa. Arrancá por ahí (paso 5) aunque todavía no tengas nada
más listo, porque corre en paralelo con todo lo demás.

---

## Lo que Google pide, en concreto

Para darte acceso de publicación piden exactamente dos cosas:

1. **Perfil de negocio completo**, con un perfil de pagos que identifique a tu
   empresa. Esto es lo que verifica que sos un negocio real.
2. **Al menos una clase de tarjeta creada.** Esto lo hace un script de este
   repo en diez segundos.

Nada más. **Las capturas de pantalla ya no se piden**: era un requisito viejo
que sigue apareciendo en casi todos los tutoriales, y Google lo sacó. No pierdas
tiempo preparándolas.

---

## 1 · Cuenta de emisor

Andá a **https://pay.google.com/business/console**

Ojo con la dirección: no es `business.google.com/wallet` ni el panel de Google
Play. Es una consola aparte.

1. Entrá con la cuenta de Google que va a ser dueña del negocio. Usá una cuenta
   de la empresa, no una personal que después quieras cambiar.
2. Completá el formulario de registro. **El nombre público que pongas es el que
   van a ver los clientes en la tarjeta**, y cambiarlo después es un dolor de
   cabeza. Pensalo antes de escribirlo.
3. Aceptá los términos de la API de Google Wallet.
4. En la tarjeta "Google Wallet API", tocá **Create a pass** →
   **Build your first pass**.
5. Aceptá los términos y se crea tu cuenta de emisor.

Al final tenés un **Issuer ID**: un número de unos 16 dígitos. Anotalo.

**Costo: no hay.** Emitir tarjetas con la API de Google Wallet es gratis. Tu
cuenta de Google Play no tiene nada que ver con esto y no hace falta.

---

## 2 · Habilitar la API en Google Cloud

Andá a
**https://console.cloud.google.com/apis/library/walletobjects.googleapis.com**

Elegí (o creá) un proyecto y tocá **Habilitar**.

---

## 3 · Service account

Es la identidad con la que tu servidor le habla a Google.

1. Andá a
   **https://console.cloud.google.com/iam-admin/serviceaccounts/create**
2. Ponele un nombre, por ejemplo `wallet-emisor`. Creala.
3. **Copiá el email** que queda, con la forma
   `wallet-emisor@tu-proyecto.iam.gserviceaccount.com`.
4. Entrá a la service account → pestaña **KEYS** → **ADD KEY** →
   **Create new key** → **JSON** → **CREATE**.
5. Se descarga un archivo JSON. **Guardalo bien: no se puede volver a
   descargar.** Y nunca lo subas a un repositorio.

---

## 4 · Darle permiso a la service account

Este es el paso que casi todos se saltean, y el que produce el error 403 que
después nadie entiende.

1. Volvé a la consola de **Google Pay & Wallet**.
2. Barra lateral → **Users** → **Invite a user**.
3. Pegá el email de la service account del paso anterior.
4. En "Access level" elegí **Developer**.
5. Invitar.

No hace falta ningún rol de IAM en Google Cloud. La API autoriza contra la lista
de usuarios de la cuenta de emisor, no contra los permisos del proyecto.

---

## 5 · Perfil de negocio y perfil de pagos

**Empezá por acá si querés terminar rápido.** Es el paso que más tarda y el que
más rechazos genera.

En la consola de Google Pay & Wallet, completá el **Business Profile**. Vas a
tener que crear o asociar un **perfil de pagos de Google** con los datos legales
de tu empresa:

- Razón social exacta
- CUIT
- Domicilio fiscal
- Datos de contacto

El nombre y el logo del emisor tienen que coincidir con la identidad real del
negocio. Si el perfil dice una cosa y la tarjeta dice otra, te lo rechazan.

Si todavía no tenés la empresa constituida, se puede hacer como persona física
monotributista, pero los datos tienen que ser consistentes.

---

## 6 · Configurar el proyecto

En `.env.local`, completá con lo del archivo JSON de la service account:

```
GOOGLE_WALLET_ISSUER_ID=3388000000022xxxxxx
GOOGLE_WALLET_CLIENT_EMAIL=wallet-emisor@tu-proyecto.iam.gserviceaccount.com
GOOGLE_WALLET_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"
```

La clave privada va **entre comillas dobles, en una sola línea**, con los saltos
escritos como `\n` literales. Es exactamente como viene en el campo
`private_key` del JSON: copialo tal cual, con las comillas.

Verificá que todo esté bien:

```bash
npx tsx scripts/google-check.ts
```

Te dice cuál de los cuatro errores típicos tenés: falta una variable, la clave
está mal pegada, la service account no está invitada, o la API no está
habilitada.

---

## 7 · Crear la clase

Editá `config/demo-program.json` con los datos de tu marca. El campo obligatorio
es `logoUri`: una imagen **cuadrada, mínimo 660×660, en HTTPS público**.

Tres reglas sobre las imágenes que Google no perdona:

- **HTTPS sí o sí.** No descarga `http://` ni `localhost`.
- **Sin redirecciones.** Si tu URL responde 302, la imagen no carga.
- **Se recorta en círculo.** Dejá un 15 % de margen alrededor del logo o se
  come los bordes.

Si todavía no tenés dónde alojarla, serví el archivo desde la carpeta
`public/` del propio proyecto una vez desplegado, o usá cualquier alojamiento
de imágenes con HTTPS.

Después:

```bash
npx tsx scripts/google-create-class.ts
```

Con eso ya cumplís el segundo requisito.

---

## 8 · Pedir el acceso

En la consola de Google Pay & Wallet, sección **Google Wallet API**, buscá el
recuadro **"Get publishing access"** y tocá **"Request publishing access"**.

**Cuánto tarda: Google no publica ningún plazo.** Los reportes de la comunidad
hablan de 2 a 10 días hábiles, pero no hay compromiso. Por eso conviene pedirlo
apenas tengas los dos requisitos, aunque el producto no esté terminado.

---

## Mientras tanto: qué se puede y qué no

En modo demo la API funciona completa. Podés crear clases, emitir tarjetas,
actualizarlas y mandar notificaciones. Las dos limitaciones son:

- **Solo pueden guardar la tarjeta** las cuentas de Google que figuren como
  Admin o Developer del emisor, o que agregues como cuentas de prueba en
  la consola.
- **Cada tarjeta muestra el cartel `[TEST ONLY]`.**

Lo importante: **cuando Google aprueba, el cartel desaparece solo de todas las
tarjetas ya emitidas.** No hay que volver a emitir nada, ni migrar clientes.

Eso significa que podés hacer el piloto con dos o tres comercios antes de la
aprobación, agregando las cuentas de Google de sus clientes como cuentas de
prueba. Es engorroso para más de veinte personas, pero alcanza para validar.

---

## Por qué te lo pueden rechazar

En orden de frecuencia:

1. **Perfil de negocio incompleto**, casi siempre por el perfil de pagos.
2. **No hay ninguna clase creada.**
3. **El nombre o el logo no coinciden** con la identidad real del negocio.
4. **Imágenes rotas**: 404, http en vez de https, o redirecciones. El revisor
   ve la tarjeta rota y la rechaza.
5. **Contenido de prueba olvidado**: nombres tipo "Issuer name", "Program name",
   o las imágenes de ejemplo del tutorial de Google.
6. **Botón mal usado.** Hay que usar el asset oficial de "Añadir a Google
   Wallet", con al menos 48 dp de alto, sin modificar colores ni tipografía, y
   no puede ser más chico que otros botones de la misma pantalla. Los assets
   oficiales, en español, están en la documentación de Google.

---

## Límites que importan después

| Límite | Valor |
|---|---|
| Llamadas a la API | 20 por segundo |
| Notificaciones push | 3 por tarjeta cada 24 horas |
| Sucursales para geo-notificación | 10 por clase y 10 por tarjeta |
| Largo seguro del link para guardar | 1800 caracteres |
| Latencia p99 de la API | unos 5 segundos (usar timeout de 10) |

Tres cosas que conviene saber desde el principio:

- **No existe borrar.** Ni clases ni tarjetas. Se marcan como expiradas. Los IDs
  no se reciclan, así que pensá bien el esquema de nombres.
- **Solo cinco campos disparan notificación**, y para una tarjeta de sellos el
  único útil es el contador. Por eso el código guarda los sellos en
  `loyaltyPoints.balance` como texto y no en la imagen.
- **La imagen de la grilla se cachea por URL.** Si servís siempre la misma URL
  con bytes distintos, el cliente sigue viendo los sellos viejos durante días.
  Por eso la URL lleva el número de sellos adentro.

---

## Argentina

Google Wallet está disponible en el país desde junio de 2026, y las tarjetas de
fidelidad no tienen restricción regional: no dependen de las redes de pago.

La fricción real es el perfil de pagos, que exige una entidad argentina
verificable. No es un problema de la API.

Antes de comprometerte con un cliente, hacé una prueba de treinta minutos:
emitir una tarjeta en modo demo y guardarla desde una cuenta de Google
argentina. Con eso queda zanjado.
