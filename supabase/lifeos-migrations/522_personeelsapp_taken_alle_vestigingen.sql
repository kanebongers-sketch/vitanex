-- Personeelsapp: alle vestigingen dezelfde taken (besluit Kane 29-12-2026: "Alle
-- basic vestigingen mogen hetzelfde hebben ... Alle taken mogen hetzelfde",
-- Eersel premium met horeca en eigen openingstijden). De takenlijst van Budel
-- naar elke vestiging zonder taken. Uitgevoerd op 29-12-2026.

insert into pa_taken (user_id, vestiging, titel, uitleg, soort, dagen, min_per_week, indien_nodig, moment, volgorde, aangemaakt_door)
select t.user_id, v.vestiging, t.titel, t.uitleg, t.soort, t.dagen, t.min_per_week, t.indien_nodig, t.moment, t.volgorde, 'Overgenomen van Budel (besluit Kane 29-12-2026: alle vestigingen dezelfde taken)'
from pa_taken t
cross join (values ('bergeijk'), ('someren'), ('boschdijk'), ('tongelre'), ('eersel'), ('oisterwijk'), ('bladel')) as v(vestiging)
where t.vestiging = 'budel' and t.actief
  and not exists (select 1 from pa_taken p where p.user_id = t.user_id and p.vestiging = v.vestiging and p.actief);
