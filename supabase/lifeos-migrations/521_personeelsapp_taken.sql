-- Personeelsapp: taken zoals in AI Your Gym (opdracht Kane 29-12-2026, "Begin
-- met taken"): moment per taak, notities per dag en de afsluitronde per
-- vestiging. Moment van de taken van Budel overgenomen uit de takenlijsten.

alter table pa_taken add column if not exists moment text not null default 'vrij'
  check (moment in ('ochtend', 'middag', 'afsluiten', 'vrij'));

update pa_taken set moment = 'afsluiten' where soort = 'afsluiten' and moment = 'vrij';

update pa_taken p set moment = t.moment
from club_taken t
where p.user_id = t.user_id and p.vestiging = 'budel' and p.soort = 'dagelijks'
  and lower(trim(p.titel)) = lower(trim(t.naam)) and t.moment in ('ochtend', 'middag', 'afsluiten', 'vrij');

create table if not exists pa_taak_notities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  vestiging text not null,
  datum date not null,
  tekst text not null check (length(trim(tekst)) between 1 and 500),
  door text,
  aangemaakt_op timestamptz not null default now()
);
create index if not exists pa_taak_notities_dag on pa_taak_notities (user_id, vestiging, datum);
alter table pa_taak_notities enable row level security;

create table if not exists pa_afsluitrondes (
  user_id uuid not null,
  vestiging text not null,
  datum date not null,
  door text not null,
  medewerker_id uuid references pa_medewerkers (id) on delete set null,
  open_taken integer not null default 0,
  op timestamptz not null default now(),
  primary key (user_id, vestiging, datum)
);
alter table pa_afsluitrondes enable row level security;
