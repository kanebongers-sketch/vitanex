-- 514 — PT-uren uit de Google-agenda (besluit Kane 26-12-2026): de app telt per
-- periode van de 21e tot en met de 20e de PT-uren uit de agenda "Fit Factory
-- Personal Training". De PT'er bevestigt na afloop de eigen uren; hier staat dat
-- moment met wat er toen stond, zodat Kane ziet of de agenda daarna nog veranderde.
-- Geen bedragen. Alleen de service role (PT-app via de server).
create table if not exists pt_uren_bevestigingen (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  persoon_id uuid not null references crm_personen(id) on delete cascade,
  periode_van date not null check (extract(day from periode_van) = 21),
  pt_minuten integer not null check (pt_minuten >= 0 and pt_minuten <= 100000),
  aantal_afspraken integer not null check (aantal_afspraken >= 0 and aantal_afspraken <= 10000),
  bevestigd_op timestamptz not null default now(),
  unique (persoon_id, periode_van)
);
create index if not exists pt_uren_bevestigingen_user_periode on pt_uren_bevestigingen (user_id, periode_van);
alter table pt_uren_bevestigingen enable row level security;
comment on table pt_uren_bevestigingen is 'PT-uren per periode (21e t/m 20e) bevestigd door de PT''er, met de stand van dat moment (alleen service role).';
