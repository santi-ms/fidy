-- El WhatsApp del comercio, y si se muestra a sus clientes.
--
-- La columna `phone` ya existía, pero con un solo uso: que Santi pueda
-- escribirle al dueño. Mostrarlo en la tarjeta de cada cliente es un uso
-- distinto del mismo dato, y no se puede asumir: para muchos comerciantes ese
-- número es su celular personal, y aparecer en la billetera de doscientas
-- personas no es lo mismo que estar en una planilla de la agencia.
--
-- Por eso arranca en falso incluso para los comercios que ya existen. Que el
-- número esté cargado no significa que su dueño haya querido publicarlo.

alter table businesses add column if not exists phone_public boolean not null default false;
