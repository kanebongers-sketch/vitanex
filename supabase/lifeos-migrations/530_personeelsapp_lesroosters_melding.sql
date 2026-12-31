-- 530: Personeelsapp, melding aan Kane als een groepslesrooster langer dan een
-- dag niet is bijgewerkt (opdracht Kane 31-12-2026). mislukt_sinds = eerste
-- mislukte poging na de laatste goede; gemeld_op = daarover is gemaild.

alter table pa_lesroosters
  add column if not exists mislukt_sinds timestamptz,
  add column if not exists gemeld_op timestamptz;
