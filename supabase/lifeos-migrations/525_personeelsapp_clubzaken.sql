-- 525: Personeelsapp, clubzaken (opdracht Kane 29-12-2026): facilitair,
-- inkopen, declaraties en klachten per vestiging. De clubmanager meldt, de
-- regiomanager handelt af. Alleen service role.

create table if not exists pa_clubzaken (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  vestiging text not null check (vestiging in ('budel','bergeijk','someren','boschdijk','tongelre','eersel','oisterwijk','bladel')),
  soort text not null check (soort in ('facilitair','inkoop','declaratie','klacht')),
  titel text not null check (length(trim(titel)) between 1 and 140),
  omschrijving text not null default '' check (length(omschrijving) <= 4000),
  bedrag_cent integer check (bedrag_cent is null or bedrag_cent between 1 and 10000000),
  datum date,
  urgent boolean not null default false,
  status text not null default 'open' check (status in ('open','bezig','klaar','afgewezen')),
  reactie text check (reactie is null or length(reactie) <= 1000),
  door text,
  afgehandeld_door text,
  aangemaakt_op timestamptz not null default now(),
  bijgewerkt_op timestamptz not null default now()
);
create index if not exists pa_clubzaken_vestiging on pa_clubzaken (user_id, vestiging, status, aangemaakt_op desc);
alter table pa_clubzaken enable row level security;
comment on table pa_clubzaken is 'Personeelsapp: facilitair, inkoop, declaraties en klachten per vestiging (alleen service role).';
