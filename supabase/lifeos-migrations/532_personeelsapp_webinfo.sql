-- 532: Personeelsapp, meer informatie van fitfactory.nl (opdracht Kane
-- 31-12-2026): per club de abonnementen, tijden en voorzieningen, plus de
-- veelgestelde vragen en de uitleg per groepsles. Zelfde werking als
-- pa_lesroosters: de laatste goede versie blijft staan. Alleen service role.

create table if not exists pa_webinfo (
  user_id uuid not null,
  sleutel text not null check (sleutel in ('budel','bergeijk','someren','boschdijk','tongelre','eersel','oisterwijk','bladel','vragen','lessen')),
  inhoud jsonb,
  opgehaald_op timestamptz,
  geprobeerd_op timestamptz not null default now(),
  mislukt_sinds timestamptz,
  gemeld_op timestamptz,
  primary key (user_id, sleutel)
);
alter table pa_webinfo enable row level security;
comment on table pa_webinfo is 'Personeelsapp: clubinfo, veelgestelde vragen en lesuitleg, overgenomen van fitfactory.nl (alleen service role).';
