// ─── Fit Factory PT — uren uit de Google-agenda (PUUR) ──────────────────────
// Werkwijze van Kane (vanaf januari 2027): elke PT-afspraak staat in de gedeelde
// Google-agenda "Fit Factory Personal Training" met de titel
//
//   Personal Training | Naam klant | Locatie | Naam PT'er
//
// De uren tellen per periode van de 21e tot en met de 20e van de volgende maand.
// Alleen de PT-sessies zelf tellen (Kane 26-12-2026): intake, tussentijdse check,
// meting, weging, evaluatie, kennismaking, proefles en groepsles niet; een fotoshoot staat
// apart. Een titel die op de vaste vorm lijkt telt ook mee (Kane 26-12-2026). Binnen of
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

/** Een klant uit de app: helpt een titel zonder PT'er of locatie te plaatsen. */
export interface AppKlant {
  naam: string
  club: Club | null
  ptId: string
}

export type FoutReden = 'vorm' | 'pt_onbekend' | 'geen_tijd'

export const FOUT_LABEL: Record<FoutReden, string> = {
  vorm: 'Titel niet volgens de afspraak',
  pt_onbekend: 'Naam PT\'er niet herkend',
  geen_tijd: 'Geen begin- of eindtijd',
}

export type TitelUitkomst =
  | {
      ok: true
      soort: UrenSoort
      klant: string
      /** Leeg als er geen locatie in de titel staat. */
      locatie: string
      ptId: string
      /** De titel wijkt af van de vaste vorm maar is wel te lezen (telt mee). */
      vrij: boolean
      /** De titel in de vaste vorm. */
      voorstel: string
    }
  | { ok: false; reden: FoutReden; vermoedelijkPtId: string | null; voorstel: string | null }

export interface UrenAfspraak {
  id: string
  datum: string
  van: string
  tot: string
  minuten: number
  klant: string
  locatie: string
  soort: UrenSoort
  /** Titel wijkt af van de vaste vorm (telt wel mee); dan staat hier de goede titel. */
  voorstel: string | null
}

export interface FouteAfspraak {
  id: string
  datum: string
  van: string | null
  tot: string | null
  titel: string
  reden: FoutReden
  /** Zo zou de titel moeten zijn, met "Jouw naam" of "Locatie" waar iets ontbreekt. */
  voorstel: string | null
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

// ─── Deadline voor het doorgeven ────────────────────────────────────────────
// Kane stelt elke maand de deadline in (besluit 26-12-2026); zonder eigen keuze de
// 16e van de maand waarin de periode afloopt (periode 21 dec t/m 20 jan: 16 jan).
// De afspraken na de deadline staan dan al in de agenda en tellen gewoon mee.

export const STANDAARD_DEADLINE_DAG = 16
/** Zo lang voor de deadline kan de PT'er al doorgeven. */
export const DOORGEVEN_VANAF_DAGEN = 7

/** De 16e van de maand waarin de periode afloopt. */
export function standaardDeadline(p: Periode): string {
  return `${p.tot.slice(0, 8)}${String(STANDAARD_DEADLINE_DAG).padStart(2, '0')}`
}

/** Een geldige deadline voor deze periode: binnen de periode of tot een maand erna. */
export function leesDeadline(ruw: unknown, p: Periode): string | null {
  if (typeof ruw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ruw)) return null
  const d = new Date(`${ruw}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== ruw) return null
  return ruw >= p.van && ruw <= plusDagen(p.tot, 31) ? ruw : null
}

/** Doorgeven kan vanaf een week voor de deadline (en daarna altijd, ook te laat). */
export function magDoorgeven(deadline: string, vandaag: string): boolean {
  return vandaag >= plusDagen(deadline, -DOORGEVEN_VANAF_DAGEN)
}

export type DoorgeefStand = 'nog_niet' | 'binnenkort' | 'vandaag' | 'te_laat' | 'op_tijd' | 'laat_doorgegeven'

/** Hoe staat het doorgeven ervoor? `doorgegevenOp` is de dag (JJJJ-MM-DD) of null. */
export function doorgeefStand(deadline: string, vandaag: string, doorgegevenOp: string | null): DoorgeefStand {
  if (doorgegevenOp) return doorgegevenOp <= deadline ? 'op_tijd' : 'laat_doorgegeven'
  if (vandaag > deadline) return 'te_laat'
  if (vandaag === deadline) return 'vandaag'
  return magDoorgeven(deadline, vandaag) ? 'binnenkort' : 'nog_niet'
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
const GEEN_SESSIE = /\b(intakes?|weging(en)?|wegen|checks?|check-?ins?|tussentijdse?|\w*meting(en)?|evaluaties?|kennismaking(en)?|proefles(sen)?|proeftraining(en)?|groepsles(sen)?)\b/
const FOTOSHOOT = /\bfoto ?shoot\b/
const PT_KOP = /\bpersonal training\b/

/** "PT + weging": een gewone sessie waarin ook gewogen wordt, telt wel. */
function zonderErbij(t: string): string {
  return t.replace(/\+\s*([\p{L}-]+)/gu, (stuk, woord: string) => (GEEN_SESSIE.test(woord) ? '' : stuk))
}

/** Is dit stuk van de titel het soort afspraak (en geen klant)? */
function isKop(deel: string): boolean {
  const d = gewoon(deel)
  return PT_KOP.test(d) || FOTOSHOOT.test(d) || GEEN_SESSIE.test(d)
}

/** Alleen een kop met "Personal Training" (ook "Duo Personal Training") en geen ander soort afspraak telt. */
function soortVan(kop: string, titel: string): UrenSoort {
  const t = zonderErbij(gewoon(titel))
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

/** Een trainer met deze naam (of voornaam), met de naam zoals hij in de app staat. */
function trainerVan(naam: string, trainers: readonly Trainer[]): Trainer | null {
  const id = vindTrainer(naam, trainers)
  return id ? trainers.find((t) => t.id === id) ?? null : null
}

const LOCATIE_WOORDEN = new Set<string>([...CLUBS, 'boschdijk', 'tongelre'])
/** Woorden die zeggen wat voor afspraak het is, niet wie of waar. */
const KOP_WOORDEN = /^(personal|training|trainingen|pt|pt-sessie|sessie|sessies|duo|1|op|1op1|1-op-1|foto|shoot|fotoshoot)$/
const TUSSEN = new Set(['van', 'de', 'der', 'den', 'vd', 'v', 'en', 'het', 'ter', 'te', 'op'])
const TELEFOON = /\+?\d[\d\s-]{7,}\d/g

function hoofdletter(woord: string): string {
  return woord.charAt(0).toUpperCase() + woord.slice(1)
}

function netteNaam(naam: string): string {
  return naam
    .split(' ')
    .filter(Boolean)
    .map((w) => (w === w.toLowerCase() && !TUSSEN.has(w) ? hoofdletter(w) : w))
    .join(' ')
}

/** Het soort afspraak als eerste stuk van de vaste vorm. */
function kopVoor(titel: string, klant: string): string {
  const t = zonderErbij(gewoon(titel))
  if (FOTOSHOOT.test(t)) return 'Fotoshoot'
  const ander = t.match(GEEN_SESSIE)
  if (ander) return hoofdletter(ander[0] === 'wegen' ? 'weging' : ander[0])
  const duo = /\bduo\b/.test(t) || /\s(en|&|\+)\s/i.test(` ${klant} `)
  return duo ? 'Duo Personal Training' : 'Personal Training'
}

function vasteVorm(kop: string, klant: string, locatie: string, pt: string): string {
  return [kop, klant || 'Naam klant', locatie || 'Locatie', pt || 'Jouw naam'].join(' | ')
}

interface VrijGelezen {
  klant: string
  locatie: string
  pt: Trainer | null
}

/**
 * Leest een titel die op de vaste vorm lijkt (Kane 26-12-2026: "Lijkt het erop kan
 * het mee door"): streepjes, komma's of haakjes als scheiding, een andere
 * volgorde, telefoonnummers ertussen. De PT'er is een stuk dat precies een naam
 * van een PT'er is, of het laatste woord van de titel.
 */
function leesVrij(titel: string, trainers: readonly Trainer[]): VrijGelezen {
  const schoon = titel.replace(TELEFOON, ' ').replace(/[()[\]]/g, '|')
  const delen = schoon
    .split(/\s*(?:\||,|;|:|\/|\s[-–—]+\s*|\s*[-–—]+\s)\s*/)
    .map((d) => d.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  let pt: Trainer | null = null
  let ptDeel = -1
  delen.forEach((d, i) => {
    const t = trainerVan(d, trainers)
    if (t) {
      pt = t
      ptDeel = i
    }
  })
  if (!pt && delen.length > 0) {
    const laatste = delen[delen.length - 1].split(' ')
    const t = laatste.length > 1 ? trainerVan(laatste[laatste.length - 1], trainers) : null
    if (t) {
      pt = t
      delen[delen.length - 1] = laatste.slice(0, -1).join(' ')
    }
  }

  let locatie = ''
  const klantStukken: string[] = []
  delen.forEach((d, i) => {
    if (i === ptDeel) return
    const over: string[] = []
    for (const w of d.split(' ')) {
      const g = gewoon(w)
      if (LOCATIE_WOORDEN.has(g)) {
        if (!locatie) locatie = hoofdletter(g)
      } else if (!KOP_WOORDEN.test(g) && !GEEN_SESSIE.test(g)) over.push(w)
    }
    const stuk = over.join(' ').replace(/^[\s+&,:-]+|[\s+&,:-]+$/g, '')
    if (stuk) klantStukken.push(stuk)
  })
  return { klant: netteNaam(klantStukken.join(' ')), locatie, pt }
}

/**
 * Ontbreekt de PT'er of de locatie, dan helpen de klanten in de app: hoort de klant
 * bij precies een PT'er, dan is dat de PT'er; de club van die klant (of de enige club
 * van de PT'er) is de locatie.
 */
function vulAanUitApp(v: VrijGelezen, trainers: readonly Trainer[], klanten: readonly AppKlant[]): VrijGelezen {
  if (!v.klant || klanten.length === 0) return v
  let pt = v.pt
  if (!pt) {
    const ids = new Set(klanten.filter((k) => zelfdeKlant(v.klant, k.naam)).map((k) => k.ptId))
    pt = ids.size === 1 ? trainers.find((t) => ids.has(t.id)) ?? null : null
  }
  if (!pt || v.locatie) return { ...v, pt }
  const vanPt = klanten.filter((k) => k.ptId === pt.id && k.club)
  const vanKlant = new Set(vanPt.filter((k) => zelfdeKlant(v.klant, k.naam)).map((k) => k.club))
  const vanAlle = new Set(vanPt.map((k) => k.club))
  const club = vanKlant.size === 1 ? [...vanKlant][0] : vanAlle.size === 1 ? [...vanAlle][0] : null
  return { ...v, pt, locatie: club ? hoofdletter(club) : '' }
}

/**
 * Leest "Personal Training | Klant | Locatie | PT'er". Een andere afspraak mag in
 * dezelfde vorm (bijv. "Intake | Klant | Locatie | PT'er"): die telt dan niet als PT-uur.
 * Lijkt de titel erop (PT'er en klant zijn te vinden), dan telt hij ook mee, met de
 * goede titel als voorstel.
 */
export function leesTitel(titel: string, trainers: readonly Trainer[], klanten: readonly AppKlant[] = []): TitelUitkomst {
  const delen = titel.split('|').map((d) => d.trim())
  if (delen.length === 4 && delen.every(Boolean) && isKop(delen[0])) {
    const ptId = vindTrainer(delen[3], trainers)
    if (ptId) {
      return { ok: true, soort: soortVan(delen[0], titel), klant: delen[1], locatie: delen[2], ptId, vrij: false, voorstel: delen.join(' | ') }
    }
  }
  const vrij = vulAanUitApp(leesVrij(titel, trainers), trainers, klanten)
  const kop = kopVoor(titel, vrij.klant)
  const voorstel = vrij.klant ? vasteVorm(kop, vrij.klant, vrij.locatie, vrij.pt ? voornaamVan(vrij.pt) : '') : null
  if (vrij.pt && vrij.klant) {
    return { ok: true, soort: soortVan(kop, titel), klant: vrij.klant, locatie: vrij.locatie, ptId: vrij.pt.id, vrij: true, voorstel: voorstel ?? titel }
  }
  const vierDelen = delen.length === 4 && delen.every(Boolean)
  return { ok: false, reden: vierDelen ? 'pt_onbekend' : 'vorm', vermoedelijkPtId: raadTrainer(titel, trainers), voorstel }
}

function voornaamVan(t: Trainer): string {
  return t.naam.trim().split(/\s+/)[0] ?? t.naam
}

// ─── Overzicht ───────────────────────────────────────────────────────────────

function opTijd<T extends { datum: string; van: string | null }>(a: T, b: T): number {
  return a.datum.localeCompare(b.datum) || (a.van ?? '').localeCompare(b.van ?? '')
}

/** De uren per PT'er in de periode, plus wat (nog) niet te plaatsen is. */
export function urenOverzicht(
  regels: readonly AgendaRegel[],
  trainers: readonly Trainer[],
  periode: Periode,
  klanten: readonly AppKlant[] = [],
): UrenOverzicht {
  const perPt = new Map<string, UrenVanPt>(
    trainers.map((t) => [t.id, { ptId: t.id, naam: t.naam, afspraken: [], ptMinuten: 0, fotoshootMinuten: 0, teVerbeteren: [] }]),
  )
  const onbekend: FouteAfspraak[] = []

  for (const r of regels) {
    if (r.datum < periode.van || r.datum > periode.tot) continue
    const titel = r.titel.trim()
    if (!titel) continue
    const uit = leesTitel(titel, trainers, klanten)
    const fout = (reden: FoutReden, ptId: string | null, voorstel: string | null) => {
      const f: FouteAfspraak = { id: r.id, datum: r.datum, van: r.van, tot: r.tot, titel, reden, voorstel }
      const pt = ptId ? perPt.get(ptId) : undefined
      if (pt) pt.teVerbeteren.push(f)
      else onbekend.push(f)
    }
    if (!uit.ok) {
      fout(uit.reden, uit.vermoedelijkPtId, uit.voorstel)
      continue
    }
    if (r.van === null || r.tot === null || r.minuten <= 0) {
      fout('geen_tijd', uit.ptId, null)
      continue
    }
    const pt = perPt.get(uit.ptId)
    if (!pt) continue
    pt.afspraken.push({ id: r.id, datum: r.datum, van: r.van, tot: r.tot, minuten: r.minuten, klant: uit.klant, locatie: uit.locatie, soort: uit.soort, voorstel: uit.vrij ? uit.voorstel : null })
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

// ─── Uren doorgeven: binnen of buiten dienst ────────────────────────────────

export type Dienst = 'binnen' | 'buiten'

export function isDienst(v: unknown): v is Dienst {
  return v === 'binnen' || v === 'buiten'
}

export interface DienstTotalen {
  binnenMinuten: number
  buitenMinuten: number
  /** PT-afspraken waarvan nog niet gekozen is of ze binnen of buiten dienst waren. */
  openMinuten: number
  openAantal: number
}

/** Alleen PT-sessies krijgen binnen of buiten (intake, fotoshoot en dergelijke niet). */
export function doorTeGeven(pt: Pick<UrenVanPt, 'afspraken'>): UrenAfspraak[] {
  return pt.afspraken.filter((a) => a.soort === 'pt')
}

/** De totalen binnen en buiten dienst; een keuze voor een afspraak die er niet meer is telt niet. */
export function dienstTotalen(pt: Pick<UrenVanPt, 'afspraken'>, keuzes: ReadonlyMap<string, Dienst>): DienstTotalen {
  const t: DienstTotalen = { binnenMinuten: 0, buitenMinuten: 0, openMinuten: 0, openAantal: 0 }
  for (const a of doorTeGeven(pt)) {
    const k = keuzes.get(a.id)
    if (k === 'binnen') t.binnenMinuten += a.minuten
    else if (k === 'buiten') t.buitenMinuten += a.minuten
    else {
      t.openMinuten += a.minuten
      t.openAantal += 1
    }
  }
  return t
}
