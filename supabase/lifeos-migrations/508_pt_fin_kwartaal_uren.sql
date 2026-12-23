-- 508: PT Financials, kwartaal invoeren (opdracht Kane 23-12-2026).
-- Per kwartaal per PT'er de uren binnen en buiten de vaste werktijden. Waar
-- deze uren staan, vervangen ze voor die PT'er en dat kwartaal de sessies uit
-- de PT-app (nooit dubbel). Doorzetten legt vast wie het kwartaal heeft
-- ingevoerd. Alleen de service role (RLS aan, geen policies).

create table if not exists public.pt_fin_uren (
  user_id uuid not null,
  persoon_id uuid not null references public.crm_personen (id) on delete cascade,
  kwartaal text not null check (kwartaal ~ '^\d{4}-Q[1-4]$'),
  vestiging_id uuid references public.pt_fin_vestigingen (id) on delete set null,
  minuten_binnen integer not null default 0 check (minuten_binnen between 0 and 200000),
  minuten_buiten integer not null default 0 check (minuten_buiten between 0 and 200000),
  bijgewerkt_op timestamptz not null default now(),
  bijgewerkt_door text not null,
  primary key (user_id, persoon_id, kwartaal)
);
alter table public.pt_fin_uren enable row level security;

create table if not exists public.pt_fin_kwartalen (
  user_id uuid not null,
  kwartaal text not null check (kwartaal ~ '^\d{4}-Q[1-4]$'),
  doorgezet_op timestamptz not null default now(),
  doorgezet_door text not null,
  primary key (user_id, kwartaal)
);
alter table public.pt_fin_kwartalen enable row level security;
