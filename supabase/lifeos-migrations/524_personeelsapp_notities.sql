-- 524: Personeelsapp, notities per club (opdracht Kane 29-12-2026: "een
-- evernote in elke club"). Een plek is een vestiging of 'pt' (de PT'ers als
-- extra locatie). Alleen service role, net als de andere pa_* tabellen.

create table if not exists pa_notities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  plek text not null check (plek in ('budel','bergeijk','someren','boschdijk','tongelre','eersel','oisterwijk','bladel','pt')),
  titel text not null check (length(trim(titel)) between 1 and 140),
  inhoud text not null default '' check (length(inhoud) <= 20000),
  vastgezet boolean not null default false,
  aangemaakt_door text,
  bijgewerkt_door text,
  aangemaakt_op timestamptz not null default now(),
  bijgewerkt_op timestamptz not null default now()
);
create index if not exists pa_notities_plek on pa_notities (user_id, plek, vastgezet desc, bijgewerkt_op desc);
alter table pa_notities enable row level security;
comment on table pa_notities is 'Personeelsapp: notities per vestiging of PT (alleen service role).';
