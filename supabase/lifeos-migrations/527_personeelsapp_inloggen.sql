-- 527 — Personeelsapp: inloggen per medewerker en per clubcomputer, plus logboek
-- (opdracht Kane 30-12-2026, "klaar om live te gaan"). Alleen toevoegen.
-- Functie en vestigingen staan alleen in pa_medewerkers en worden bij elk
-- verzoek vers gelezen; een account bewaart alleen hoe iemand binnenkomt.

update pa_medewerkers set email = nullif(lower(trim(email)), '') where email is distinct from nullif(lower(trim(email)), '');
-- Het e-mailadres is de inlognaam: twee mensen in dienst delen er nooit een.
create unique index if not exists pa_medewerkers_email_uniek on pa_medewerkers (user_id, lower(email)) where actief and email is not null;

create table if not exists pa_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  soort text not null check (soort in ('medewerker', 'clubcomputer')),
  medewerker_id uuid unique references pa_medewerkers (id) on delete cascade,
  vestiging text check (vestiging is null or vestiging in ('budel', 'bergeijk', 'someren', 'boschdijk', 'tongelre', 'eersel', 'oisterwijk', 'bladel')),
  wachtwoord_hash text,
  wachtwoord_op timestamptz,
  actief boolean not null default true,
  mislukt integer not null default 0,
  blokkades integer not null default 0,
  geblokkeerd_tot timestamptz,
  laatst_actief_op timestamptz,
  aangemaakt_op timestamptz not null default now(),
  check ((soort = 'medewerker' and medewerker_id is not null and vestiging is null) or (soort = 'clubcomputer' and medewerker_id is null and vestiging is not null))
);
create unique index if not exists pa_accounts_clubcomputer on pa_accounts (user_id, vestiging) where soort = 'clubcomputer';

create table if not exists pa_sessies (
  token_hash text primary key,
  account_id uuid not null references pa_accounts (id) on delete cascade,
  verloopt_op timestamptz not null,
  laatst_gebruikt_op timestamptz not null default now(),
  aangemaakt_op timestamptz not null default now()
);
create index if not exists pa_sessies_account on pa_sessies (account_id);

create table if not exists pa_wachtwoord_links (
  token_hash text primary key,
  account_id uuid not null references pa_accounts (id) on delete cascade,
  soort text not null check (soort in ('eerste', 'vergeten')),
  verloopt_op timestamptz not null,
  gebruikt_op timestamptz,
  aangemaakt_op timestamptz not null default now()
);
create index if not exists pa_wachtwoord_links_account on pa_wachtwoord_links (account_id, aangemaakt_op desc);

-- Wie deed wat, wanneer. Geen inhoud, wel welk record. Alleen aanvullen.
create table if not exists pa_logboek (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  op timestamptz not null default now(),
  door text not null,
  medewerker_id uuid,
  laag text not null,
  onderdeel text not null,
  actie text not null,
  vestiging text,
  record_id uuid
);
create index if not exists pa_logboek_op on pa_logboek (user_id, op desc);

alter table pa_accounts enable row level security;
alter table pa_sessies enable row level security;
alter table pa_wachtwoord_links enable row level security;
alter table pa_logboek enable row level security;

-- Uit dienst of een ander e-mailadres: meteen overal uitgelogd en geen open links.
-- Bij een ander adres vervalt ook het wachtwoord; het nieuwe adres kiest er zelf een.
create or replace function pa_medewerker_account_bewaken() returns trigger language plpgsql set search_path = public as $$
begin
  if (old.actief and not new.actief) or old.email is distinct from new.email then
    delete from pa_sessies s using pa_accounts a where a.id = s.account_id and a.medewerker_id = new.id;
    delete from pa_wachtwoord_links l using pa_accounts a where a.id = l.account_id and a.medewerker_id = new.id;
    update pa_accounts set wachtwoord_hash = null, wachtwoord_op = null, mislukt = 0, blokkades = 0, geblokkeerd_tot = null where medewerker_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists pa_medewerker_account on pa_medewerkers;
create trigger pa_medewerker_account after update of actief, email on pa_medewerkers for each row execute function pa_medewerker_account_bewaken();

-- Een inlogpoging tellen voordat het wachtwoord wordt nagekeken: zo levert
-- tegelijk proberen geen extra pogingen op. Vijf keer mis = 15 minuten dicht,
-- elke volgende keer dubbel zo lang (hooguit 8 uur). False = nu geblokkeerd.
create or replace function pa_inlog_poging(p_account uuid) returns boolean language plpgsql set search_path = public as $$
begin
  update pa_accounts set
    geblokkeerd_tot = case when mislukt + 1 >= 5 then now() + interval '15 minutes' * power(2, least(blokkades, 5)) else null end,
    blokkades = case when mislukt + 1 >= 5 then blokkades + 1 else blokkades end,
    mislukt = case when mislukt + 1 >= 5 then 0 else mislukt + 1 end
  where id = p_account and actief and (geblokkeerd_tot is null or geblokkeerd_tot <= now());
  return found;
end $$;

-- Verlopen sessies en links elke nacht weg; het logboek na een jaar.
create or replace function pa_inloggen_opruimen() returns void language sql set search_path = public as $$
  delete from pa_sessies where verloopt_op < now();
  delete from pa_wachtwoord_links where verloopt_op < now() - interval '7 days';
  delete from pa_logboek where op < now() - interval '12 months';
$$;

revoke all on function pa_inlog_poging(uuid) from public, anon, authenticated;
revoke all on function pa_inloggen_opruimen() from public, anon, authenticated;
revoke all on function pa_medewerker_account_bewaken() from public, anon, authenticated;
grant execute on function pa_inlog_poging(uuid) to service_role;

select cron.schedule('pa-inloggen-opruimen', '20 2 * * *', 'select pa_inloggen_opruimen()');

-- Extra slot op alle tabellen van de personeelsapp: RLS staat al aan zonder
-- toegangsregels, nu ook geen tabelrechten meer voor de publieke sleutels.
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'pa\_%' loop
    execute format('revoke all on table public.%I from anon, authenticated', t.tablename);
  end loop;
end $$;
