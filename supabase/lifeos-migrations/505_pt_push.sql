-- ─── LifeOS — PT-app: pushmeldingen voor PT'ers (besluit Kane 23-12-2026) ──
-- PT'ers zetten op hun telefoon meldingen aan (web push, de app op het
-- beginscherm). Elke werkdag 's ochtends een bundel: leads opvolgen,
-- startmeting, intake, verlenggesprek. Zonder namen van leads of klanten.
--
-- pt_push_abonnementen: een rij per toestel. Het endpoint is uniek: zet een
--   andere PT'er op hetzelfde toestel meldingen aan, dan gaat het naar die.
-- pt_push_log: een rij per PT'er per dag = het slot tegen dubbel versturen.
-- pt_lead_links.laatst_actief_op: laatste keer dat de PT'er de app gebruikte
--   (sessies worden opgeruimd, dit blijft staan; voor het teamoverzicht).
-- Alleen de server (service role) leest en schrijft: RLS aan, geen policies.

create table if not exists public.pt_push_abonnementen (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  persoon_id uuid not null references public.crm_personen (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  toestel text,
  aangemaakt_op timestamptz not null default now(),
  laatst_gebruikt_op timestamptz
);
create index if not exists pt_push_abonnementen_persoon on public.pt_push_abonnementen (persoon_id);
alter table public.pt_push_abonnementen enable row level security;

create table if not exists public.pt_push_log (
  persoon_id uuid not null references public.crm_personen (id) on delete cascade,
  dag date not null,
  verzonden_op timestamptz not null default now(),
  primary key (persoon_id, dag)
);
alter table public.pt_push_log enable row level security;

alter table public.pt_lead_links add column if not exists laatst_actief_op timestamptz;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'pt-push') then
    perform cron.unschedule('pt-push');
  end if;
end $$;

-- Maandag tot en met vrijdag 07:15 UTC (08:15 NL wintertijd, 09:15 zomertijd), via de LifeOS-klok.
select cron.schedule('pt-push', '15 7 * * 1-5', $$select lifeos_klok.roep('/api/cron/pt-push')$$);
