-- 516 — Deadline voor uren doorgeven (besluit Kane 26-12-2026): Kane stelt elke maand
-- de deadline in; zonder rij geldt de 16e van de maand waarin de periode afloopt.
-- Alleen de service role (PT-app via de server).
create table if not exists pt_uren_deadlines (
  user_id uuid not null,
  periode_van date not null check (extract(day from periode_van) = 21),
  deadline date not null check (deadline >= periode_van and deadline <= periode_van + 62),
  bijgewerkt_op timestamptz not null default now(),
  primary key (user_id, periode_van)
);
alter table pt_uren_deadlines enable row level security;
comment on table pt_uren_deadlines is 'Deadline voor het doorgeven van PT-uren per periode, ingesteld door Kane; zonder rij de 16e (alleen service role).';
