// ─── Personeelsapp: taken en poetsrooster (PUUR) ────────────────────────────
// Overgenomen uit de taken van AI Your Gym (opdracht Kane 29-12-2026, "Begin
// met taken"), op de eigen tabellen pa_taken en pa_taak_afvink. Geen database
// en geen klok: vandaag en de dagen van de week komen als argument binnen.
// Datums zijn Nederlandse kalenderdagen ("2026-12-29"); als tekst vergelijken
// klopt dus.
//
// Een taak heeft een van drie ritmes:
//   dag    vaste dagen (`dagen`, 1 = maandag): op die dagen moet hij gebeuren
//   week   minimaal `minPerWeek` keer per week, welke dag maakt niet uit
//   vrij   indien nodig: geen minimum, telt nooit als achter

import { dagenVanWeek, isoWeekdag, plusDagen } from './tijd'
import { MOMENTEN, TAAK_SOORTEN, type Moment, type TaakSoort } from './invoer'
import { isVestiging, type Vestiging } from './vestigingen'

export { MOMENTEN, MOMENT_LABEL, type Moment } from './invoer'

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
}

export interface Afvinking {
  taakId: string
  datum: string
  door: string
  medewerkerId: string | null
  gedaanOp: string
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
 * vandaag zonder vinkje is.
 */
export function weekTeller(t: Taak, afvinkingen: readonly Afvinking[], dagen: readonly string[], vandaag: string): WeekTeller {
  const gedaan = telGedaan(t.id, afvinkingen, dagen)
  const r = ritme(t)
  if (r === 'vrij') return { gedaan, minimum: null, status: 'vrij' }
  if (r === 'dag') {
    const minimum = t.dagen.length
    const index = afvinkIndex(afvinkingen)
    const gemist = dagen.some((d) => d < vandaag && aanDeBeurt(t, d) && !index.has(vakSleutel(t.id, d)))
    const nodig = dagen.filter((d) => aanDeBeurt(t, d)).every((d) => index.has(vakSleutel(t.id, d)))
    return { gedaan, minimum, status: nodig ? 'gehaald' : gemist ? 'achter' : 'bezig' }
  }
  const minimum = t.minPerWeek ?? 1
  if (gedaan >= minimum) return { gedaan, minimum, status: 'gehaald' }
  const rest = dagen.filter((d) => d >= vandaag).length
  return { gedaan, minimum, status: minimum - gedaan >= rest ? 'achter' : 'bezig' }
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
 * waarvan het minimum nog niet gehaald is (of die vandaag al gedaan zijn), en
 * de taken voor als het nodig is.
 */
export function takenVanVandaag(taken: readonly Taak[], afvinkingen: readonly Afvinking[], dagen: readonly string[], vandaag: string): VandaagTaak[] {
  const index = afvinkIndex(afvinkingen)
  const ervoor = dagen.filter((d) => d < vandaag)
  const uit: VandaagTaak[] = []
  for (const taak of taken) {
    const afgevinkt = index.get(vakSleutel(taak.id, vandaag)) ?? null
    const r = ritme(taak)
    let soort: VandaagTaak['soort'] | null = 'optioneel'
    if (r === 'dag') soort = aanDeBeurt(taak, vandaag) || afgevinkt ? 'verplicht' : null
    if (r === 'week') soort = afgevinkt || telGedaan(taak.id, afvinkingen, ervoor) < (taak.minPerWeek ?? 1) ? 'verplicht' : null
    if (!soort) continue
    uit.push({ taak, afgevinkt, soort, teller: r === 'week' ? weekTeller(taak, afvinkingen, dagen, vandaag) : null })
  }
  return uit
}

/**
 * Hoeveel taken echt vandaag nog moeten (zoals in AI Your Gym, opdracht Kane
 * 03-11-2026): elke open dagtaak, en een weektaak alleen als het minimum
 * zonder vandaag niet meer te halen is. Met speling kan hij ook morgen.
 */
export function moetVandaag(items: readonly VandaagTaak[]): number {
  return items.filter((i) => i.soort === 'verplicht' && !i.afgevinkt && (ritme(i.taak) !== 'week' || i.teller?.status === 'achter')).length
}

/** De open verplichte afsluittaken van vandaag (voor de afsluitronde). */
export function afsluitStand(items: readonly VandaagTaak[]): { klaar: number; totaal: number } {
  const af = items.filter((i) => i.soort === 'verplicht' && i.taak.moment === 'afsluiten')
  return { klaar: af.filter((i) => i.afgevinkt).length, totaal: af.length }
}

// ── Overzicht voor clubmanager en regiomanager ──────────────────────────────

export interface AchterstandRegel {
  taak: Taak
  /** Dagtaken: de vaste dagen voor vandaag zonder vinkje. */
  gemisteDagen: string[]
  /** Hoeveel keer er te weinig is gedaan. */
  tekort: number
  /** De week is voorbij: niet meer in te halen. */
  definitief: boolean
}

/** Wat er deze week niet gedaan is. Vandaag telt nog niet als gemist; taken indien nodig nooit. */
export function achterstand(taken: readonly Taak[], afvinkingen: readonly Afvinking[], dagen: readonly string[], vandaag: string): AchterstandRegel[] {
  const index = afvinkIndex(afvinkingen)
  const voorbij = dagen.every((d) => d < vandaag)
  const uit: AchterstandRegel[] = []
  for (const taak of taken) {
    const r = ritme(taak)
    if (r === 'dag') {
      const gemisteDagen = dagen.filter((d) => d < vandaag && aanDeBeurt(taak, d) && !index.has(vakSleutel(taak.id, d)))
      if (gemisteDagen.length > 0) uit.push({ taak, gemisteDagen, tekort: gemisteDagen.length, definitief: true })
    } else if (r === 'week') {
      const t = weekTeller(taak, afvinkingen, dagen, vandaag)
      if (t.status === 'achter' && t.minimum !== null) uit.push({ taak, gemisteDagen: [], tekort: t.minimum - t.gedaan, definitief: voorbij })
    }
  }
  return uit
}

export interface TaakHistorie {
  taak: Taak
  perWeek: number[]
  norm: number | null
  wekenGehaald: number
  /** Gedaan gedeeld door nodig (0 tot 1); null = geen minimum. */
  score: number | null
}

/** Per taak hoe vaak gedaan per week tegenover het minimum. */
export function historie(taken: readonly Taak[], afvinkingen: readonly Afvinking[], maandagen: readonly string[]): TaakHistorie[] {
  const weken = maandagen.map(dagenVanWeek)
  return taken.map((taak) => {
    const norm = normPerWeek(taak)
    // Een dagtaak telt alleen op zijn eigen dagen mee: extra vinkjes vullen geen gemiste dag.
    const perWeek = weken.map((dagen) => (ritme(taak) === 'dag' ? telGedaan(taak.id, afvinkingen, dagen.filter((d) => aanDeBeurt(taak, d))) : telGedaan(taak.id, afvinkingen, dagen)))
    const totaal = perWeek.reduce((s, n) => s + Math.min(n, norm ?? n), 0)
    const nodig = norm === null ? 0 : norm * weken.length
    return {
      taak, perWeek, norm,
      wekenGehaald: norm === null ? 0 : perWeek.filter((n) => n >= norm).length,
      score: norm === null || nodig === 0 ? null : Math.min(1, totaal / nodig),
    }
  })
}

/** De maandagen van de n volle weken voor de week van `maandag`, oudste eerst. */
export function vorigeMaandagen(maandag: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => plusDagen(maandag, -7 * (n - i)))
}

/**
 * Hoeveel van wat er tot en met gisteren moest, is gedaan (0 tot 1): voor de
 * regiomanager per vestiging. Weektaken tellen pas mee als de week voorbij is
 * of het minimum gehaald is; null = er moest nog niets.
 */
export function weekScore(taken: readonly Taak[], afvinkingen: readonly Afvinking[], dagen: readonly string[], vandaag: string): number | null {
  const index = afvinkIndex(afvinkingen)
  const voorbij = dagen.every((d) => d < vandaag)
  let nodig = 0
  let gedaan = 0
  for (const taak of taken) {
    const r = ritme(taak)
    if (r === 'dag') {
      const moest = dagen.filter((d) => d < vandaag && aanDeBeurt(taak, d))
      nodig += moest.length
      gedaan += moest.filter((d) => index.has(vakSleutel(taak.id, d))).length
    } else if (r === 'week') {
      const min = taak.minPerWeek ?? 1
      const keer = Math.min(min, telGedaan(taak.id, afvinkingen, dagen))
      if (voorbij || keer >= min) {
        nodig += min
        gedaan += keer
      }
    }
  }
  return nodig === 0 ? null : gedaan / nodig
}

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
