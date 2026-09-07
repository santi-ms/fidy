# Apple Wallet · certificados y puesta en marcha

Buena noticia primero: **Apple no revisa nada.** No hay aprobación, no hay
espera, no hay App Store. Los certificados se emiten al instante. Con tu cuenta
de Apple Developer ya paga, esto son cuarenta minutos de terminal.

La contra es que un error de configuración no da ningún mensaje: el iPhone
simplemente se niega a abrir la tarjeta. Por eso la guía es puntillosa.

---

## 1 · Crear el Pass Type ID

1. Entrá a **developer.apple.com** → **Certificates, Identifiers & Profiles**
2. **Identifiers** → botón **+**
3. Elegí **Pass Type IDs** → Continue
4. Completá:
   - **Description**: `Fidelizacion`
   - **Identifier**: `pass.com.tumarca.fidelidad`

   Tiene que empezar con `pass.` sí o sí. Usá tu dominio al revés.
5. Register.

---

## 2 · Generar el pedido de certificado

No hace falta Keychain Access ni una Mac. Con OpenSSL alcanza. En Windows lo
tenés dentro de Git Bash.

```bash
mkdir -p certs && cd certs

openssl genrsa -out pass.key 2048

openssl req -new -key pass.key -out pass.csr \
  -subj "/emailAddress=TU@EMAIL.COM/CN=Fidelizacion Pass/C=AR"
```

Quedan dos archivos: `pass.key`, que es tu clave privada y no sale nunca de tu
máquina, y `pass.csr`, que es el pedido que le mandás a Apple.

---

## 3 · Emitir el certificado

1. En el portal, **Certificates** → **+**
2. Elegí **Pass Type ID Certificate** → Continue
3. Seleccioná el Pass Type ID del paso 1
4. Subí `pass.csr`
5. Descargá el `.cer` y guardalo en `certs/pass.cer`

---

## 4 · Convertir al formato que usa Node

```bash
cd certs

# El certificado, de DER a PEM
openssl x509 -inform DER -outform PEM -in pass.cer -out signerCert.pem

# La clave privada, cifrada con una contraseña
openssl rsa -in pass.key -out signerKey.pem -aes256 -passout pass:TU_PASSPHRASE
```

Anotá la contraseña que usaste: va en `APPLE_KEY_PASSPHRASE`.

---

## 5 · El certificado intermedio de Apple

**Este es el paso donde falla casi todo el mundo.**

Desde enero de 2022, los certificados de Pass Type ID los emite la autoridad
intermedia **WWDR G4**. La anterior venció en febrero de 2023. Si firmás con la
vieja, el archivo se arma bien, se descarga bien, y el iPhone lo rechaza sin
decir nada. La mitad de los tutoriales que vas a encontrar todavía te mandan a
descargar la vencida.

```bash
curl -O https://www.apple.com/certificateauthority/AppleWWDRCAG4.cer
openssl x509 -inform DER -outform PEM -in AppleWWDRCAG4.cer -out wwdr.pem
```

Comprobá que tu certificado efectivamente venga de G4:

```bash
openssl x509 -in signerCert.pem -noout -issuer -dates
```

Tiene que aparecer `OU=G4` en la línea del emisor. Si dice otra cosa, no sigas:
descargá el intermedio correcto.

De paso, anotá tu **Team ID**: son los 10 caracteres que salen en `OU=` acá.

```bash
openssl x509 -in signerCert.pem -noout -subject
```

---

## 6 · Cargar en el proyecto

Las variables de entorno no admiten saltos de línea, así que los certificados
van en base64.

```bash
# Git Bash / Linux / macOS
echo "APPLE_CERT_PEM_BASE64=$(base64 -w0 signerCert.pem)"
echo "APPLE_KEY_PEM_BASE64=$(base64 -w0 signerKey.pem)"
echo "APPLE_WWDR_PEM_BASE64=$(base64 -w0 wwdr.pem)"
```

En macOS, `base64` no lleva `-w0`: usá `base64 -i archivo.pem`.

Pegá las tres líneas en `.env.local` y completá el resto:

```
APPLE_PASS_TYPE_ID=pass.com.tumarca.fidelidad
APPLE_TEAM_ID=AB12CD34EF
APPLE_KEY_PASSPHRASE=la_que_pusiste_arriba
```

Verificá:

```bash
npx tsx scripts/apple-check.ts
```

---

## 7 · Probar en un iPhone

Levantá el proyecto, entrá desde el iPhone a la página de una tarjeta y tocá
"Agregar a Apple Wallet".

Para probar **actualizaciones y notificaciones** el sitio tiene que estar en un
dominio HTTPS público con certificado válido. Con `localhost` el iPhone ni
intenta registrarse. Un túnel tipo ngrok sirve para probar; para producción,
desplegá.

---

## Lo que hay que saber antes de que muerda

### El certificado vence en un año, y se lleva puesto el push

Cuando vence:

- No podés firmar tarjetas nuevas.
- **Dejan de funcionar las notificaciones**, porque el mismo certificado es el
  que autentica contra el servidor de Apple.

Las tarjetas ya instaladas siguen andando: el iPhone valida contra la fecha de
firma, no contra la actual. Pero los sellos dejan de actualizarse, que es lo
mismo que estar roto.

Los certificados **no se renuevan**: se emite uno nuevo contra el mismo Pass
Type ID. Apple permite tener dos activos a la vez, así que se puede solapar y
cambiar sin cortar el servicio. **Ponete una alarma treinta días antes.**

### Por qué una tarjeta no abre

En orden de frecuencia:

1. Intermedio equivocado. Tiene que ser **G4**.
2. **Falta `icon.png`.** Es obligatorio y el error es mudo. El código de este
   repo siempre genera uno, aunque el comercio no tenga logo.
3. El manifiesto no coincide con los archivos del paquete.
4. El zip tiene una carpeta adentro, o archivos `__MACOSX` / `.DS_Store`. Nunca
   comprimas con el menú de Finder.
5. El `teamIdentifier` no coincide con el del certificado.
6. El `serialNumber` mandado como número en vez de texto.
7. Colores en hexadecimal. Apple documenta `rgb(r, g, b)`.

Para diagnosticar en serio: conectá el iPhone a una Mac, abrí **Console.app** y
filtrá por el proceso **`passd`**. Ahí sí aparecen los errores reales.

Sin Mac a mano, el endpoint `/api/wallet/v1/log` de este proyecto recibe los
errores que el propio Wallet reporta. Aparecen en los logs del servidor.

### Las notificaciones tienen una sola vía

Apple dispara la notificación comparando **valores de campos de texto** entre la
tarjeta vieja y la nueva. **Cambiar la imagen no notifica nada.**

Por eso el contador de sellos va en un campo de texto con `changeMessage`, y la
grilla de sellos es solo refuerzo visual. Si algún día alguien mueve el contador
a la imagen "para que quede más limpio", los clientes van a sumar sellos sin
enterarse nunca, y el circuito que justifica todo el producto deja de existir.

### Otros límites

| Límite | Valor |
|---|---|
| Ubicaciones por tarjeta | 10 |
| Campos secundarios + auxiliares al frente | 4 en total |
| Entorno de push | solo producción, no hay sandbox |
| Contenido del push | objeto vacío `{}` |

El tope de 10 ubicaciones importa si algún cliente tiene más de diez sucursales.
La salida es personalizar cada tarjeta con las diez más cercanas al cliente y
actualizarlas cuando se mueve.

---

## Argentina

Las tarjetas funcionan igual que en cualquier país: no hay restricción regional.
Apple Pay no está disponible acá, pero las tarjetas de Wallet son otra cosa y
siempre funcionaron.

Los montos y fechas se formatean solos según el idioma del aparato: si mandás
`currencyCode: "ARS"` con un número, un iPhone en español argentino muestra
`$ 1.500,00` sin que hagas nada.

Los textos tuyos no se traducen solos. Como el negocio es argentino, van
escritos en español directamente en la tarjeta, sin carpetas de idioma. Es lo
más simple y lo que menos se rompe.
