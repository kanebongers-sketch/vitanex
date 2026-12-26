-- 511 — Club check (opdracht Kane 26-12-2026): vanaf 2027 bezoekt Kane als
-- regiomanager bijna elke week elke club en beoordeelt die op 8 punten (1 tot 10).
-- Schrijven alleen Kane (founder-API), lezen Kane en de eigenaren (PT-app).
-- De 8 punten staan in de code (src/lib/lifeos/pt-dashboard/clubcheck.ts);
-- scores en opmerkingen per punt als jsonb op sleutel van het punt.
create table if not exists pt_clubchecks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  club text not null check (club = any (array['budel','bergeijk','someren','eindhoven','eersel','oisterwijk','bladel'])),
  datum date not null,
  scores jsonb not null default '{}'::jsonb check (jsonb_typeof(scores) = 'object'),
  opmerkingen jsonb not null default '{}'::jsonb check (jsonb_typeof(opmerkingen) = 'object'),
  notitie text check (notitie is null or length(notitie) <= 2000),
  aangemaakt_op timestamptz not null default now(),
  bijgewerkt_op timestamptz not null default now()
);
create index if not exists pt_clubchecks_user_datum on pt_clubchecks (user_id, datum desc);
alter table pt_clubchecks enable row level security;
comment on table pt_clubchecks is 'Club check van de regiomanager: per bezoek een score van 1 tot 10 op 8 punten (alleen service role).';
