-- AI Your Gym offline (besluit Kane 29-12-2026): de geplande taken die aiyourgym.com
-- aanroepen en de demo-verversers op pauze. Niets verwijderd: alle club_* en ayg_*
-- gegevens blijven staan, de AVG- en bewaartermijntaken blijven draaien.
-- Weer aan: active := true met dezelfde namen.
select cron.alter_job(jobid, active := false)
from cron.job
where jobname in ('ayg-club-inbox', 'ayg-club-meldingen', 'ayg-club-outbox', 'ayg-proefmails', 'ayg-staffel', 'club-demo-verversen', 'club-afspraken-demo');
