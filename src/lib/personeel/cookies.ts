// ─── Personeelsapp: cookienamen (PUUR) ──────────────────────────────────────

/** Het sessietoken. `__Host-` = alleen https, alleen dit domein; lokaal werkt dat voorvoegsel niet. */
export const SESSIE_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-pa_sessie' : 'pa_sessie'

/** "Bekijk als" van Kane: de gekozen laag. Telt alleen bij de beheerder-sessie. */
export const ALS_COOKIE = 'pa_als'
