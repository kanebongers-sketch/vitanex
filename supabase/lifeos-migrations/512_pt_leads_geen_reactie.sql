-- 512 — Opvolgreeks (besluit Kane 26-12-2026): na 5 keer geen gehoor sluit de
-- PT'er de lead af met de reden "Geen reactie". Alleen een waarde erbij.
alter table public.pt_leads drop constraint if exists pt_leads_geen_klant_reden_check;
alter table public.pt_leads add constraint pt_leads_geen_klant_reden_check
  check (geen_klant_reden is null or geen_klant_reden in ('te_duur', 'geen_tijd', 'zelf_trainen', 'elders', 'geen_reactie', 'anders'));
