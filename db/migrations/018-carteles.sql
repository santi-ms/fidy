-- ============================================================================
--  Carteles: el QR impreso deja de estar casado con un comercio
-- ============================================================================
--
--  Hasta hoy el QR del mostrador codificaba /alta/{slug} directo. Funciona, y
--  el slug es inmutable justamente para que el cartel no quede viejo. Pero
--  tiene dos costos que recién se ven cuando hay acrílicos de por medio:
--
--   1. Hay que saber a qué comercio va ANTES de mandar a imprimir. No se puede
--      imprimir una tanda y venderla después. Y un local que cierra se lleva su
--      acrílico a la basura, porque su QR no sirve para nadie más.
--   2. No se puede contar. Hoy sabemos cuántos se anotaron, nunca cuántos
--      escanearon y se fueron. Ese cociente es el que dice si el problema es el
--      cartel, el lugar donde está parado, o la oferta.
--
--  Con esto, lo que va impreso es un código corto y sin dueño: /q/K7M3PQ. El
--  código se asigna a un comercio desde el panel de agencia, se reasigna
--  cuando hace falta, y cuenta cada escaneo.
--
--  EL MISMO CÓDIGO VA EN EL STICKER NFC que se pega atrás del acrílico, así el
--  cartel y el sticker siguen apuntando al mismo lado para siempre y no hay que
--  volver a grabar el sticker nunca.
--
--  De paso el QR se achica: /q/K7M3PQ son 28 caracteres contra los 38 de
--  /alta/cafe-martinez, y eso baja el código de 37 a 33 módulos. Impreso en los
--  mismos milímetros, cada módulo queda más grande y la cámara engancha antes.
--
--  Por qué `on delete set null` y no `cascade`: si se borra el comercio, el
--  acrílico sigue existiendo arriba de un mostrador. La fila tiene que quedar,
--  sin dueño, lista para que alguien la vuelva a asignar. Borrarla dejaría un
--  cartel impreso apuntando a un código que no existe.

create table if not exists carteles (
  -- Lo que va impreso. Alfabeto sin caracteres ambiguos, como los seriales.
  codigo       text primary key,
  business_id  uuid references businesses(id) on delete set null,
  -- Para acordarse de cuál es cuál mientras están en la caja sin repartir:
  -- "lote de septiembre", "el que le dejé a Marta".
  nota         text,
  escaneos     integer not null default 0,
  primer_escaneo_at timestamptz,
  ultimo_escaneo_at timestamptz,
  asignado_at  timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists carteles_business_idx on carteles(business_id);

-- Para listar primero los que están sin asignar, que son los que hay que
-- repartir.
create index if not exists carteles_sin_asignar_idx on carteles(created_at desc)
  where business_id is null;
