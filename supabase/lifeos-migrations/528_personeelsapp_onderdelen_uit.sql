-- 528: Personeelsapp, instellingen per club (opdracht Kane 31-12-2026): de
-- clubmanager kiest zelf welke onderdelen de club gebruikt. Alleen wat uit
-- staat wordt bewaard, dus een nieuw onderdeel staat vanzelf aan.
alter table pa_vestigingen add column if not exists onderdelen_uit text[] not null default '{}';
comment on column pa_vestigingen.onderdelen_uit is 'Personeelsapp: onderdelen die deze club niet gebruikt (menu en Vandaag); gegevens blijven bewaard.';
