// ─── Fit Factory PT — wie gebruikt de app? (PUUR) ───────────────────────────
// Voor Kane en de eigenaren (besluit Kane 23-12-2026): per PT'er wanneer die de
// app voor het laatst gebruikte. Het meten begon met migratie 505; wie sindsdien
// niet ingelogd is, staat op "nog niet gezien". Langst niet actief bovenaan.

const DAG_MS = 86_400_000
/** Vanaf zoveel dagen niet actief krijgt een PT'er een let-op. */
export const STIL_DAGEN = 7

export interface GebruikRij {
  id: string
  naam: string
  laatstActiefOp: string | null
}

export interface GebruikWeergave extends GebruikRij {
  label: string
  stil: boolean
}

function kalenderdag(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date(iso))
}

export function gebruikLabel(laatst: string | null, nu: Date): { label: string; stil: boolean } {
  if (!laatst) return { label: 'Nog niet gezien', stil: true }
  const dagen = Math.round((Date.parse(`${kalenderdag(nu.toISOString())}T12:00:00Z`) - Date.parse(`${kalenderdag(laatst)}T12:00:00Z`)) / DAG_MS)
  const label = dagen <= 0 ? 'Vandaag' : dagen === 1 ? 'Gisteren' : `${dagen} dagen geleden`
  return { label, stil: dagen >= STIL_DAGEN }
}

export function gebruikOverzicht(rijen: readonly GebruikRij[], nu: Date): GebruikWeergave[] {
  return rijen
    .map((r) => ({ ...r, ...gebruikLabel(r.laatstActiefOp, nu) }))
    .sort((a, b) => (a.laatstActiefOp ?? '').localeCompare(b.laatstActiefOp ?? '') || a.naam.localeCompare(b.naam, 'nl'))
}
