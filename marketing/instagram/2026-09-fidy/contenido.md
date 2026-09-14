# Fidy · Primera tanda de Instagram

Piezas listas para exportar desde `exportar/`. Los carruseles van en orden 01→05 (1080 × 1350 px). Las historias son una secuencia 01→03 (1080 × 1920 px). No se publicaron en Instagram.

## Dirección

- Fidy mantiene su violeta, titulares grandes, fotos de cafetería y lenguaje de Argentina con voseo. La composición es más limpia que las publicaciones actuales para que se lea en pantalla chica.
- De [Almendro](https://www.instagram.com/almendroapp/) tomamos la estructura problema → funcionamiento → acción, visible en sus publicaciones sobre [campañas de cumpleaños](https://www.instagram.com/almendroapp/p/Dc_VPdXlN3k/) y [tutoriales de equipo](https://www.instagram.com/almendroapp/p/DcqrhOwDFd7/). No copiamos textos, precios, escenas ni promesas.
- De [Loyalz](https://www.instagram.com/loyalz.co/) tomamos las aperturas en forma de pregunta sobre clientes existentes, como en [este carrusel](https://www.instagram.com/loyalz.co/p/Dc3udWOoODb/). El enfoque de Fidy se centra en las funciones que hoy aparecen en el producto.
- De [Fidy](https://www.instagram.com/fidy.ar/) conservamos la idea central de “clientes que vuelven”, el logo, la paleta y el cierre “Fidelizá. Conectá. Crecé.”

Las fotos de cafetería son fondos generados para esta tanda con la herramienta integrada de imágenes; los textos, tarjetas ilustrativas y logo son composición local. Las pantallas con “vista ilustrativa” no muestran datos de clientes reales.

## Carrusel 1 · Hoy vino. ¿Cómo hacés para que vuelva?

**Objetivo:** explicar el circuito de Fidy a un comercio que todavía usa sellos de papel o no tiene programa.

**Descripción para publicar:**

> Una buena experiencia puede traer a alguien una vez. Darle un motivo para volver es otra cosa. 💜
>
> Con Fidy, tu cliente se suma con un QR y guarda su tarjeta en el celular. Tu equipo registra cada visita; el cliente ve su progreso y vos seguís el movimiento desde el panel.
>
> Sin una app nueva que descargar. Sin tarjetas de papel que se pierden.
>
> ¿Querés verlo funcionando en tu comercio? Escribinos “FIDY” por DM y te mostramos cómo sería.
>
> #Fidy #Fidelización #Comercios #ClientesFrecuentes #Posadas

**Texto alternativo:** Carrusel de cinco placas de Fidy con una escena de cafetería, el problema de lograr una segunda visita, una tarjeta de sellos digital ilustrativa y el recorrido QR → registro → progreso.

## Carrusel 2 · ¿Hay clientes que no volvieron?

**Objetivo:** mostrar que el panel ayuda a detectar ausencias y a retomar el contacto; no presentar WhatsApp como envío automático.

**Descripción para publicar:**

> Hay clientes que venían seguido y un día dejan de aparecer. La pregunta es: ¿te enterás a tiempo? 💜
>
> En el panel de Fidy podés ver quién hace tiempo no vuelve y abrir su WhatsApp para escribirle vos, con el mensaje que tenga sentido para tu negocio.
>
> También podés elegir campañas de avisos en la tarjeta para cumpleaños, inactividad o cuando falta poco para un premio. Vos decidís cuáles activar.
>
> Menos adivinar. Más conversaciones con quienes ya conocen tu local.
>
> Si querés verlo en una demo, escribinos por DM.
>
> #Fidy #ClientesQueVuelven #Fidelización #NegociosLocales #Comercios

**Texto alternativo:** Carrusel de cinco placas de Fidy que muestra una pregunta sobre clientes ausentes, una vista ilustrativa del panel, la opción de abrir WhatsApp y los avisos configurables de la tarjeta.

## Historias · Secuencia de 3

1. `historia-01.png`: agregar sticker nativo **Encuesta** con la pregunta “¿Sabés quién dejó de venir a tu local?” y opciones “Sí, lo sé” / “No tengo idea”. La caja blanca es una guía visual para ubicar el sticker; cubrirla con el sticker al publicar.
2. `historia-02.png`: subir como continuación. Texto sugerido en la historia: “En Fidy ves visitas, detectás ausencias y abrís WhatsApp para escribirles vos.” La tarjeta es una vista ilustrativa, no un dato real.
3. `historia-03.png`: agregar sticker nativo **Enlace** a `https://fidy.com.ar` o pedir respuesta “FIDY” por DM. Texto de acompañamiento: “Te mostramos cómo sería en tu comercio 💜”.

**Nota de publicación:** revisar cualquier condición comercial o campaña activada antes de responder consultas. Estas piezas no prometen aumento de ventas, tiempos de implementación ni precio.

## Prompts de las fotos generadas

1. Fondo 1: foto editorial realista de un café independiente argentino, cliente con teléfono junto a un soporte NFC/QR, luz cálida con acento violeta, espacio oscuro arriba para titular, sin texto, marcas ni interfaz inventada.
2. Fondo 2: foto editorial realista de una cafetería argentina, manos de cliente y barista compartiendo un cappuccino, teléfono con pantalla apagada sobre el mostrador, luz cálida y espacio arriba para titular, sin texto, marcas ni interfaz inventada.

Generación: herramienta integrada `image_gen`; composición tipográfica y exportación: `node render.mjs` con `sharp` del proyecto.
