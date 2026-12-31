// ─── Personeelsapp: taken en poetsrooster (PUUR) ────────────────────────────
// Overgenomen uit de taken van AI Your Gym (opdracht Kane 29-12-2026, "Begin
// met taken"), op de eigen tabellen pa_taken en pa_taak_afvink. Geen database
// en geen klok: vandaag en de dagen van de week komen als argument binnen.
// Datums zijn Nederlandse kalenderdagen ("2026-12-29"); als tekst vergelijken
// klopt dus. Het overzicht (achterstand, historie, score) staat in
// `taken-overzicht.ts`.
//
// Een taak heeft een van drie ritmes:
//   dag    vaste dagen (`dagen`, 1 = maandag): op die dagen moet hij gebeuren
//   week   minimaal `minPerWeek` keer per week, welke dag maakt niet uit
//   vrij   indien nodig: geen minimum, telt nooit als achter

import { isoWeekdag, nlDelen, plusDagen } from './tijd'
import { MOMENTEN, TAAK_SOORTEN, type Moment, type TaakSoort } from './invoer'
import { isVestiging, type Vestiging } from './vestigingen'

export { MOMENTEN, MOMENT_LABEL, type Moment } from './invoer'

/** De twee tellers van de dag (opdracht Kane 31-12-2026); nooit bij elkaar opgeteld. */
export const TELLERS = ['dagelijks', 'poets'] as const
export type Teller = (typeof TELLERS)[number]
export const TELLER_LABEL: Record<Teller, string> = { dagelijks: 'Dagelijkse taken', poets: 'Poetstaken' }

export function isTeller(v: unknown): v is Teller {
  return typeof v === 'string' && (TELLERS as readonly string[]).includes(v)
}

export interface Taak {
  id: string
  vestiging: Vestiging
  titel: string
  uitleg: string | null
  soort: TaakSoort
  dagen: number[]
  minPerWeek: number | null
  indienNodig: boolean
  moment: Moment
  volgorde: number
  /** Bij welke teller hij hoort als de clubmanager dat koos; leeg = volgens de lijst (`tellerVan`). */
  teller?: Teller | null
  /** De Nederlandse dag waarop de taak is aangemaakt; leeg = al langer. */
  sinds?: string | null
}

export interface Afvinking {
  taakId: string
  datum: string
  door: string
  medewerkerId: string | null
  gedaanOp: string
}

/** Tot hoe laat 's nachts alles nog bij de vorige dag hoort (in minuten): na sluitingstijd, ruim voor opening. */
const NACHT_TOT = 4 * 60

/**
 * De dag van de takenlijst. Tot 04:00 is dat nog de vorige dag: wie na
 * middernacht afsluit en afvinkt, doet dat voor de avond ervoor.
 */
export function takenDag(nu: Date): string {
  const { datum, minuten } = nlDelen(nu)
  return minuten < NACHT_TOT ? plusDagen(datum, -1) : datum
}

export type Ritme = 'dag' | 'week' | 'vrij'

export function ritme(t: Pick<Taak, 'minPerWeek' | 'indienNodig'>): Ritme {
  if (t.indienNodig) return 'vrij'
  return t.minPerWeek !== null ? 'week' : 'dag'
}

/** Moet deze dagtaak op deze dag? Weektaken en vrije taken: nooit verplicht op een vaste dag. */
export function aanDeBeurt(t: Taak, datum: string): boolean {
  return ritme(t) === 'dag' && t.dagen.includes(isoWeekdag(datum))
}

/**
 * Telt deze dag mee als gemist zonder vinkje? Een nieuwe taak niet voor de dag
 * waarop hij is aangemaakt en alles daarvoor.
 */
export function teltMee(t: Taak, datum: string): boolean {
  return aanDeBeurt(t, datum) && (!t.sinds || datum > t.sinds)
}

/** Bestond een weektaak deze hele week al? Anders kan hij niet achterlopen. */
export function heleWeek(t: Taak, dagen: readonly string[]): boolean {
  return !t.sinds || t.sinds < dagen[0]
}

/** Hoe vaak per week minimaal: het aantal vaste dagen, het minimum, of null (indien nodig). */
export function normPerWeek(t: Taak): number | null {
  const r = ritme(t)
  if (r === 'dag') return t.dagen.length
  if (r === 'week') return t.minPerWeek ?? 1
  return null
}

// ── Rijen uit de database ───────────────────────────────────────────────────

type Rij = Record<string, unknown>
const tekst = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

/** De Nederlandse dag van een tijdstip uit de database, of null. */
function dagVan(v: unknown): string | null {
  const d = typeof v === 'string' ? new Date(v) : null
  return d && !Number.isNaN(d.getTime()) ? nlDelen(d).datum : null
}

export function taakUitRij(r: Rij): Taak | null {
  const id = tekst(r.id)
  const titel = tekst(r.titel)
  if (!id || !titel || !isVestiging(r.vestiging)) return null
  const dagen = Array.isArray(r.dagen) ? [...new Set(r.dagen.map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort() : []
  const min = typeof r.min_per_week === 'number' && r.min_per_week >= 1 ? Math.min(7, r.min_per_week) : null
  const indienNodig = r.indien_nodig === true || (min === null && dagen.length === 0)
  return {
    id, vestiging: r.vestiging, titel, uitleg: tekst(r.uitleg),
    soort: (TAAK_SOORTEN as readonly string[]).includes(String(r.soort)) ? (r.soort as TaakSoort) : 'dagelijks',
    dagen, minPerWeek: indienNodig ? null : min, indienNodig,
    moment: (MOMENTEN as readonly string[]).includes(String(r.moment)) ? (r.moment as Moment) : 'vrij',
    volgorde: typeof r.volgorde === 'number' ? r.volgorde : 0,
    teller: isTeller(r.teller) ? r.teller : null,
    sinds: dagVan(r.aangemaakt_op),
  }
}

export function afvinkingUitRij(r: Rij): Afvinking | null {
  const taakId = tekst(r.taak_id)
  const datum = tekst(r.datum)
  const op = tekst(r.gedaan_op)
  if (!taakId || !datum || !op) return null
  return { taakId, datum: datum.slice(0, 10), door: tekst(r.door) ?? '?', medewerkerId: tekst(r.medewerker_id), gedaanOp: op }
}

// ── Vinkjes tellen ──────────────────────────────────────────────────────────

export function vakSleutel(taakId: string, datum: string): string {
  return `${taakId}|${datum}`
}

export function afvinkIndex(afvinkingen: readonly Afvinking[]): Map<string, Afvinking> {
  return new Map(afvinkingen.map((a) => [vakSleutel(a.taakId, a.datum), a]))
}

export function telGedaan(taakId: string, afvinkingen: readonly Afvinking[], dagen: readonly string[]): number {
  const set = new Set(dagen)
  return afvinkingen.filter((a) => a.taakId === taakId && set.has(a.datum)).length
}

/** gehaald: minimum binnen. bezig: nog haalbaar. achter: geen speling meer of week voorbij. vrij: geen minimum. */
export type WeekStatus = 'gehaald' | 'bezig' | 'achter' | 'vrij'

export interface WeekTeller {
  gedaan: number
  minimum: number | null
  status: WeekStatus
}

/**
 * De weekstand van een taak ("2 van 3"). Een weektaak loopt achter als het
 * minimum niet meer met speling te halen is: op elke resterende dag moet er
 * iets gebeuren, of meer. Een dagtaak loopt achter zodra een vaste dag voor
 * vandaag zonder vinkje is. Geef altijd de hele week mee, ook als het scherm
 * maar een dag toont.
 */
export function weekTeller(t: Taak, afvinkingen: readonly Afvinking[], dagen: readonly string[], vandaag: string): WeekTeller {
  const gedaan = telGedaan(t.id, afvinkingen, dagen)
  const r = ritme(t)
  if (r === 'vrij') return { gedaan, minimum: null, status: 'vrij' }
  if (r === 'dag') {
    const index = afvinkIndex(afvinkingen)
    const af = (d: string) => index.has(vakSleutel(t.id, d))
    // De dag van aanmaken telt mee zolang hij nog kan, maar is daarna nooit gemist.
    const nodig = dagen.filter((d) => teltMee(t, d) || (aanDeBeurt(t, d) && d === t.sinds && (d >= vandaag || af(d))))
    const open = nodig.filter((d) => !af(d))
    const status = open.some((d) => d < vandaag) ? 'achter' : open.length > 0 || nodig.length === 0 ? 'bezig' : 'gehaald'
    return { gedaan, minimum: nodig.length, status }
  }
  const minimum = t.minPerWeek ?? 1
  if (gedaan >= minimum) return { gedaan, minimum, status: 'gehaald' }
  const rest = dagen.filter((d) => d >= vandaag).length
  return { gedaan, minimum, status: heleWeek(t, dagen) && minimum - gedaan >= rest ? 'achter' : 'bezig' }
}

// ── Het poetsrooster over de week verdelen ──────────────────────────────────

/**
 * Op welke dagen (1 = maandag) elke weektaak aan de beurt is (opdracht Kane
 * 31-12-2026: niet elke poetstaak elke dag). De beurten van een taak liggen
 * gelijk uit elkaar en elke dag krijgt ongeveer evenveel werk. Dezelfde lijst
 * geeft altijd dezelfde verdeling; eerder of later poetsen mag gewoon.
 */
export function poetsPlan(taken: readonly Taak[]): Map<string, number[]> {
  const drukte = new Map<string, number[]>()
  const plan = new Map<string, number[]>()
  const week = taken.filter((t) => ritme(t) === 'week')
    .sort((a, b) => (b.minPerWeek ?? 1) - (a.minPerWeek ?? 1) || a.volgorde - b.volgorde || a.titel.localeCompare(b.titel, 'nl') || a.id.localeCompare(b.id))
  for (const t of week) {
    const dag = drukte.get(t.vestiging) ?? [0, 0, 0, 0, 0, 0, 0]
    const n = Math.min(7, t.minPerWeek ?? 1)
    const keuzes = dag.map((_, begin) => Array.from({ length: n }, (_, i) => (begin + Math.floor((i * 7) / n)) % 7))
    const zwaar = (k: readonly number[]) => Math.max(...k.map((d) => dag[d])) * 100 + k.reduce((som, d) => som + dag[d], 0)
    const beste = keuzes.reduce((x, y) => (zwaar(y) < zwaar(x) ? y : x))
    drukte.set(t.vestiging, dag.map((x, d) => (beste.includes(d) ? x + 1 : x)))
    plan.set(t.id, beste.map((d) => d + 1).sort())
  }
  return plan
}

// ── Vandaag ─────────────────────────────────────────────────────────────────

export interface VandaagTaak {
  taak: Taak
  afgevinkt: Afvinking | null
  /** verplicht: moet vandaag (of is vandaag al gedaan). optioneel: als er tijd is. */
  soort: 'verplicht' | 'optioneel'
  teller: WeekTeller | null
}

/**
 * De taken van vandaag: elke dagtaak die vandaag aan de beurt is, de weektaken
 * die vandaag aan de beurt zijn (`poetsPlan`) of vandaag al gedaan zijn, en
 * de taken voor als het nodig is.
 */
export function takenVanVandaag(taken: readonly Taak[], afvinkingen: readonly Afvinking[], dagen: readonly string[], vandaag: string): VandaagTaak[] {
  const index = afvinkIndex(afvinkingen)
  const ervoor = dagen.filter((d) => d < vandaag)
  const plan = poetsPlan(taken)
  const uit: VandaagTaak[] = []
  for (const taak of taken) {
    const afgevinkt = index.get(vakSleutel(taak.id, vandaag)) ?? null
    const r = ritme(taak)
    let soort: VandaagTaak['soort'] | null = 'optioneel'
    if (r === 'dag') soort = aanDeBeurt(taak, vandaag) || afgevinkt ? 'verplicht' : null
    const teller = r === 'week' ? weekTeller(taak, afvinkingen, dagen, vandaag) : null
    if (r === 'week') {
      const beurten = (plan.get(taak.id) ?? []).filter((d) => d <= isoWeekdag(vandaag))
      // Aan de beurt volgens de verdeling en nog niet eerder deze week gedaan, of het minimum komt anders niet meer rond.
      const beurt = beurten.includes(isoWeekdag(vandaag)) && telGedaan(taak.id, afvinkingen, ervoor) < beurten.length
      soort = afgevinkt || beurt || teller?.status === 'achter' ? 'verplicht' : null
    }
    if (!soort) continue
    uit.push({ taak, afgevinkt, soort, teller })
  }
  return uit
}

/** De keuze van de clubmanager, anders volgens de lijst: het poetsrooster bij de poetstaken, de rest bij dagelijks. */
export function tellerVan(t: Pick<Taak, 'teller' | 'soort'>): Teller {
  return t.teller ?? (t.soort === 'poets' ? 'poets' : 'dagelijks')
}

export type TellerStanden = Record<Teller, { af: number; totaal: number }>

/** Per teller wat er die dag moet en wat daarvan al gedaan is. */
export function tellerStanden(items: readonly VandaagTaak[]): TellerStanden {
  const stand = (teller: Teller) => {
    const hier = items.filter((i) => i.soort === 'verplicht' && tellerVan(i.taak) === teller)
    return { af: hier.filter((i) => i.afgevinkt).length, totaal: hier.length }
  }
  return { dagelijks: stand('dagelijks'), poets: stand('poets') }
}

/** Wat een vakje in het blad laat zien. `los` = mag wel, moet die dag niet. */
export type VakStaat = 'gedaan' | 'open' | 'gemist' | 'los' | 'straks'

/** `moetNu`: staat deze taak vandaag op de lijst (`takenVanVandaag`)? */
export function vakStaat(t: Taak, datum: string, gedaan: boolean, vandaag: string, moetNu: boolean): VakStaat {
  if (gedaan) return 'gedaan'
  if (datum > vandaag) return 'straks'
  if (datum < vandaag) return teltMee(t, datum) ? 'gemist' : 'los'
  return moetNu ? 'open' : 'los'
}

/** De open verplichte afsluittaken van vandaag (voor de afsluitronde). */
export function afsluitStand(items: readonly VandaagTaak[]): { klaar: number; totaal: number } {
  const af = items.filter((i) => i.soort === 'verplicht' && i.taak.moment === 'afsluiten')
  return { klaar: af.filter((i) => i.afgevinkt).length, totaal: af.length }
}

// ── Tonen ───────────────────────────────────────────────────────────────────

/** Kort voor in een vakje: "Lynn Maas" wordt "LM", "kane" wordt "KA". */
export function kortWie(wie: string): string {
  const woorden = wie.trim().split(/\s+/).filter(Boolean)
  if (woorden.length === 0) return '?'
  if (woorden.length === 1) return (woorden[0].length <= 3 ? woorden[0] : woorden[0].slice(0, 2)).toUpperCase()
  return `${woorden[0].charAt(0)}${woorden[woorden.length - 1].charAt(0)}`.toUpperCase()
}

/** Op moment van de dag (ochtend eerst, afsluiten laatst), dan op volgorde en titel. Geeft een nieuwe array. */
export function opMoment<T extends Pick<Taak, 'moment' | 'volgorde' | 'titel'>>(taken: readonly T[]): T[] {
  const plek = (m: Moment) => MOMENTEN.indexOf(m)
  return [...taken].sort((a, b) => plek(a.moment) - plek(b.moment) || a.volgorde - b.volgorde || a.titel.localeCompare(b.titel, 'nl'))
}

/** Hoe lang een gekozen naam op de clubcomputer blijft staan zonder gebruik. */
export const NAAM_BLIJFT_MS = 10 * 60_000

/** Moet de gekozen naam weg? Onbekend wanneer hij gebruikt is = weg. */
export function naamVerlopen(laatstGebruikt: number | null, nu: number): boolean {
  return laatstGebruikt === null || !Number.isFinite(laatstGebruikt) || nu - laatstGebruikt >= NAAM_BLIJFT_MS
}
