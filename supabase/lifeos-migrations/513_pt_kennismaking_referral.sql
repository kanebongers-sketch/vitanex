-- 513 — Kennismaking en referral (besluit Kane 26-12-2026). Alleen kolommen erbij.
alter table public.pt_leads add column if not exists kennismaking_op date;
alter table public.pt_leads add column if not exists kennismaking_tijd text check (kennismaking_tijd is null or kennismaking_tijd ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
alter table public.pt_leads add column if not exists kennismaking_uitkomst text check (kennismaking_uitkomst is null or kennismaking_uitkomst in ('geweest', 'niet_gekomen'));
alter table public.pt_leads add column if not exists verwezen_door uuid references public.pt_klanten(id) on delete set null;
alter table public.pt_leads add column if not exists referral_bedankt_op date;
create index if not exists pt_leads_verwezen_door on public.pt_leads (verwezen_door) where verwezen_door is not null;
comment on column public.pt_leads.kennismaking_op is 'Gratis kennismaking (besluit Kane 26-12-2026): geplande datum.';
comment on column public.pt_leads.verwezen_door is 'Referral: de klant die deze lead aanbracht.';
