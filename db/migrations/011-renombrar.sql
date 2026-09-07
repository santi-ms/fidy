-- Cuándo cambió el comercio su propio nombre.
--
-- El nombre del local es el `issuerName` de la clase en Google Wallet, y como
-- emisor agregador cada clase es una declaración de que ese comercio nos
-- autorizó a emitir a su nombre. Un local que se da de alta solo y después se
-- renombra "Starbucks" convierte esa declaración en un problema de la cuenta de
-- Santi, no del comercio.
--
-- No se bloquea el cambio: un local que se llama "Kiosco de la esquina" y pasa
-- a "Kiosco Don Alberto" tiene todo el derecho. Lo que se hace es dejar rastro,
-- para que en el panel de agencia aparezcan marcados los que se renombraron
-- hace poco, al lado de los que se anotaron solos. Las dos cosas juntas son el
-- patrón que hay que mirar.

alter table businesses add column if not exists renamed_at timestamptz;
