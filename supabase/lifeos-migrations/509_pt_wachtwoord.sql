-- PT-app: wachtwoord in plaats van pincode (besluit Kane 26-12-2026: "Heel het
-- pin idee weg. Ga naar wachtwoorden."). De hash blijft in pin_hash (scrypt, zelfde
-- vorm); wachtwoord_op zegt of het al een wachtwoord is. Leeg = nog de oude
-- pincode: die werkt nog een keer, daarna kiest de persoon meteen een wachtwoord.
alter table public.pt_lead_links add column if not exists wachtwoord_op timestamptz;
comment on column public.pt_lead_links.wachtwoord_op is 'Wanneer het wachtwoord gekozen is; leeg = nog een oude pincode van 6 cijfers.';
