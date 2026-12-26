// ─── PT-app — club check van de regiomanager (PUUR) ─────────────────────────
// Opdracht Kane (26-12-2026): vanaf 2027 bezoekt hij bijna elke week elke club en
// beoordeelt die op 8 punten, elk 1 tot 10, met per punt een korte opmerking.
// Een punt dat hij niet kon beoordelen, blijft leeg en telt niet mee.
// Cijfers altijd per kalendermaand. Lezen: Kane en de eigenaren; schrijven: Kane.

import { CLUBS, isClub, type Club } from './clubs'

export const PUNTEN = [
  { sleutel: 'schoon', label: 'Schoon', uitleg: 'Vloer, kleedkamers, toiletten' },
  { sleutel: 'kleding', label: 'Bedrijfskleding', uitleg: 'Personeel in de juiste kleding' },
  { sleutel: 'apparatuur', label: 'Apparatuur', uitleg: 'Werkt en is onderhouden' },
  { sleutel: 'opgeruimd', label: 'Opgeruimd', uitleg: 'Gewichten terug, vloer vrij' },
  { sleutel: 'ontvangst', label: 'Ontvangst', uitleg: 'Begroeten en gastvrijheid' },
  { sleutel: 'veiligheid', label: 'Veiligheid', uitleg: 'EHBO, AED, nooduitgangen vrij' },
  { sleutel: 'sfeer', label: 'Sfeer', uitleg: 'Licht, muziek, temperatuur, geur' },
  { sleutel: 'communicatie', label: 'Communicatie', uitleg: 'Posters en prikbord actueel' },
] as const

export type Punt = (typeof PUNTEN)[number]['sleutel']
export const PUNT_SLEUTELS: readonly Punt[] = PUNTEN.map((p) => p.sleutel)
export const PUNT_LABEL = Object.fromEntries(PUNTEN.map((p) => [p.sleutel, p.label])) as Record<Punt, string>

export const MAX_OPMERKING = 300
export const MAX_NOTITIE = 2000

export interface ClubCheck {
  id: string
  club: Club
  /** YYYY-MM-DD */
  datum: string
  scores: Partial<Record<Punt, number>>
  opmerkingen: Partial<Record<Punt, string>>
  notitie: string | null
}

export type CheckInvoer = Omit<ClubCheck, 'id'>

const DATUM = /^\d{4}-\d{2}-\d{2}$/

const isScore = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 10

/** Scores en opmerkingen uit de database of een verzoek: alleen bekende punten, scores 1 tot 10. */
export function leesScores(ruw: unknown): Partial<Record<Punt, number>> {
  const o = typeof ruw === 'object' && ruw !== null ? (ruw as Record<string, unknown>) : {}
  return Object.fromEntries(PUNT_SLEUTELS.flatMap((p) => (isScore(o[p]) ? [[p, o[p]]] : []))) as Partial<Record<Punt, number>>
}

export function leesOpmerkingen(ruw: unknown): Partial<Record<Punt, string>> {
  const o = typeof ruw === 'object' && ruw !== null ? (ruw as Record<string, unknown>) : {}
  return Object.fromEntries(
    PUNT_SLEUTELS.flatMap((p) => {
      const v = o[p]
      const t = typeof v === 'string' ? v.trim().slice(0, MAX_OPMERKING) : ''
      return t ? [[p, t]] : []
    }),
  ) as Partial<Record<Punt, string>>
}

/** Een check uit een verzoek, of een foutmelding. `vandaag` = YYYY-MM-DD (NL). */
export function leesCheckInvoer(body: unknown, vandaag: string): CheckInvoer | { fout: string } {
  const o = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {}
  if (!isClub(o.club)) return { fout: 'Kies een club.' }
  if (typeof o.datum !== 'string' || !DATUM.test(o.datum) || Number.isNaN(Date.parse(o.datum))) return { fout: 'Kies een geldige datum.' }
  if (o.datum > vandaag) return { fout: 'Een club check kan niet in de toekomst liggen.' }
  const ruweScores = typeof o.scores === 'object' && o.scores !== null ? (o.scores as Record<string, unknown>) : {}
  for (const [k, v] of Object.entries(ruweScores)) {
    if (v !== null && (!PUNT_SLEUTELS.includes(k as Punt) || !isScore(v))) return { fout: 'Een score is altijd een heel getal van 1 tot 10.' }
  }
  const scores = leesScores(ruweScores)
  if (Object.keys(scores).length === 0) return { fout: 'Geef minstens een punt een score.' }
  const notitie = typeof o.notitie === 'string' ? o.notitie.trim() : ''
  if (notitie.length > MAX_NOTITIE) return { fout: `De notitie mag hooguit ${MAX_NOTITIE} tekens zijn.` }
  return { club: o.club, datum: o.datum, scores, opmerkingen: leesOpmerkingen(o.opmerkingen), notitie: notitie || null }
}

// ─── Statistieken ────────────────────────────────────────────────────────────

const rond = (n: number) => Math.round(n * 10) / 10

function gemiddelde(getallen: readonly number[]): number | null {
  return getallen.length === 0 ? null : rond(getallen.reduce((s, g) => s + g, 0) / getallen.length)
}

/** Het cijfer van een bezoek: het gemiddelde van de beoordeelde punten. */
export function cijferVan(c: Pick<ClubCheck, 'scores'>): number | null {
  return gemiddelde(Object.values(c.scores).filter(isScore))
}

export const maandVan = (datum: string) => datum.slice(0, 7)

/** De kalendermaand ervoor of erna: "2027-01" + -1 = "2026-12". */
export function plusMaanden(maand: string, n: number): string {
  const [j, m] = maand.split('-').map(Number)
  const t = j * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}

const dagenTussen = (van: string, tot: string) => Math.round((Date.parse(tot) - Date.parse(van)) / 86_400_000)

export interface ClubStand {
  club: Club
  bezoekenMaand: number
  cijferMaand: number | null
  /** Het cijfer van de maand ervoor, om te vergelijken. */
  cijferVorigeMaand: number | null
  laatste: { datum: string; cijfer: number | null; dagenGeleden: number } | null
  /** Per punt het gemiddelde in de gekozen maand (leeg = niet beoordeeld). */
  punten: Partial<Record<Punt, number>>
  /** Cijfer per kalendermaand, oudste eerst (`trendMaanden` lang, null = geen bezoek). */
  trend: (number | null)[]
}

export interface ClubcheckStats {
  maand: string
  bezoeken: number
  cijfer: number | null
  /** Per punt het gemiddelde over alle clubs in de maand. */
  punten: Partial<Record<Punt, number>>
  /** Het laagste punt van de maand (alleen als er scores zijn). */
  zwakste: { punt: Punt; gemiddelde: number } | null
  clubs: ClubStand[]
  trendMaanden: string[]
}

function puntGemiddelden(checks: readonly ClubCheck[]): Partial<Record<Punt, number>> {
  return Object.fromEntries(
    PUNT_SLEUTELS.flatMap((p) => {
      const g = gemiddelde(checks.map((c) => c.scores[p]).filter(isScore))
      return g === null ? [] : [[p, g]]
    }),
  ) as Partial<Record<Punt, number>>
}

/** Een maandcijfer: het gemiddelde van de cijfers van de bezoeken in die maand. */
function maandCijfer(checks: readonly ClubCheck[]): number | null {
  return gemiddelde(checks.map(cijferVan).filter((c): c is number => c !== null))
}

/** Alle statistieken voor de gekozen kalendermaand, met een trend van `trendLengte` maanden. */
export function clubcheckStats(checks: readonly ClubCheck[], maand: string, vandaag: string, trendLengte = 6): ClubcheckStats {
  const inMaand = (m: string) => checks.filter((c) => maandVan(c.datum) === m)
  const deze = inMaand(maand)
  const trendMaanden = Array.from({ length: trendLengte }, (_, i) => plusMaanden(maand, i - trendLengte + 1))
  const punten = puntGemiddelden(deze)
  const zwak = (Object.entries(punten) as [Punt, number][]).sort((a, b) => a[1] - b[1] || PUNT_SLEUTELS.indexOf(a[0]) - PUNT_SLEUTELS.indexOf(b[0]))[0]
  const clubs = CLUBS.map((club): ClubStand => {
    const vanClub = checks.filter((c) => c.club === club)
    const maandChecks = vanClub.filter((c) => maandVan(c.datum) === maand)
    const laatste = [...vanClub].filter((c) => c.datum <= vandaag).sort((a, b) => b.datum.localeCompare(a.datum))[0]
    return {
      club,
      bezoekenMaand: maandChecks.length,
      cijferMaand: maandCijfer(maandChecks),
      cijferVorigeMaand: maandCijfer(vanClub.filter((c) => maandVan(c.datum) === plusMaanden(maand, -1))),
      laatste: laatste ? { datum: laatste.datum, cijfer: cijferVan(laatste), dagenGeleden: dagenTussen(laatste.datum, vandaag) } : null,
      punten: puntGemiddelden(maandChecks),
      trend: trendMaanden.map((m) => maandCijfer(vanClub.filter((c) => maandVan(c.datum) === m))),
    }
  })
  return { maand, bezoeken: deze.length, cijfer: maandCijfer(deze), punten, zwakste: zwak ? { punt: zwak[0], gemiddelde: zwak[1] } : null, clubs, trendMaanden }
}

/** ?maand=YYYY-MM uit de URL, anders de maand van vandaag. */
export function leesMaand(ruw: unknown, vandaag: string): string {
  return typeof ruw === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(ruw) ? ruw : maandVan(vandaag)
}

const MAANDNAAM = new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const MAAND_KORT = new Intl.DateTimeFormat('nl-NL', { month: 'short', timeZone: 'UTC' })

export const maandLabel = (maand: string) => MAANDNAAM.format(new Date(`${maand}-01T12:00:00Z`))
export const maandKort = (maand: string) => MAAND_KORT.format(new Date(`${maand}-01T12:00:00Z`)).replace('.', '')
