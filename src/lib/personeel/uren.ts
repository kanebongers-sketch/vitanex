// ─── Personeelsapp: uren (puur) ─────────────────────────────────────────────
// Periode van de 21e tot en met de 20e (zoals de PT-uren), gewerkte minuten per
// dienst en de stand per medewerker: gepland, doorgegeven, verwerkt. Niemand hoeft
// uren goed te keuren (besluit Kane 31-12-2026, "niet dubbel checken"): wat iemand
// uiterlijk de 16e doorgeeft, gaat zo naar de administratie.

import type { UrenDienst } from './rooster-opslag'
import { isBegonnen, nlDelen, plusDagen, tijdNaarMinuten } from './tijd'

export interface UrenPeriode {
  /** Eerste dag (de 21e). */
  van: string
  /** Laatste dag (de 20e), tot en met. */
  tot: string
}

function datum(j: number, m: number, d: number): string {
  const x = new Date(Date.UTC(j, m - 1, d))
  return x.toISOString().slice(0, 10)
}

/** De periode waarin `dag` valt. */
export function periodeVan(dag: string): UrenPeriode {
  const [j, m, d] = dag.split('-').map(Number)
  const startMaand = d >= 21 ? m : m - 1
  return { van: datum(j, startMaand, 21), tot: datum(j, startMaand + 1, 20) }
}

/** Een periode verder (+1) of terug (-1). */
export function schuif(p: UrenPeriode, n: number): UrenPeriode {
  const [j, m] = p.van.split('-').map(Number)
  return { van: datum(j, m + n, 21), tot: datum(j, m + n + 1, 20) }
}

export function periodeLabel(p: UrenPeriode): string {
  const f = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return `${f(p.van)} t/m ${f(p.tot)}`
}

/** De dag na de periode (voor een query met `lt`). */
export const periodeEind = (p: UrenPeriode): string => plusDagen(p.tot, 1)

/** Uiterlijk dan geeft iedereen de uren van de periode door: de 16e, zoals bij de PT-uren. */
export const deadlineVan = (p: UrenPeriode): string => `${p.tot.slice(0, 8)}16`

/** Zo lang voor de deadline kun je de hele periode doorgeven, ook de dagen die nog komen. */
const VOORAF_DAGEN = 7

/** Kun je de uren van deze dienst nu doorgeven? Zodra hij begonnen is, en vanaf een week voor de deadline de hele periode. */
export function magDoorgeven(d: { datum: string; begin: string }, nu: Date): boolean {
  return isBegonnen(d, nu) || nlDelen(nu).datum >= plusDagen(deadlineVan(periodeVan(d.datum)), -VOORAF_DAGEN)
}

/** Gewerkte minuten: doorgegeven tijden min pauze, anders de geplande tijd. */
export function gewerktMin(d: Pick<UrenDienst, 'begin' | 'eind' | 'gewerktBegin' | 'gewerktEind' | 'pauzeMin'>): number {
  const b = d.gewerktBegin ?? d.begin
  const e = d.gewerktEind ?? d.eind
  return Math.max(0, tijdNaarMinuten(e) - tijdNaarMinuten(b) - (d.gewerktBegin ? d.pauzeMin : 0))
}

/** Verwerkte uren liggen vast: de dienst wijzigt of verdwijnt dan niet meer. */
export function urenVast(d: { uurStatus: UrenDienst['uurStatus'] }): boolean {
  return d.uurStatus === 'verwerkt'
}

/** Een lange lijst in stukken: een verzoek is begrensd. */
export function inStukken<T>(lijst: readonly T[], grootte: number): T[][] {
  return Array.from({ length: Math.ceil(lijst.length / grootte) }, (_, i) => lijst.slice(i * grootte, (i + 1) * grootte))
}

export interface UrenStand {
  medewerkerId: string
  gepland: number
  doorgegeven: number
  verwerkt: number
  /** Minuten (doorgegeven en verwerkt samen). */
  minuten: number
}

/** Stand per medewerker; alleen werkdiensten met een medewerker tellen. */
export function urenStand(diensten: readonly UrenDienst[]): UrenStand[] {
  const per = new Map<string, UrenStand>()
  for (const d of diensten) {
    if (!d.medewerkerId || d.uursoort !== 'werk') continue
    const s = per.get(d.medewerkerId) ?? { medewerkerId: d.medewerkerId, gepland: 0, doorgegeven: 0, verwerkt: 0, minuten: 0 }
    s[d.uurStatus] += 1
    if (d.uurStatus !== 'gepland') s.minuten += gewerktMin(d)
    per.set(d.medewerkerId, s)
  }
  return [...per.values()]
}

/** Regels voor de export naar de administratie (alleen doorgegeven en verwerkt). */
export function exportRegels(diensten: readonly UrenDienst[], naam: (id: string) => string): string[][] {
  const kop = ['Medewerker', 'Vestiging', 'Datum', 'Begin', 'Eind', 'Pauze (min)', 'Uren', 'Status', 'Opmerking']
  const regels = diensten
    .filter((d) => d.medewerkerId && d.uursoort === 'werk' && d.uurStatus !== 'gepland')
    .sort((a, b) => naam(a.medewerkerId as string).localeCompare(naam(b.medewerkerId as string)) || a.datum.localeCompare(b.datum))
    .map((d) => [
      naam(d.medewerkerId as string), d.vestiging, d.datum, d.gewerktBegin ?? d.begin, d.gewerktEind ?? d.eind,
      String(d.gewerktBegin ? d.pauzeMin : 0), (gewerktMin(d) / 60).toFixed(2).replace('.', ','), d.uurStatus, d.urenOpmerking ?? '',
    ])
  return [kop, ...regels]
}

/**
 * CSV met puntkomma (Excel in het Nederlands); velden met ; " of regeleinde
 * tussen aanhalingstekens. Een veld dat Excel als formule zou uitvoeren
 * (= + - @ tab of regeleinde vooraan) krijgt een ' ervoor.
 */
export function naarCsv(regels: readonly (readonly string[])[]): string {
  const veilig = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v)
  const veld = (ruw: string) => {
    const v = veilig(ruw)
    return /[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  }
  return regels.map((r) => r.map(veld).join(';')).join('\r\n')
}
