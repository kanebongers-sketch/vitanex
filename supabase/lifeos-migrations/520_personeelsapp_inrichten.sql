-- Personeelsapp: inrichten (opdracht Kane 29-12-2026, eigen intake in plaats van
-- de startwizard van AI Your Gym). Vestigingsgegevens in een eigen tabel, en een
-- eenmalig startpunt uit wat al in de database stond: adres, telefoon, e-mail,
-- openingstijden en bemande uren van de 8 vestigingen, en de taken van Budel
-- (de Excel-lijsten). Kane loopt alles na in de intake; een vestiging telt pas als
-- ingericht met gecontroleerd_op. De club_* tabellen zelf blijven onaangeroerd.

create table if not exists pa_vestigingen (
  user_id uuid not null,
  vestiging text not null check (vestiging in ('budel', 'bergeijk', 'someren', 'boschdijk', 'tongelre', 'eersel', 'oisterwijk', 'bladel')),
  adres text check (adres is null or length(adres) <= 160),
  telefoon text check (telefoon is null or length(telefoon) <= 30),
  email text check (email is null or length(email) <= 120),
  -- {"1": ["06:00", "23:00"], ..., "7": [...]}: 1 = maandag; een dag zonder sleutel is dicht.
  openingstijden jsonb not null default '{}'::jsonb,
  bemand jsonb not null default '{}'::jsonb,
  gecontroleerd_op timestamptz,
  gecontroleerd_door text,
  bijgewerkt_op timestamptz not null default now(),
  primary key (user_id, vestiging)
);
alter table pa_vestigingen enable row level security;

-- Taken die alleen "indien nodig" zijn (geen vaste dagen, geen minimum).
alter table pa_taken add column if not exists indien_nodig boolean not null default false;

insert into pa_vestigingen (user_id, vestiging, adres, telefoon, email, openingstijden, bemand)
select v.user_id,
  case v.vestiging when 'eindhoven_boschdijk' then 'boschdijk' when 'eindhoven_tongelre' then 'tongelre' else v.vestiging end,
  nullif(trim(v.adres), ''), nullif(trim(v.telefoon), ''), nullif(trim(v.email), ''),
  coalesce(v.openingstijden, '{}'::jsonb), coalesce(v.bemand, '{}'::jsonb)
from club_vestigingen v
where v.user_id = '67b0a700-3f1d-425e-9646-98c237e34fd7'
  and v.vestiging in ('budel', 'bergeijk', 'someren', 'eindhoven_boschdijk', 'eindhoven_tongelre', 'eersel', 'oisterwijk', 'bladel')
on conflict (user_id, vestiging) do nothing;

-- Taken van Budel, alleen als Budel in de personeelsapp nog geen taken heeft.
insert into pa_taken (user_id, vestiging, titel, soort, dagen, min_per_week, indien_nodig, volgorde, aangemaakt_door)
select t.user_id, 'budel', left(trim(t.naam), 120),
  case when l.naam ilike 'afsluit%' then 'afsluiten' when l.naam ilike 'poets%' then 'poets' else 'dagelijks' end,
  case when t.frequentie in ('extra', 'indien_nodig') then '{}'::smallint[] else '{1,2,3,4,5,6,7}'::smallint[] end,
  case when t.frequentie = 'per_week' and t.per_week_min between 1 and 7 then t.per_week_min end,
  t.frequentie in ('extra', 'indien_nodig'),
  row_number() over (order by l.volgorde, t.volgorde),
  'Overgenomen uit de takenlijsten van Budel'
from club_taken t
join club_takenlijsten l on l.id = t.lijst_id and l.user_id = t.user_id
where t.user_id = '67b0a700-3f1d-425e-9646-98c237e34fd7' and t.actief and l.actief and l.vestiging = 'budel'
  and length(trim(t.naam)) > 0
  and not exists (select 1 from pa_taken p where p.user_id = t.user_id and p.vestiging = 'budel');
