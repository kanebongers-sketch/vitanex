-- 526: Personeelsapp, wie handelt welke soort clubzaak af (opdracht Kane
-- 29-12-2026): per soort een lijst behandelaars (krijgen het recht om af te
-- handelen) en/of e-mailadressen die elke nieuwe melding krijgen.

create table if not exists pa_clubzaak_routes (
  user_id uuid not null,
  soort text not null check (soort in ('facilitair','inkoop','declaratie','klacht')),
  behandelaars uuid[] not null default '{}',
  emails text[] not null default '{}' check (cardinality(emails) <= 5),
  bijgewerkt_door text,
  bijgewerkt_op timestamptz not null default now(),
  primary key (user_id, soort)
);
alter table pa_clubzaak_routes enable row level security;
comment on table pa_clubzaak_routes is 'Personeelsapp: per soort clubzaak de behandelaars en mailadressen (alleen service role).';
