-- 518 — Personeelsapp Fit Factory (besluit Kane 29-12-2026): eigen gegevens, los van
-- AI Your Gym (club_*). Rooster, uren, ruilen, ziek en verlof, taken en
-- poetsroosters, protocollen (Smartcom) en fitness-leads voor de 8 vestigingen.
-- Leden van de sportschool staan hier niet in. Alleen de service role (de app via
-- de server); user_id = de eigenaar (LIFEOS_USER_ID).
-- Vestigingen: budel, bergeijk, someren, boschdijk, tongelre, eersel, oisterwijk, bladel.

create table if not exists pa_medewerkers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  naam text not null check (length(trim(naam)) between 1 and 80),
  email text,
  telefoon text,
  laag text not null default 'trainer' check (laag in ('eigenaar', 'clubmanager', 'trainer', 'pt')),
  functies text[] not null default '{}',
  vestigingen text[] not null default '{}',
  kleur text not null default 'zand',
  contracturen numeric(4,1) check (contracturen is null or (contracturen >= 0 and contracturen <= 60)),
  pt_link_id uuid,
  actief boolean not null default true,
  aangemaakt_op timestamptz not null default now(),
  bijgewerkt_op timestamptz not null default now()
);
create index if not exists pa_medewerkers_user on pa_medewerkers (user_id, actief);

create table if not exists pa_diensten (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  vestiging text not null,
  datum date not null,
  begin time not null,
  eind time not null,
  medewerker_id uuid references pa_medewerkers (id) on delete set null,
  soort text not null default 'werk' check (soort in ('werk', 'ziek', 'verlof')),
  notitie text check (notitie is null or length(notitie) <= 300),
  gewerkt_begin time,
  gewerkt_eind time,
  pauze_min integer not null default 0 check (pauze_min between 0 and 240),
  uur_status text not null default 'gepland' check (uur_status in ('gepland', 'doorgegeven', 'goedgekeurd', 'verwerkt')),
  uren_opmerking text check (uren_opmerking is null or length(uren_opmerking) <= 300),
  goedgekeurd_door text,
  goedgekeurd_op timestamptz,
  aangemaakt_op timestamptz not null default now(),
  bijgewerkt_op timestamptz not null default now(),
  check (eind > begin),
  check (gewerkt_begin is null or gewerkt_eind is null or gewerkt_eind > gewerkt_begin)
);
create index if not exists pa_diensten_week on pa_diensten (user_id, datum, vestiging);
create index if not exists pa_diensten_mw on pa_diensten (medewerker_id, datum);

create table if not exists pa_rooster_notities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  vestiging text not null,
  datum date not null,
  van time,
  tot time,
  soort text not null default 'mededeling' check (soort in ('mededeling', 'geen_afspraken')),
  medewerker_id uuid references pa_medewerkers (id) on delete cascade,
  tekst text not null check (length(trim(tekst)) between 1 and 200),
  aangemaakt_op timestamptz not null default now()
);
create index if not exists pa_rooster_notities_week on pa_rooster_notities (user_id, datum, vestiging);

create table if not exists pa_ruilverzoeken (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  dienst_id uuid not null references pa_diensten (id) on delete cascade,
  van_medewerker uuid not null references pa_medewerkers (id) on delete cascade,
  naar_medewerker uuid references pa_medewerkers (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'overgenomen', 'goedgekeurd', 'afgewezen', 'ingetrokken')),
  opmerking text check (opmerking is null or length(opmerking) <= 300),
  aangemaakt_op timestamptz not null default now(),
  bijgewerkt_op timestamptz not null default now()
);
create index if not exists pa_ruilverzoeken_open on pa_ruilverzoeken (user_id, status);

create table if not exists pa_afwezigheid (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  medewerker_id uuid not null references pa_medewerkers (id) on delete cascade,
  soort text not null check (soort in ('ziek', 'verlof')),
  van date not null,
  tot date,
  status text not null check (status in ('gemeld', 'aangevraagd', 'goedgekeurd', 'afgewezen', 'beter')),
  opmerking text check (opmerking is null or length(opmerking) <= 300),
  behandeld_door text,
  aangemaakt_op timestamptz not null default now(),
  bijgewerkt_op timestamptz not null default now(),
  check (tot is null or tot >= van)
);
create index if not exists pa_afwezigheid_user on pa_afwezigheid (user_id, van);

create table if not exists pa_taken (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  vestiging text not null,
  titel text not null check (length(trim(titel)) between 1 and 120),
  uitleg text check (uitleg is null or length(uitleg) <= 500),
  soort text not null default 'dagelijks' check (soort in ('dagelijks', 'afsluiten', 'poets')),
  dagen smallint[] not null default '{1,2,3,4,5,6,7}',
  min_per_week smallint check (min_per_week is null or min_per_week between 1 and 7),
  volgorde integer not null default 0,
  actief boolean not null default true,
  aangemaakt_door text,
  aangemaakt_op timestamptz not null default now()
);
create index if not exists pa_taken_vest on pa_taken (user_id, vestiging, actief);

create table if not exists pa_taak_afvink (
  taak_id uuid not null references pa_taken (id) on delete cascade,
  datum date not null,
  user_id uuid not null,
  medewerker_id uuid references pa_medewerkers (id) on delete set null,
  door text,
  gedaan_op timestamptz not null default now(),
  primary key (taak_id, datum)
);
create index if not exists pa_taak_afvink_week on pa_taak_afvink (user_id, datum);

create table if not exists pa_protocollen (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  hoofdstuk text not null,
  titel text not null check (length(trim(titel)) between 1 and 140),
  inhoud text not null default '',
  versie integer not null default 1,
  belangrijk boolean not null default false,
  gepubliceerd boolean not null default false,
  volgorde integer not null default 0,
  aangemaakt_op timestamptz not null default now(),
  bijgewerkt_op timestamptz not null default now()
);
create index if not exists pa_protocollen_user on pa_protocollen (user_id, hoofdstuk, volgorde);

create table if not exists pa_protocol_gelezen (
  protocol_id uuid not null references pa_protocollen (id) on delete cascade,
  medewerker_id uuid not null references pa_medewerkers (id) on delete cascade,
  versie integer not null,
  gelezen_op timestamptz not null default now(),
  primary key (protocol_id, medewerker_id, versie)
);

create table if not exists pa_leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  vestiging text not null,
  naam text not null check (length(trim(naam)) between 1 and 80),
  telefoon text,
  email text,
  bron text,
  status text not null default 'nieuw' check (status in ('nieuw', 'gebeld', 'afspraak', 'proefles', 'lid', 'geen_interesse')),
  opvolgen_op date,
  notitie text check (notitie is null or length(notitie) <= 1000),
  medewerker_id uuid references pa_medewerkers (id) on delete set null,
  aangemaakt_op timestamptz not null default now(),
  bijgewerkt_op timestamptz not null default now()
);
create index if not exists pa_leads_open on pa_leads (user_id, status, opvolgen_op);

create table if not exists pa_lead_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  lead_id uuid not null references pa_leads (id) on delete cascade,
  tekst text not null check (length(trim(tekst)) between 1 and 500),
  door text,
  op timestamptz not null default now()
);
create index if not exists pa_lead_log_lead on pa_lead_log (lead_id, op);

do $$
declare t text;
begin
  foreach t in array array['pa_medewerkers','pa_diensten','pa_rooster_notities','pa_ruilverzoeken','pa_afwezigheid','pa_taken','pa_taak_afvink','pa_protocollen','pa_protocol_gelezen','pa_leads','pa_lead_log'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

comment on table pa_medewerkers is 'Personeelsapp Fit Factory: medewerkers per vestiging en laag (alleen service role).';
comment on table pa_diensten is 'Personeelsapp: diensten met uren (gepland, doorgegeven, goedgekeurd, verwerkt); medewerker_id leeg = open dienst.';
