// ─── Personeelsapp: ziek en verlof (puur) ───────────────────────────────────
// Meldingen uit pa_afwezigheid indelen: wie is nu ziek, welk verlof wacht op
// een besluit, wat staat er gepland en wat is afgelopen. Ziek zonder einddatum
// loopt door tot iemand beter is gemeld.

import { plusDagen } from './tijd'
import type { Vestiging } from './vestigingen'

export type AfwezigSoort = 'ziek' | 'verlof'
export type AfwezigStatus = 'gemeld' | 'aangevraagd' | 'goedgekeurd' | 'afgewezen' | 'beter'

export interface Afwezigheid {
  id: string
  medewerkerId: string
  soort: AfwezigSoort
  van: string
  tot: string | null
  status: AfwezigStatus
  opmerking: string | null
  behandeldDoor: string | null
}

const STATUSSEN: readonly AfwezigStatus[] = ['gemeld', 'aangevraagd', 'goedgekeurd', 'afgewezen', 'beter']

export const STATUS_LABEL: Record<AfwezigStatus, string> = {
  gemeld: 'Ziek', aangevraagd: 'Wacht op besluit', goedgekeurd: 'Goedgekeurd', afgewezen: 'Gaat niet door', beter: 'Beter gemeld',
}

export function afwezigheidUit(r: Record<string, unknown>): Afwezigheid | null {
  if (typeof r.id !== 'string' || typeof r.medewerker_id !== 'string' || typeof r.van !== 'string') return null
  if (r.soort !== 'ziek' && r.soort !== 'verlof') return null
  if (!STATUSSEN.includes(r.status as AfwezigStatus)) return null
  return {
    id: r.id, medewerkerId: r.medewerker_id, soort: r.soort, van: r.van,
    tot: typeof r.tot === 'string' ? r.tot : null, status: r.status as AfwezigStatus,
    opmerking: typeof r.opmerking === 'string' ? r.opmerking : null,
    behandeldDoor: typeof r.behandeld_door === 'string' ? r.behandeld_door : null,
  }
}

type Loop = Pick<Afwezigheid, 'van' | 'tot' | 'status'>

/** Telt deze melding als echt afwezig? Een aanvraag die nog wacht of niet doorgaat telt niet. */
const telt = (a: Loop) => a.status === 'gemeld' || a.status === 'goedgekeurd' || a.status === 'beter'

/** Is iemand volgens deze melding op `dag` afwezig? Ziek zonder einddatum loopt door. */
export function isAfwezigOp(a: Loop, dag: string): boolean {
  return telt(a) && a.van <= dag && (a.tot === null || dag <= a.tot)
}

/** De meldingen die ergens in de periode lopen (tot en met `tot`). */
export function inPeriode<T extends Loop>(lijst: readonly T[], van: string, tot: string): T[] {
  return lijst.filter((a) => telt(a) && a.van <= tot && (a.tot === null || a.tot >= van))
}

/** De laatste ziektedag als iemand vanaf `datum` weer beter is; hooguit terug tot de eerste ziektedag. */
export function laatsteZiektedag(van: string, datum: string): string {
  const dag = plusDagen(datum, -1)
  return dag < van ? van : dag
}

/** De stand in woorden: een ziekmelding die voorbij is heet niet meer "Ziek". */
export function standTekst(a: Loop, vandaag: string): string {
  return a.status === 'gemeld' && a.tot !== null && a.tot < vandaag ? 'Ziek geweest' : STATUS_LABEL[a.status]
}

export interface AfwezigIndeling {
  /** Nu ziek (gemeld en begonnen, nog niet voorbij). */
  ziek: Afwezigheid[]
  /** Verlof dat op een besluit wacht. */
  aanvragen: Afwezigheid[]
  /** Goedgekeurd verlof dat vandaag loopt of nog komt. */
  verlof: Afwezigheid[]
  /** Afgelopen of afgewezen, nieuwste eerst. */
  eerder: Afwezigheid[]
}

/** Deel de meldingen in voor de pagina; elke melding komt in precies een groep. */
export function deelIn(lijst: readonly Afwezigheid[], vandaag: string): AfwezigIndeling {
  const uit: AfwezigIndeling = { ziek: [], aanvragen: [], verlof: [], eerder: [] }
  for (const a of lijst) {
    const ziek = a.soort === 'ziek' && telt(a)
    if (ziek && isAfwezigOp(a, vandaag)) uit.ziek.push(a)
    else if (ziek && a.van > vandaag) uit.verlof.push(a)
    else if (a.status === 'aangevraagd') uit.aanvragen.push(a)
    else if (a.status === 'goedgekeurd' && (a.tot ?? a.van) >= vandaag) uit.verlof.push(a)
    else uit.eerder.push(a)
  }
  const op = (x: Afwezigheid, y: Afwezigheid) => x.van.localeCompare(y.van)
  uit.ziek.sort(op)
  uit.aanvragen.sort(op)
  uit.verlof.sort(op)
  uit.eerder.sort((x, y) => y.van.localeCompare(x.van))
  return uit
}

/** Aantal dagen van een melding (tot en met); ziek zonder einde telt tot vandaag. */
export function dagenVan(a: Pick<Afwezigheid, 'van' | 'tot'>, vandaag: string): number {
  const eind = a.tot ?? vandaag
  const ms = Date.parse(`${eind}T12:00:00Z`) - Date.parse(`${a.van}T12:00:00Z`)
  return Math.max(1, Math.round(ms / 86_400_000) + 1)
}

/** Alleen meldingen van mensen die in deze vestiging werken (null = alles). */
export function vanVestiging<T extends Pick<Afwezigheid, 'medewerkerId'>>(
  lijst: readonly T[], team: readonly { id: string; vestigingen: readonly Vestiging[] }[], v: Vestiging | null,
): T[] {
  if (!v) return [...lijst]
  const hier = new Set(team.filter((m) => m.vestigingen.includes(v)).map((m) => m.id))
  return lijst.filter((a) => hier.has(a.medewerkerId))
}
