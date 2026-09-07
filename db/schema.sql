-- ============================================================================
--  Plataforma de fidelización · esquema
--  Postgres 17 sobre Neon.
--
--  La seguridad vive en la capa de aplicación, no en la base:
--   · El backend es el único que se conecta, con el rol dueño.
--   · El panel del comercio se accede con un token largo por link.
--   · El escáner y el alta pasan siempre por endpoints propios.
--
--  Es a propósito. Las políticas por fila sirven cuando el navegador habla
--  directo con la base; acá nunca lo hace, así que agregarían complejidad sin
--  cerrar ningún agujero real.
-- ============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "citext";

-- ---------------------------------------------------------------------------
--  COMERCIOS (tus clientes)
-- ---------------------------------------------------------------------------

create table if not exists businesses (
  id                 uuid primary key default gen_random_uuid(),
  slug               text unique not null,             -- para URLs: /alta/cafe-martinez
  name               text not null,
  legal_name         text,
  cuit               text,
  phone              text,                             -- WhatsApp del comercio
  email              citext,

  -- Identidad visual de la tarjeta
  logo_url           text,
  hero_url           text,
  brand_color        text not null default '#111111',  -- fondo de la tarjeta
  text_color         text not null default '#FFFFFF',

  -- Ubicación principal (para geo-push)
  address            text,
  city               text,
  province           text,
  lat                double precision,
  lng                double precision,

  -- Estado comercial
  status             text not null default 'trial'
                     check (status in ('trial','active','paused','churned')),
  trial_ends_at      timestamptz,

  -- Plan. El gratis tiene un tope de tarjetas activas que se verifica en el
  -- alta; ver src/lib/plans.ts, que es la única fuente de verdad del tope.
  plan               text not null default 'free'
                     check (plan in ('free','mensual','anual')),
  plan_started_at    timestamptz,
  plan_price_ars     numeric(12,2),
  mp_subscription_id text,                             -- Mercado Pago

  -- Acceso al panel: el dueño guarda el link en favoritos y entra sin
  -- contraseña. Un dueño de café no recuerda una clave más; si tiene que
  -- resetearla, no entra nunca. El token se puede regenerar si se filtra.
  panel_token        text not null unique
                     default encode(gen_random_bytes(24), 'hex'),

  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists businesses_status_idx on businesses(status);

-- Sucursales. La geo-push usa estas coordenadas.
create table if not exists locations (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name        text not null,
  address     text,
  lat         double precision,
  lng         double precision,
  created_at  timestamptz not null default now()
);

create index if not exists locations_business_idx on locations(business_id);

-- ---------------------------------------------------------------------------
--  PROGRAMAS (los seis tipos de tarjeta)
-- ---------------------------------------------------------------------------

create table if not exists programs (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references businesses(id) on delete cascade,

  type              text not null check (type in
                      ('stamps','points','discount','cashback','membership','giftcard')),
  name              text not null,                     -- "Café gratis cada 10"
  description       text,
  active            boolean not null default true,

  -- SELLOS
  stamps_required   int,                               -- 10
  reward_text       text,                              -- "un café de regalo"

  -- PUNTOS: cuántos puntos por cada $1 gastado
  points_per_unit   numeric(10,4),

  -- DESCUENTO / CASHBACK: niveles
  -- [{"name":"Bronce","threshold":0,"value":5}, {"name":"Oro","threshold":150000,"value":12}]
  tiers             jsonb,

  -- SUSCRIPCIÓN
  monthly_price_ars numeric(12,2),
  monthly_quota     int,                               -- N productos por mes

  -- GIFT CARD
  initial_balance   numeric(12,2),

  -- Antifraude (el argumento de venta contra la tarjeta de cartón)
  min_minutes_between_scans int not null default 30,
  max_stamps_per_day        int not null default 2,

  -- Google Wallet
  google_class_id        text,                         -- "3388000000022xxxxxx.slug"
  google_class_synced_at timestamptz,

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists programs_business_idx on programs(business_id);

-- ---------------------------------------------------------------------------
--  CLIENTES FINALES
-- ---------------------------------------------------------------------------

create table if not exists customers (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses(id) on delete cascade,

  name         text not null,
  phone        text,                                   -- normalizado +549...
  email        citext,
  birthday     date,
  gender       text,

  -- Ley 25.326: consentimiento expreso, informado y auditable.
  -- Guardamos el texto exacto que la persona aceptó: "tildó algo" no sirve
  -- como prueba si no queda registrado qué decía.
  consent_at   timestamptz not null default now(),
  consent_ip   inet,
  consent_text text,

  source       text,                                   -- 'qr' | 'referral' | 'import'
  referred_by  uuid references customers(id) on delete set null,

  created_at   timestamptz not null default now(),
  unique (business_id, phone)
);

create index if not exists customers_business_idx on customers(business_id);
create index if not exists customers_phone_idx on customers(phone);
create index if not exists customers_birthday_idx on customers(birthday);

-- ---------------------------------------------------------------------------
--  TARJETAS EMITIDAS
-- ---------------------------------------------------------------------------

create table if not exists cards (
  id               uuid primary key default gen_random_uuid(),
  program_id       uuid not null references programs(id) on delete cascade,
  customer_id      uuid not null references customers(id) on delete cascade,

  serial           text unique not null,               -- lo que va en el QR
  auth_token       text not null,                      -- web service de Apple

  -- Estado del programa
  stamps           int not null default 0,
  points           numeric(14,2) not null default 0,
  balance          numeric(14,2) not null default 0,   -- cashback / gift card
  tier             text,
  redeemed_count   int not null default 0,

  -- Wallet
  google_object_id text,
  platform         text,                               -- 'google' | 'apple' | null
  pass_updated_at  timestamptz not null default now(),

  -- Métricas
  last_visit_at    timestamptz,
  visits           int not null default 0,
  total_spent      numeric(14,2) not null default 0,

  status           text not null default 'active'
                   check (status in ('active','blocked','expired')),

  created_at       timestamptz not null default now(),

  unique (program_id, customer_id)
);

create index if not exists cards_program_idx on cards(program_id);
create index if not exists cards_customer_idx on cards(customer_id);
create index if not exists cards_last_visit_idx on cards(last_visit_at);

-- ---------------------------------------------------------------------------
--  EMPLEADOS (los que escanean)
-- ---------------------------------------------------------------------------

create table if not exists staff (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name        text not null,
  pin         text,                                    -- PIN corto para el escáner
  role        text not null default 'cashier'
              check (role in ('owner','manager','cashier')),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create index if not exists staff_business_idx on staff(business_id);
create index if not exists staff_pin_idx on staff(business_id, pin);

-- ---------------------------------------------------------------------------
--  MOVIMIENTOS (auditoría: quién, qué, cuándo, dónde)
-- ---------------------------------------------------------------------------

create table if not exists transactions (
  id            uuid primary key default gen_random_uuid(),
  card_id       uuid not null references cards(id) on delete cascade,
  business_id   uuid not null references businesses(id) on delete cascade,
  staff_id      uuid references staff(id) on delete set null,
  location_id   uuid references locations(id) on delete set null,

  kind          text not null check (kind in
                  ('stamp','points','redeem','adjust','topup','spend','enroll')),
  delta_stamps  int not null default 0,
  delta_points  numeric(14,2) not null default 0,
  delta_balance numeric(14,2) not null default 0,
  amount_ars    numeric(14,2),                         -- ticket de la compra

  note          text,
  created_at    timestamptz not null default now()
);

create index if not exists transactions_card_idx on transactions(card_id);
create index if not exists transactions_business_time_idx
  on transactions(business_id, created_at desc);
create index if not exists transactions_staff_idx on transactions(staff_id);
create index if not exists transactions_card_kind_time_idx
  on transactions(card_id, kind, created_at desc);

-- ---------------------------------------------------------------------------
--  CAMPAÑAS Y NOTIFICACIONES
-- ---------------------------------------------------------------------------

create table if not exists campaigns (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references businesses(id) on delete cascade,
  program_id    uuid references programs(id) on delete cascade,

  name          text not null,
  message       text not null,                         -- lo que ve el cliente
  kind          text not null default 'manual' check (kind in
                  ('manual','inactive','birthday','near_reward','tier_up','review','geo')),

  -- Reglas de las automáticas
  inactive_days int,
  stamps_left   int,

  active        boolean not null default true,
  last_run_at   timestamptz,
  sent_count    int not null default 0,
  created_at    timestamptz not null default now()
);

create index if not exists campaigns_business_idx on campaigns(business_id);

create table if not exists notifications (
  id          uuid primary key default gen_random_uuid(),
  card_id     uuid not null references cards(id) on delete cascade,
  campaign_id uuid references campaigns(id) on delete set null,
  message     text not null,
  channel     text not null default 'wallet',          -- 'wallet' | 'whatsapp'
  status      text not null default 'queued'
              check (status in ('queued','sent','failed')),
  error       text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);

create index if not exists notifications_card_idx on notifications(card_id);
create index if not exists notifications_card_time_idx
  on notifications(card_id, status, created_at desc);

-- ---------------------------------------------------------------------------
--  APPLE WALLET · registro de dispositivos (protocolo PassKit Web Service)
-- ---------------------------------------------------------------------------

create table if not exists apple_registrations (
  id                        uuid primary key default gen_random_uuid(),
  device_library_identifier text not null,
  push_token                text not null,
  pass_type_identifier      text not null,
  serial                    text not null references cards(serial) on delete cascade,
  created_at                timestamptz not null default now(),
  unique (device_library_identifier, serial)
);

create index if not exists apple_reg_serial_idx on apple_registrations(serial);
create index if not exists apple_reg_device_idx
  on apple_registrations(device_library_identifier, pass_type_identifier);

-- ---------------------------------------------------------------------------
--  TRIGGERS
-- ---------------------------------------------------------------------------

create or replace function touch_updated_at() returns trigger
language plpgsql as $fn$
begin
  new.updated_at = now();
  return new;
end
$fn$;

drop trigger if exists businesses_touch on businesses;
create trigger businesses_touch before update on businesses
  for each row execute function touch_updated_at();

drop trigger if exists programs_touch on programs;
create trigger programs_touch before update on programs
  for each row execute function touch_updated_at();

-- ---------------------------------------------------------------------------
--  VISTAS PARA EL PANEL
-- ---------------------------------------------------------------------------

create or replace view v_top_customers as
select
  p.business_id,
  cu.id            as customer_id,
  cu.name,
  cu.phone,
  c.serial,
  c.visits,
  c.total_spent,
  c.stamps,
  c.points,
  c.last_visit_at,
  (now()::date - c.last_visit_at::date) as days_since_visit
from cards c
join customers cu on cu.id = c.customer_id
join programs  p  on p.id  = c.program_id
where c.status = 'active';

create or replace view v_daily_activity as
select
  business_id,
  created_at::date                        as day,
  count(*) filter (where kind = 'stamp')  as stamps,
  count(*) filter (where kind = 'redeem') as redeems,
  count(*) filter (where kind = 'enroll') as new_customers,
  coalesce(sum(amount_ars), 0)            as revenue
from transactions
group by business_id, created_at::date;
