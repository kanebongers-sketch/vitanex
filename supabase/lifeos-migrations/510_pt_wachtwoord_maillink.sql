-- 510 — PT-app: wachtwoord kiezen en vergeten via een maillink (besluit Kane 26-12-2026:
-- "Alleen via mail resetten is voldoende"). Geen goedkeuring met controlecode meer.
-- Een link is een uur geldig en werkt een keer; alleen de hash van het token staat hier.
create table if not exists pt_wachtwoord_links (
  token_hash text primary key,
  persoon_id uuid not null references pt_lead_links(persoon_id) on delete cascade,
  verloopt_op timestamptz not null,
  aangemaakt_op timestamptz not null default now()
);
create index if not exists pt_wachtwoord_links_persoon on pt_wachtwoord_links (persoon_id, aangemaakt_op desc);
alter table pt_wachtwoord_links enable row level security;
comment on table pt_wachtwoord_links is 'Eenmalige maillinks om een wachtwoord te kiezen of te resetten in de PT-app (alleen service role).';
