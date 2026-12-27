-- 517: archief van oude versies van PT-kennisdocumenten (uitgevoerd 27-12-2026).
-- Alleen toevoegen. De inhoud staat alleen in de database, nooit in de repo.
-- Geen policies: alleen de service-rol leest en schrijft.
create table if not exists pt_kennis_archief (
  id uuid primary key default gen_random_uuid(),
  kennis_id uuid not null,
  slug text not null,
  titel text,
  ondertitel text,
  secties jsonb not null,
  gearchiveerd_op timestamptz not null default now(),
  reden text
);
alter table pt_kennis_archief enable row level security;
insert into pt_kennis_archief (kennis_id, slug, titel, ondertitel, secties, reden)
select id, slug, titel, ondertitel, secties, 'Voor de korte versie van 27-12-2026'
from pt_kennis where slug in ('pt-protocol','handleiding-personal-trainers','intake','abonnementen-intern');
