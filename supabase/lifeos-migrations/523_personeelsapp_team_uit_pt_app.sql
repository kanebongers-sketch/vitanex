-- Personeelsapp: het team overnemen uit de PT-app (opdracht Kane 29-12-2026,
-- "Ga door tot alles is ingevuld"). Actieve accounts met rol pt, clubmanager
-- of eigenaar worden medewerker (pt_link_id = de persoon in de PT-app). De
-- beheerder (Kane, regiomanager) niet. Vestiging: de club(s) van het account;
-- een PT'er zonder club krijgt de vestiging waar de meeste actieve klanten
-- zitten. Club eindhoven = Boschdijk en Tongelre. Uitgevoerd op 29-12-2026.

with links as (
  select l.user_id, l.persoon_id, l.rol, l.clubs, l.club, p.naam, nullif(trim(p.email), '') as email, nullif(trim(p.telefoon), '') as telefoon
  from pt_lead_links l join crm_personen p on p.id = l.persoon_id
  where l.user_id = '67b0a700-3f1d-425e-9646-98c237e34fd7' and l.actief and l.rol in ('pt', 'clubmanager', 'eigenaar')
    and length(trim(coalesce(p.naam, ''))) between 1 and 80
),
meest as (
  select distinct on (persoon_id) persoon_id, locatie
  from (select persoon_id, locatie, count(*) n from pt_klanten
        where user_id = '67b0a700-3f1d-425e-9646-98c237e34fd7' and status = 'actief' and locatie is not null group by 1, 2) x
  order by persoon_id, n desc, locatie
),
clubs as (
  select k.persoon_id,
    case when k.rol = 'eigenaar' then '{}'::text[]
         when coalesce(array_length(k.clubs, 1), 0) > 0 then k.clubs
         when k.club is not null then array[k.club]
         when m.locatie is not null then array[m.locatie]
         else '{}'::text[] end as clubs
  from links k left join meest m on m.persoon_id = k.persoon_id
)
insert into pa_medewerkers (user_id, naam, email, telefoon, laag, vestigingen, kleur, pt_link_id)
select k.user_id, trim(k.naam), lower(k.email), k.telefoon, k.rol,
  coalesce((select array_agg(distinct v order by v) from unnest(c.clubs) club,
    unnest(case club when 'eindhoven' then array['boschdijk', 'tongelre'] else array[club] end) v
    where v in ('budel', 'bergeijk', 'someren', 'boschdijk', 'tongelre', 'eersel', 'oisterwijk', 'bladel')), '{}'::text[]),
  (array['amber', 'blauw', 'groen', 'roze', 'turkoois', 'geel', 'lila', 'zand'])[1 + (row_number() over (order by k.rol, k.naam) - 1) % 8],
  k.persoon_id
from links k join clubs c on c.persoon_id = k.persoon_id
where not exists (select 1 from pa_medewerkers m where m.user_id = k.user_id and m.pt_link_id = k.persoon_id);

-- Op aanwijzing van Kane (29-12-2026): een PT'er uit Budel is clubmanager van
-- Budel; in de PT-app blijft hij PT'er. Op id, geen namen in de repo.
update pa_medewerkers set laag = 'clubmanager', bijgewerkt_op = now()
where id = '68837ba2-bf5e-4f34-94f9-4bd813c0d0ac';
