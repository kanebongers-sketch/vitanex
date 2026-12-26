// ─── Fit Factory PT — uren uit de Google-agenda (PUUR) ──────────────────────
// Werkwijze van Kane (vanaf januari 2027): elke PT-afspraak staat in de gedeelde
// Google-agenda "Fit Factory Personal Training" met de titel
//
//   Personal Training | Naam klant | Locatie | Naam PT'er
//
// De uren tellen per periode van de 21e tot en met de 20e van de volgende maand.
// Alleen de PT-sessies zelf tellen (Kane 26-12-2026): intake, tussentijdse check,
// meting, weging, evaluatie, kennismaking en proefles niet; een fotoshoot staat apart. Binnen of
// buiten dienst maakt hier niet uit (besluit Kane 26-12-2026). Hier staan alleen de
// regels; het lezen bij Google staat in `agenda-ophalen.ts`. Geen bedragen.

import { plusDagen } from '@/lib/lifeos/pt-dashboard/abonnementen'
import { CLUBS, type Club } from '@/lib/lifeos/pt-dashboard/clubs'

/** De naam van de agenda in Google (hoofdletters en spaties eromheen tellen niet). */
export const PT_AGENDA_NAAM = 'Fit Factory Personal Training'

/** De vaste vorm, zoals de PT'ers hem zien. */
export const TITEL_VORM = 'Personal Training | Naam klant | Locatie | Jouw naam'

export type UrenSoort = 'pt' | 'telt_niet' | 'fotoshoot'

/** Een afspraak uit de agenda, al omgezet naar Nederlandse tijd. */
export interface AgendaRegel {
  id: string
  titel: string
  /** JJJJ-MM-DD (Nederlandse tijd). */
  datum: string
  /** UU:MM, of null bij een hele dag. */
  van: string | null
  tot: string | null
  minuten: number
}

export interface Trainer {
  id: string
  naam: string
}

export type FoutReden = 'vorm' | 'pt_onbekend' | 'geen_tijd'

export const FOUT_LABEL: Record<FoutReden, string> = {
  vorm: 'Titel niet volgens de afspraak',
  pt_onbekend: 'Naam PT\'er niet herkend',
  geen_tijd: 'Geen begin- of eindtijd',
}

export type TitelUitkomst =
  | { ok: true; soort: UrenSoort; klant: string; locatie: string; ptId: string }
  | { ok: false; reden: FoutReden; vermoedelijkPtId: string | null }

export interface UrenAfspraak {
  id: string
  datum: string
  van: string
  tot: string
  minuten: number
  klant: string
  locatie: string
  soort: UrenSoort
}

export interface FouteAfspraak {
  id: string
  datum: string
  van: string | null
  tot: string | null
  titel: string
  reden: FoutReden
}

export interface UrenVanPt {
  ptId: string
  naam: string
  /** Alles wat goed in de agenda staat, op datum en tijd. */
  afspraken: UrenAfspraak[]
  /** Minuten Personal Training: alleen PT-sessies (geen intake, check, meting of fotoshoot). */
  ptMinuten: number
  fotoshootMinuten: number
  /** Afspraken die waarschijnlijk van deze PT'er zijn maar niet meetellen tot de titel klopt. */
  teVerbeteren: FouteAfspraak[]
}

export interface Periode {
  /** De 21e (JJJJ-MM-DD). */
  van: string
  /** De 20e van de maand erna (JJJJ-MM-DD). */
  tot: string
}

export interface UrenOverzicht {
  periode: Periode
  perPt: UrenVanPt[]
  /** Afspraken die bij geen enkele PT'er te plaatsen zijn (alleen voor Kane en eigenaren). */
  onbekend: FouteAfspraak[]
}

// ─── Periode van de 21e tot en met de 20e ────────────────────────────────────

function deel(dag: string): [number, number, number] {
  const [j, m, d] = dag.split('-').map(Number)
  return [j, m, d]
}

function sleutel(j: number, m: number, d: number): string {
  const t = new Date(Date.UTC(j, m - 1, d))
  return t.toISOString().slice(0, 10)
}

/** De periode waarin deze dag valt: 21 december tot en met 20 januari, enzovoort. */
export function periodeVan(dag: string): Periode {
  const [j, m, d] = deel(dag)
  const van = d >= 21 ? sleutel(j, m, 21) : sleutel(j, m - 1, 21)
  const [vj, vm] = deel(van)
  return { van, tot: sleutel(vj, vm + 1, 20) }
}

/** De periode ervoor of erna (`stap` = -1 of 1). */
export function periodeVerschuif(p: Periode, stap: number): Periode {
  const [j, m] = deel(p.van)
  return periodeVan(sleutel(j, m + stap, 21))
}

/** "?periode=2026-12-21" uit de URL; ongeldig of in de toekomst = de huidige periode. */
export function leesPeriode(ruw: unknown, vandaag: string): Periode {
  const nu = periodeVan(vandaag)
  if (typeof ruw !== 'string' || !/^\d{4}-\d{2}-21$/.test(ruw)) return nu
  const p = periodeVan(ruw)
  return p.van > nu.van ? nu : p
}

/** Is de periode voorbij (vanaf de 20e mag de PT'er bevestigen)? */
export function magBevestigen(p: Periode, vandaag: string): boolean {
  return vandaag >= p.tot
}

/** Alle dagen van de periode vallen hiertussen, met een dag marge voor de tijdzone. */
export function ophaalVenster(p: Periode): { van: string; tot: string } {
  return { van: plusDagen(p.van, -1), tot: plusDagen(p.tot, 2) }
}

// ─── Titel lezen ─────────────────────────────────────────────────────────────

function gewoon(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/** Wat geen PT-sessie is, ook als het achter "Personal Training" staat. */
const GEEN_SESSIE = /\b(intakes?|weging(en)?|checks?|check-?ins?|tussentijdse?|\w*meting(en)?|evaluaties?|kennismaking(en)?|proefles(sen)?|proeftraining(en)?)\b/
const FOTOSHOOT = /\bfoto ?shoot\b/
const PT_KOP = /\bpersonal training\b/

/** Alleen een kop met "Personal Training" (ook "Duo Personal Training") en geen ander soort afspraak telt. */
function soortVan(kop: string, titel: string): UrenSoort {
  const t = gewoon(titel)
  if (FOTOSHOOT.test(t)) return 'fotoshoot'
  if (!PT_KOP.test(gewoon(kop)) || GEEN_SESSIE.test(t)) return 'telt_niet'
  return 'pt'
}

function voornaam(naam: string): string {
  return gewoon(naam).split(' ')[0] ?? ''
}

/** De PT'er met precies deze voornaam (of volledige naam). */
function vindTrainer(naam: string, trainers: readonly Trainer[]): string | null {
  const n = gewoon(naam)
  if (!n) return null
  const raak = trainers.filter((t) => gewoon(t.naam) === n || voornaam(t.naam) === n)
  return raak.length === 1 ? raak[0].id : null
}

/** Een PT'er wiens voornaam als los woord in de titel staat, als dat er precies een is. */
function raadTrainer(titel: string, trainers: readonly Trainer[]): string | null {
  const woorden = new Set(gewoon(titel).split(/[^\p{L}\d]+/u).filter(Boolean))
  const raak = trainers.filter((t) => voornaam(t.naam).length >= 2 && woorden.has(voornaam(t.naam)))
  return raak.length === 1 ? raak[0].id : null
}

/**
 * Leest "Personal Training | Klant | Locatie | PT'er". Een andere afspraak mag in
 * dezelfde vorm (bijv. "Intake | Klant | Locatie | PT'er"): die telt dan niet als PT-uur.
 */
export function leesTitel(titel: string, trainers: readonly Trainer[]): TitelUitkomst {
  const delen = titel.split('|').map((d) => d.trim())
  if (delen.length !== 4 || delen.some((d) => !d)) {
    return { ok: false, reden: 'vorm', vermoedelijkPtId: raadTrainer(titel, trainers) }
  }
  const ptId = vindTrainer(delen[3], trainers)
  if (!ptId) return { ok: false, reden: 'pt_onbekend', vermoedelijkPtId: raadTrainer(titel, trainers) }
  return { ok: true, soort: soortVan(delen[0], titel), klant: delen[1], locatie: delen[2], ptId }
}

// ─── Overzicht ───────────────────────────────────────────────────────────────

function opTijd<T extends { datum: string; van: string | null }>(a: T, b: T): number {
  return a.datum.localeCompare(b.datum) || (a.van ?? '').localeCompare(b.van ?? '')
}

/** De uren per PT'er in de periode, plus wat (nog) niet te plaatsen is. */
export function urenOverzicht(regels: readonly AgendaRegel[], trainers: readonly Trainer[], periode: Periode): UrenOverzicht {
  const perPt = new Map<string, UrenVanPt>(
    trainers.map((t) => [t.id, { ptId: t.id, naam: t.naam, afspraken: [], ptMinuten: 0, fotoshootMinuten: 0, teVerbeteren: [] }]),
  )
  const onbekend: FouteAfspraak[] = []

  for (const r of regels) {
    if (r.datum < periode.van || r.datum > periode.tot) continue
    const titel = r.titel.trim()
    if (!titel) continue
    const uit = leesTitel(titel, trainers)
    const fout = (reden: FoutReden, ptId: string | null) => {
      const f: FouteAfspraak = { id: r.id, datum: r.datum, van: r.van, tot: r.tot, titel, reden }
      const pt = ptId ? perPt.get(ptId) : undefined
      if (pt) pt.teVerbeteren.push(f)
      else onbekend.push(f)
    }
    if (!uit.ok) {
      fout(uit.reden, uit.vermoedelijkPtId)
      continue
    }
    if (r.van === null || r.tot === null || r.minuten <= 0) {
      fout('geen_tijd', uit.ptId)
      continue
    }
    const pt = perPt.get(uit.ptId)
    if (!pt) continue
    pt.afspraken.push({ id: r.id, datum: r.datum, van: r.van, tot: r.tot, minuten: r.minuten, klant: uit.klant, locatie: uit.locatie, soort: uit.soort })
    if (uit.soort === 'pt') pt.ptMinuten += r.minuten
    if (uit.soort === 'fotoshoot') pt.fotoshootMinuten += r.minuten
  }

  for (const pt of perPt.values()) {
    pt.afspraken.sort(opTijd)
    pt.teVerbeteren.sort(opTijd)
  }
  onbekend.sort(opTijd)
  return { periode, perPt: [...perPt.values()], onbekend }
}

/** "12 u 30 min", "45 min", "0 u". */
export function urenTekst(minuten: number): string {
  const u = Math.floor(minuten / 60)
  const m = minuten % 60
  if (u === 0) return m === 0 ? '0 u' : `${m} min`
  return m === 0 ? `${u} u` : `${u} u ${m} min`
}

/** Unieke klanten (op naam, zonder hoofdletters) met Personal Training in de periode. */
export function aantalKlanten(pt: Pick<UrenVanPt, 'afspraken'>): number {
  return new Set(pt.afspraken.filter((a) => a.soort === 'pt').map((a) => gewoon(a.klant))).size
}

// ─── Klanten uit de agenda die nog niet in de app staan ─────────────────────

const VULWOORDEN = new Set(['en', 'duo', 'pt', 'van', 'de', 'der', 'den', 'vd', 'v'])

function naamWoorden(naam: string): string[] {
  return gewoon(naam).split(/[^\p{L}\d]+/u).filter((w) => w.length > 1 && !VULWOORDEN.has(w))
}

/**
 * Is dit dezelfde klant? Exact gelijk, of alle woorden van de kortste naam staan
 * in de langste ("Anouk" en "Anouk Cools", "Ellen en Marjan" en "Marjan en Ellen").
 */
export function zelfdeKlant(agendaNaam: string, appNaam: string): boolean {
  const a = naamWoorden(agendaNaam)
  const b = naamWoorden(appNaam)
  if (a.length === 0 || b.length === 0) return false
  const [kort, lang] = a.length <= b.length ? [a, new Set(b)] : [b, new Set(a)]
  return kort.every((w) => lang.has(w))
}

/** De club van een locatie in de titel ("Boschdijk" en "Tongelre" = Eindhoven). */
export function clubVanLocatie(locatie: string): Club | null {
  const l = gewoon(locatie)
  if (/boschdijk|tongelre|eindhoven/.test(l)) return 'eindhoven'
  return CLUBS.find((c) => l.includes(c)) ?? null
}

export interface NieuweKlant {
  naam: string
  locatie: string
  club: Club | null
  /** Aantal PT-afspraken in de periode. */
  afspraken: number
}

/** Klanten met Personal Training in de agenda die niet bij de klanten in de app staan. */
export function nietInApp(pt: Pick<UrenVanPt, 'afspraken'>, appNamen: readonly string[]): NieuweKlant[] {
  const per = new Map<string, NieuweKlant>()
  for (const a of pt.afspraken) {
    if (a.soort !== 'pt' || appNamen.some((n) => zelfdeKlant(a.klant, n))) continue
    const sleutel = naamWoorden(a.klant).sort().join(' ')
    const bestaand = per.get(sleutel)
    if (bestaand) bestaand.afspraken += 1
    else per.set(sleutel, { naam: a.klant, locatie: a.locatie, club: clubVanLocatie(a.locatie), afspraken: 1 })
  }
  return [...per.values()].sort((x, y) => x.naam.localeCompare(y.naam, 'nl'))
}
