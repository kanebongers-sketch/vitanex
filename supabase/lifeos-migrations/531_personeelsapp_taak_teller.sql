-- 531: Personeelsapp, twee tellers voor de taken (opdracht Kane 31-12-2026):
-- dagelijkse taken en poetstaken. De clubmanager kiest per taak bij welke
-- teller hij hoort; leeg = volgens de lijst (poetsrooster bij poetstaken).

alter table pa_taken add column if not exists teller text check (teller in ('dagelijks', 'poets'));
