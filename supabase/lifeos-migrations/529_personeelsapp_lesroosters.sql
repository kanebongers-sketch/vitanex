-- 529: Personeelsapp, groepslesrooster per vestiging (opdracht Kane 31-12-2026:
-- "die moet ook automatisch geupdate worden"). Overgenomen van fitfactory.nl
-- (src/lib/personeel/lessen-opslag.ts); de laatste goede versie blijft staan
-- als de website niet bereikbaar is. Alleen service role.

create table if not exists pa_lesroosters (
  user_id uuid not null,
  vestiging text not null check (vestiging in ('budel','bergeijk','someren','boschdijk','tongelre','eersel','oisterwijk','bladel')),
  lessen jsonb not null default '[]'::jsonb,
  opgehaald_op timestamptz,
  geprobeerd_op timestamptz not null default now(),
  primary key (user_id, vestiging)
);
alter table pa_lesroosters enable row level security;
comment on table pa_lesroosters is 'Personeelsapp: groepslesrooster per vestiging, overgenomen van fitfactory.nl (alleen service role).';
