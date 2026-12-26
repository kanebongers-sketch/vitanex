-- 515 — Uren doorgeven (opdracht Kane 26-12-2026): de PT'er geeft per PT-afspraak
-- uit de agenda aan of die binnen of buiten dienst was. Elke keuze staat meteen
-- vast; bij het doorgeven komen de totalen binnen en buiten bij de bevestiging.
-- Geen bedragen. Alleen de service role (PT-app via de server).
create table if not exists pt_uren_dienst (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  persoon_id uuid not null references crm_personen(id) on delete cascade,
  periode_van date not null check (extract(day from periode_van) = 21),
  afspraak_id text not null check (length(afspraak_id) between 1 and 300),
  dienst text not null check (dienst in ('binnen', 'buiten')),
  bijgewerkt_op timestamptz not null default now(),
  unique (persoon_id, afspraak_id)
);
create index if not exists pt_uren_dienst_persoon_periode on pt_uren_dienst (persoon_id, periode_van);
alter table pt_uren_dienst enable row level security;
comment on table pt_uren_dienst is 'Binnen of buiten dienst per PT-afspraak uit de agenda, gekozen door de PT''er (alleen service role).';

alter table pt_uren_bevestigingen add column if not exists binnen_minuten integer check (binnen_minuten between 0 and 100000);
alter table pt_uren_bevestigingen add column if not exists buiten_minuten integer check (buiten_minuten between 0 and 100000);
