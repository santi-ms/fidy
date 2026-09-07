-- La foto del comercio, la franja que se ve en la tarjeta.
--
-- Se guarda en la base y no en un servicio de archivos aparte. La razón no es
-- pereza: son fotos de 1125x369 a unos 120 kB, y con cien comercios eso son
-- doce megas. Postgres las mueve a TOAST solo y ni se entera. Meter Vercel Blob
-- o Cloudinary para eso sería sumar un proveedor, una factura, una credencial
-- más que rotar y una cosa más que se puede caer, para ahorrar doce megas.
--
--   hero_blob    — el JPEG ya procesado, recortado a 3:1 y con las medidas
--                  de Apple 3x, que es la más grande de las dos. De ahí se
--                  derivan las de Google y las de Apple 2x al vuelo.
--   hero_mime    — siempre image/jpeg hoy. Va guardado igual: el día que
--                  entre un PNG con transparencia, la respuesta tiene que
--                  poder decir la verdad.
--   hero_version — se incrementa en cada cambio y viaja EN LA URL.
--
-- Lo de la versión es lo importante y es la misma trampa que ya nos comimos
-- con la grilla de sellos: Google descarga la imagen y la cachea en su CDN
-- indexada por URL. Si servimos siempre /api/foto/cafe.jpg y le cambiamos los
-- bytes, el comercio cambia la foto y sus clientes siguen viendo la vieja
-- durante días, sin ninguna forma de forzar la actualización. Con la versión
-- adentro de la dirección, cada foto es un recurso nuevo y el caché juega a
-- favor en vez de en contra.

alter table businesses add column if not exists hero_blob bytea;
alter table businesses add column if not exists hero_mime text;
alter table businesses add column if not exists hero_version integer not null default 0;
