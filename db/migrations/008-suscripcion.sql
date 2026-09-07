-- Cobro por Mercado Pago.
--
-- La suscripción vive del lado de Mercado Pago; acá sólo guardamos el hilo que
-- ata un comercio con la suya, y la fecha hasta la que está paga.
--
--   mp_preapproval_id — el id de la suscripción en Mercado Pago. Es lo que
--     llega en el webhook, así que también es por donde se busca el comercio
--     cuando avisan de un cobro.
--
--   mp_status — el estado que informa Mercado Pago: pending, authorized,
--     paused, cancelled. Se copia tal cual y no se traduce: el día que algo no
--     cierre, hay que poder comparar contra el panel de ellos sin adivinar a
--     qué palabra nuestra corresponde cuál de las de ellos.
--
--   paid_until — hasta cuándo está paga. Sale de `next_payment_date`, que es
--     lo que Mercado Pago promete cobrar y no lo que nosotros calculamos: si
--     el cobro se atrasa dos días, la fecha se corre sola y nadie queda
--     cortado por una cuenta nuestra.
--
--   mp_last_event_at — cuándo fue el último webhook. Sirve para una sola
--     pregunta, que es la que importa cuando algo falla: ¿dejaron de avisar, o
--     avisaron y nosotros lo procesamos mal?
--
-- Todas idempotentes: `scripts/db-apply.ts` reaplica todo en cada corrida.

alter table businesses add column if not exists mp_preapproval_id text;
alter table businesses add column if not exists mp_status text;
alter table businesses add column if not exists paid_until timestamptz;
alter table businesses add column if not exists mp_last_event_at timestamptz;

-- Único: una suscripción de Mercado Pago no puede estar atada a dos comercios.
-- Si alguna vez pasa, quiero que reviente en el insert y no seis meses después
-- cuando dos locales se peleen por un mismo cobro.
create unique index if not exists businesses_mp_preapproval_idx
  on businesses(mp_preapproval_id)
  where mp_preapproval_id is not null;

-- Para la pregunta de todos los días: quién se atrasó.
create index if not exists businesses_paid_until_idx
  on businesses(paid_until)
  where paid_until is not null;
