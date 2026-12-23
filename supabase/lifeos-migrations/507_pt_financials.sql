-- ─── LifeOS — PT Financials (opdracht Kane 23-12-2026) ─────────────────────
-- De financiële module van de PT-app: alleen Kane (beheerder) en de eigenaren.
-- PT'ers en clubmanagers kunnen hier nooit bij: alleen de server (service role)
-- leest en schrijft. RLS staat aan, er zijn bewust GEEN policies.
-- Bedragen in hele centen (bigint), btw in basispunten (2100 = 21%).
-- Plan en regels: docs/pt-financials/PLAN.md.

-- Vestigingen: de clubs van de PT-app plus een financiële laag (vaste kosten,
-- namen zoals Sportivity ze schrijft). Eigen vestigingen mogen erbij.
create table if not exists public.pt_fin_vestigingen (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  club text,
  naam text not null check (char_length(naam) between 1 and 80),
  actief boolean not null default true,
  vaste_kosten_maand bigint not null default 0 check (vaste_kosten_maand >= 0),
  sportivity_namen text[] not null default '{}',
  aangemaakt_op timestamptz not null default now(),
  unique (user_id, naam)
);
create unique index if not exists pt_fin_vestigingen_club on public.pt_fin_vestigingen (user_id, club) where club is not null;
alter table public.pt_fin_vestigingen enable row level security;

-- Welke PT'er werkt in welke vestiging (meerdere kan).
create table if not exists public.pt_fin_medewerker_vestigingen (
  persoon_id uuid not null references public.crm_personen (id) on delete cascade,
  vestiging_id uuid not null references public.pt_fin_vestigingen (id) on delete cascade,
  user_id uuid not null,
  primary key (persoon_id, vestiging_id)
);
alter table public.pt_fin_medewerker_vestigingen enable row level security;

-- Tarieven met geldigheidsdatum: een nieuw tarief verandert het verleden nooit.
create table if not exists public.pt_fin_tarieven (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  persoon_id uuid not null references public.crm_personen (id) on delete cascade,
  geldig_vanaf date not null,
  uurloon bigint check (uurloon is null or uurloon >= 0),
  bonus_per_uur bigint not null default 1000 check (bonus_per_uur >= 0),
  lasten_bp integer not null default 0 check (lasten_bp between 0 and 10000),
  extra_per_maand bigint not null default 0 check (extra_per_maand >= 0),
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door text,
  unique (persoon_id, geldig_vanaf)
);
alter table public.pt_fin_tarieven enable row level security;

-- Vaste werktijden: standaard, per vestiging of per medewerker (blokken als json).
create table if not exists public.pt_fin_werktijden (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  scope text not null check (scope in ('standaard', 'vestiging', 'medewerker')),
  sleutel text not null default '',
  blokken jsonb not null,
  bijgewerkt_op timestamptz not null default now(),
  unique (user_id, scope, sleutel)
);
alter table public.pt_fin_werktijden enable row level security;

-- Sportivity-imports: het originele bestand blijft bewaard (bucket pt-financials).
create table if not exists public.pt_fin_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  bestandsnaam text not null,
  pad text,
  sha256 text not null,
  grootte integer not null,
  geupload_door text not null,
  geupload_op timestamptz not null default now(),
  regels integer not null default 0,
  nieuw integer not null default 0,
  dubbel integer not null default 0,
  overgeslagen integer not null default 0,
  omzet_incl bigint not null default 0,
  kolommen jsonb not null default '{}',
  fouten jsonb not null default '[]',
  unique (user_id, sha256)
);
alter table public.pt_fin_imports enable row level security;

-- Geïncasseerde transacties. De vingerafdruk voorkomt dubbele omzet bij een herhaalde upload.
create table if not exists public.pt_fin_transacties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  import_id uuid not null references public.pt_fin_imports (id) on delete restrict,
  vingerafdruk text not null,
  datum date not null,
  klant_naam text not null,
  klant_sleutel text not null,
  abonnement text,
  vestiging_id uuid references public.pt_fin_vestigingen (id) on delete set null,
  vestiging_tekst text,
  bedrag_incl bigint not null,
  btw_bp integer not null default 2100 check (btw_bp between 0 and 10000),
  status text,
  aangemaakt_op timestamptz not null default now(),
  unique (user_id, vingerafdruk)
);
create index if not exists pt_fin_transacties_datum on public.pt_fin_transacties (user_id, datum);
create index if not exists pt_fin_transacties_klant on public.pt_fin_transacties (user_id, klant_sleutel);
alter table public.pt_fin_transacties enable row level security;

-- Klant naar PT'er, met historie: een correctie sluit de oude koppeling af.
create table if not exists public.pt_fin_koppelingen (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  klant_sleutel text not null,
  persoon_id uuid not null references public.crm_personen (id) on delete cascade,
  geldig_vanaf date not null,
  geldig_tot date,
  bron text not null default 'handmatig' check (bron in ('handmatig', 'pt-app')),
  door text not null,
  aangemaakt_op timestamptz not null default now(),
  check (geldig_tot is null or geldig_tot >= geldig_vanaf)
);
create unique index if not exists pt_fin_koppelingen_open on public.pt_fin_koppelingen (user_id, klant_sleutel) where geldig_tot is null;
alter table public.pt_fin_koppelingen enable row level security;

-- Kostencategorieën; telt_in bepaalt in welk resultaat ze meetellen.
create table if not exists public.pt_fin_categorieen (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  naam text not null check (char_length(naam) between 1 and 60),
  telt_in text not null default 'netto' check (telt_in in ('operationeel', 'netto', 'uitsluiten')),
  standaard boolean not null default false,
  actief boolean not null default true,
  unique (user_id, naam)
);
alter table public.pt_fin_categorieen enable row level security;

-- Terugkerende kosten: per maand of per jaar meegerekend, nooit als losse rijen
-- opgeslagen (dus nooit dubbel verwerkt). Een factuur kan eraan gekoppeld zijn;
-- dan telt die maand de factuur en niet de terugkerende post.
create table if not exists public.pt_fin_terugkerend (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  omschrijving text not null,
  leverancier text,
  excl bigint not null,
  btw bigint not null default 0,
  btw_aftrekbaar boolean not null default true,
  categorie_id uuid references public.pt_fin_categorieen (id) on delete set null,
  soort text not null default 'algemeen' check (soort in ('algemeen', 'vestiging', 'personeel')),
  vestiging_id uuid references public.pt_fin_vestigingen (id) on delete set null,
  frequentie text not null check (frequentie in ('maand', 'jaar')),
  start date not null,
  eind date,
  actief boolean not null default true,
  aangemaakt_op timestamptz not null default now()
);
alter table public.pt_fin_terugkerend enable row level security;

-- Facturen: upload, AI-voorstel, controle, goedkeuring. Pas goedgekeurd telt mee.
create table if not exists public.pt_fin_facturen (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  status text not null default 'geupload' check (status in ('geupload', 'te_controleren', 'goedgekeurd', 'verwijderd')),
  pad text,
  bestandsnaam text,
  mime text,
  sha256 text,
  leverancier text,
  leverancier_sleutel text,
  factuurnummer text,
  factuurdatum date,
  vervaldatum date,
  excl bigint,
  btw_bp integer check (btw_bp is null or btw_bp between 0 and 10000),
  btw bigint,
  incl bigint,
  omschrijving text,
  categorie_id uuid references public.pt_fin_categorieen (id) on delete set null,
  soort text not null default 'algemeen' check (soort in ('algemeen', 'vestiging', 'personeel')),
  vestiging_id uuid references public.pt_fin_vestigingen (id) on delete set null,
  btw_aftrekbaar boolean not null default true,
  terugkerend text not null default 'eenmalig' check (terugkerend in ('eenmalig', 'maandelijks', 'jaarlijks')),
  terugkerend_id uuid references public.pt_fin_terugkerend (id) on delete set null,
  ai_voorstel jsonb,
  goedgekeurd_door text,
  goedgekeurd_op timestamptz,
  aangemaakt_door text not null,
  aangemaakt_op timestamptz not null default now(),
  bijgewerkt_op timestamptz not null default now()
);
create unique index if not exists pt_fin_facturen_bestand on public.pt_fin_facturen (user_id, sha256) where status <> 'verwijderd' and sha256 is not null;
create unique index if not exists pt_fin_facturen_nummer on public.pt_fin_facturen (user_id, leverancier_sleutel, factuurnummer) where status <> 'verwijderd' and leverancier_sleutel is not null and factuurnummer is not null;
create index if not exists pt_fin_facturen_datum on public.pt_fin_facturen (user_id, factuurdatum);
alter table public.pt_fin_facturen enable row level security;

-- Afgesloten periodes (maand). Een afgesloten maand is op slot: geen import,
-- factuur of sessiewijziging met een datum in die maand, tot hij (gelogd) heropend wordt.
create table if not exists public.pt_fin_periodes (
  user_id uuid not null,
  maand text not null check (maand ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  afgesloten_op timestamptz not null default now(),
  afgesloten_door text not null,
  momentopname jsonb not null,
  primary key (user_id, maand)
);
alter table public.pt_fin_periodes enable row level security;

-- Instellingen (waarschuwingen e.d.), een rij per LifeOS-gebruiker.
create table if not exists public.pt_fin_instellingen (
  user_id uuid primary key,
  waarschuwingen jsonb not null default '{}',
  bijgewerkt_op timestamptz not null default now()
);
alter table public.pt_fin_instellingen enable row level security;

-- Auditlog: alleen toevoegen, nooit wijzigen of wissen.
create table if not exists public.pt_fin_audit (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  wie text not null,
  rol text not null,
  actie text not null,
  onderwerp text not null,
  onderwerp_id text,
  details jsonb not null default '{}',
  op timestamptz not null default now()
);
create index if not exists pt_fin_audit_op on public.pt_fin_audit (user_id, op desc);
alter table public.pt_fin_audit enable row level security;

create or replace function public.pt_fin_audit_alleen_toevoegen() returns trigger language plpgsql as $$
begin
  raise exception 'Het auditlog van PT Financials kan niet worden gewijzigd of gewist.';
end $$;
drop trigger if exists pt_fin_audit_vast on public.pt_fin_audit;
create trigger pt_fin_audit_vast before update or delete on public.pt_fin_audit
  for each row execute function public.pt_fin_audit_alleen_toevoegen();

-- Sessies krijgen een begintijd en duur: nodig voor binnen of buiten vaste werktijden.
alter table public.pt_sessies add column if not exists begintijd text check (begintijd is null or begintijd ~ '^([01]\d|2[0-3]):[0-5]\d$');
alter table public.pt_sessies add column if not exists duur_min integer not null default 60 check (duur_min between 15 and 240);

-- Opslag van de originele bestanden (imports en facturen): privé.
insert into storage.buckets (id, name, public)
values ('pt-financials', 'pt-financials', false)
on conflict (id) do nothing;
