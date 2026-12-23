-- ─── LifeOS — PT-app: sessies bijhouden (besluit Kane 23-12-2026) ──────────
-- Per klant per sessie: gegeven, op tijd afgezegd, binnen 24 uur afgezegd of
-- no-show. Zo ziet de PT'er (en Kane) per week hoeveel van de sessies uit het
-- abonnement gebruikt zijn. Binnen 24 uur afgezegd en no-show tellen als
-- gebruikte sessie (voorwaarden: "daarbinnen wordt de sessie volledig in
-- rekening gebracht"). Alleen de server leest en schrijft: RLS aan, geen policies.

create table if not exists public.pt_sessies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  persoon_id uuid not null references public.crm_personen (id) on delete cascade,
  klant_id uuid not null references public.pt_klanten (id) on delete cascade,
  datum date not null,
  uitkomst text not null check (uitkomst in ('gegeven', 'afgezegd', 'laat_afgezegd', 'no_show')),
  aangemaakt_op timestamptz not null default now()
);
create index if not exists pt_sessies_klant_datum on public.pt_sessies (klant_id, datum);
create index if not exists pt_sessies_persoon_datum on public.pt_sessies (persoon_id, datum);
alter table public.pt_sessies enable row level security;
