// ─── Personeelsapp: invoer controleren (PUUR) ───────────────────────────────
// Alles wat via de API binnenkomt gaat eerst hierdoorheen. Een functie per
// soort invoer; ze geven de schone waarde of een Nederlandse foutzin.

import { isDatum, normaliseerTijd, tijdNaarMinuten } from '@/lib/personeel/tijd'
import { KLEUREN, type Kleur } from '@/lib/personeel/kleuren'
import { isVestiging, type Vestiging } from './vestigingen'

export type Uitkomst<T> = { ok: true; waarde: T } | { ok: false; fout: string }

const goed = <T,>(waarde: T): Uitkomst<T> => ({ ok: true, waarde })
const fout = (f: string): Uitkomst<never> => ({ ok: false, fout: f })

type Rij = Record<string, unknown>

export function alsObject(v: unknown): Rij | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Rij) : null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isId(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v)
}

/** Getrimde tekst tot `max` tekens; leeg = null. Te lang = undefined (fout). */
function tekst(v: unknown, max: number): string | null | undefined {
  if (v === undefined || v === null) return null
  if (typeof v !== 'string') return undefined
  const t = v.trim()
  if (t === '') return null
  return t.length <= max ? t : undefined
}

// ── Diensten ────────────────────────────────────────────────────────────────

export interface DienstInvoer {
  vestiging: Vestiging
  datum: string
  begin: string
  eind: string
  medewerkerId: string | null
  notitie: string | null
}

export function leesDienst(v: unknown): Uitkomst<DienstInvoer> {
  const r = alsObject(v)
  if (!r) return fout('Ongeldige invoer.')
  if (!isVestiging(r.vestiging)) return fout('Kies een vestiging.')
  if (!isDatum(r.datum)) return fout('Kies een datum.')
  const begin = normaliseerTijd(r.begin)
  const eind = normaliseerTijd(r.eind)
  if (!begin || !eind) return fout('Vul een begin- en eindtijd in.')
  if (tijdNaarMinuten(eind) <= tijdNaarMinuten(begin)) return fout('De eindtijd moet na de begintijd liggen.')
  if (tijdNaarMinuten(eind) - tijdNaarMinuten(begin) > 14 * 60) return fout('Een dienst duurt hooguit 14 uur.')
  const mw = r.medewerkerId === null || r.medewerkerId === '' || r.medewerkerId === undefined ? null : r.medewerkerId
  if (mw !== null && !isId(mw)) return fout('Onbekende medewerker.')
  const notitie = tekst(r.notitie, 300)
  if (notitie === undefined) return fout('De notitie is te lang (hooguit 300 tekens).')
  return goed({ vestiging: r.vestiging, datum: r.datum, begin, eind, medewerkerId: mw, notitie })
}

export interface NotitieInvoer {
  vestiging: Vestiging
  datum: string
  van: string | null
  tot: string | null
  soort: 'mededeling' | 'geen_afspraken'
  tekst: string
}

export function leesNotitie(v: unknown): Uitkomst<NotitieInvoer> {
  const r = alsObject(v)
  if (!r) return fout('Ongeldige invoer.')
  if (!isVestiging(r.vestiging)) return fout('Kies een vestiging.')
  if (!isDatum(r.datum)) return fout('Kies een datum.')
  const soort = r.soort === 'geen_afspraken' ? 'geen_afspraken' : 'mededeling'
  const van = r.van ? normaliseerTijd(r.van) : null
  const tot = r.tot ? normaliseerTijd(r.tot) : null
  if ((r.van && !van) || (r.tot && !tot)) return fout('Ongeldige tijd.')
  if ((van === null) !== (tot === null)) return fout('Vul van en tot allebei in, of allebei niet (hele dag).')
  if (van && tot && tijdNaarMinuten(tot) <= tijdNaarMinuten(van)) return fout('Tot moet na van liggen.')
  const t = tekst(r.tekst, 200) ?? (soort === 'geen_afspraken' ? 'Geen afspraken' : null)
  if (!t) return fout('Schrijf de mededeling.')
  return goed({ vestiging: r.vestiging, datum: r.datum, van, tot, soort, tekst: t })
}

// ── Uren ────────────────────────────────────────────────────────────────────

export interface UrenInvoer {
  begin: string
  eind: string
  pauzeMin: number
  opmerking: string | null
}

export function leesUren(v: unknown): Uitkomst<UrenInvoer> {
  const r = alsObject(v)
  if (!r) return fout('Ongeldige invoer.')
  const begin = normaliseerTijd(r.begin)
  const eind = normaliseerTijd(r.eind)
  if (!begin || !eind) return fout('Vul de gewerkte begin- en eindtijd in.')
  if (tijdNaarMinuten(eind) <= tijdNaarMinuten(begin)) return fout('De eindtijd moet na de begintijd liggen.')
  const pauze = r.pauzeMin === undefined || r.pauzeMin === '' ? 0 : Number(r.pauzeMin)
  if (!Number.isInteger(pauze) || pauze < 0 || pauze > 240) return fout('Pauze is 0 tot 240 minuten.')
  if (pauze >= tijdNaarMinuten(eind) - tijdNaarMinuten(begin)) return fout('De pauze is langer dan de dienst.')
  const opmerking = tekst(r.opmerking, 300)
  if (opmerking === undefined) return fout('De opmerking is te lang (hooguit 300 tekens).')
  return goed({ begin, eind, pauzeMin: pauze, opmerking })
}

// ── Afwezigheid ─────────────────────────────────────────────────────────────

export interface AfwezigInvoer {
  medewerkerId: string
  soort: 'ziek' | 'verlof'
  van: string
  tot: string | null
  opmerking: string | null
}

export function leesAfwezig(v: unknown): Uitkomst<AfwezigInvoer> {
  const r = alsObject(v)
  if (!r) return fout('Ongeldige invoer.')
  if (!isId(r.medewerkerId)) return fout('Kies een medewerker.')
  if (r.soort !== 'ziek' && r.soort !== 'verlof') return fout('Kies ziek of verlof.')
  if (!isDatum(r.van)) return fout('Kies de eerste dag.')
  const tot = r.tot === undefined || r.tot === null || r.tot === '' ? null : r.tot
  if (tot !== null && !isDatum(tot)) return fout('Ongeldige einddatum.')
  if (r.soort === 'verlof' && tot === null) return fout('Kies ook de laatste verlofdag.')
  if (tot !== null && tot < r.van) return fout('De laatste dag ligt voor de eerste.')
  const opmerking = tekst(r.opmerking, 300)
  if (opmerking === undefined) return fout('De opmerking is te lang (hooguit 300 tekens).')
  return goed({ medewerkerId: r.medewerkerId, soort: r.soort, van: r.van, tot, opmerking })
}

// ── Team ────────────────────────────────────────────────────────────────────

export const MEDEWERKER_LAGEN = ['eigenaar', 'clubmanager', 'trainer', 'pt'] as const
export type MedewerkerLaag = (typeof MEDEWERKER_LAGEN)[number]
export const MEDEWERKER_LAAG_LABEL: Record<MedewerkerLaag, string> = {
  eigenaar: 'Eigenaar',
  clubmanager: 'Clubmanager',
  trainer: 'Trainer',
  pt: 'Personal trainer',
}

export interface MedewerkerInvoer {
  naam: string
  email: string | null
  telefoon: string | null
  laag: MedewerkerLaag
  vestigingen: Vestiging[]
  kleur: Kleur
  contracturen: number | null
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function leesMedewerker(v: unknown): Uitkomst<MedewerkerInvoer> {
  const r = alsObject(v)
  if (!r) return fout('Ongeldige invoer.')
  const naam = tekst(r.naam, 80)
  if (!naam) return fout('Vul een naam in (hooguit 80 tekens).')
  const email = tekst(r.email, 120)
  if (email === undefined || (email !== null && !EMAIL.test(email))) return fout('Dit e-mailadres klopt niet.')
  const telefoon = tekst(r.telefoon, 30)
  if (telefoon === undefined || (telefoon !== null && !/^[+\d][\d\s-]{5,}$/.test(telefoon))) return fout('Dit telefoonnummer klopt niet.')
  if (typeof r.laag !== 'string' || !(MEDEWERKER_LAGEN as readonly string[]).includes(r.laag)) return fout('Kies een functie.')
  const vest = Array.isArray(r.vestigingen) ? r.vestigingen.filter(isVestiging) : []
  if (vest.length === 0 && r.laag !== 'eigenaar') return fout('Kies minstens een vestiging.')
  const kleur = (KLEUREN as readonly string[]).includes(String(r.kleur)) ? (r.kleur as Kleur) : 'zand'
  const uren = r.contracturen === undefined || r.contracturen === null || r.contracturen === '' ? null : Number(r.contracturen)
  if (uren !== null && (!Number.isFinite(uren) || uren < 0 || uren > 60)) return fout('Contracturen zijn 0 tot 60 per week.')
  return goed({ naam, email: email?.toLowerCase() ?? null, telefoon, laag: r.laag as MedewerkerLaag, vestigingen: [...new Set(vest)], kleur, contracturen: uren })
}

// ── Taken ───────────────────────────────────────────────────────────────────

export const TAAK_SOORTEN = ['dagelijks', 'afsluiten', 'poets'] as const
export type TaakSoort = (typeof TAAK_SOORTEN)[number]
export const TAAK_SOORT_LABEL: Record<TaakSoort, string> = { dagelijks: 'Dagelijks', afsluiten: 'Afsluitronde', poets: 'Poetsrooster' }

/** Wanneer op de dag; ook de volgorde op het scherm. */
export const MOMENTEN = ['ochtend', 'vrij', 'middag', 'afsluiten'] as const
export type Moment = (typeof MOMENTEN)[number]
export const MOMENT_LABEL: Record<Moment, string> = { ochtend: 'Ochtend', vrij: 'Gedurende de dag', middag: 'Middag', afsluiten: 'Afsluiten' }

export interface TaakInvoer {
  vestiging: Vestiging
  titel: string
  uitleg: string | null
  soort: TaakSoort
  dagen: number[]
  minPerWeek: number | null
  /** Geen vaste dagen: alleen als het nodig is (zoals in de takenlijsten van Budel). */
  indienNodig: boolean
  moment: Moment
}

export function leesTaak(v: unknown): Uitkomst<TaakInvoer> {
  const r = alsObject(v)
  if (!r) return fout('Ongeldige invoer.')
  if (!isVestiging(r.vestiging)) return fout('Kies een vestiging.')
  const titel = tekst(r.titel, 120)
  if (!titel) return fout('Vul de taak in (hooguit 120 tekens).')
  const uitleg = tekst(r.uitleg, 500)
  if (uitleg === undefined) return fout('De uitleg is te lang (hooguit 500 tekens).')
  const soort = (TAAK_SOORTEN as readonly string[]).includes(String(r.soort)) ? (r.soort as TaakSoort) : 'dagelijks'
  const moment: Moment = (MOMENTEN as readonly string[]).includes(String(r.moment)) ? (r.moment as Moment) : soort === 'afsluiten' ? 'afsluiten' : 'vrij'
  if (r.indienNodig === true) return goed({ vestiging: r.vestiging, titel, uitleg, soort, dagen: [], minPerWeek: null, indienNodig: true, moment })
  const dagen = Array.isArray(r.dagen) ? [...new Set(r.dagen.map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort() : []
  const min = r.minPerWeek === undefined || r.minPerWeek === null || r.minPerWeek === '' ? null : Number(r.minPerWeek)
  if (min !== null && (!Number.isInteger(min) || min < 1 || min > 7)) return fout('Minimum per week is 1 tot 7.')
  if (min === null && dagen.length === 0) return fout('Kies de dagen, een minimum per week of indien nodig.')
  return goed({ vestiging: r.vestiging, titel, uitleg, soort, dagen: min !== null ? [1, 2, 3, 4, 5, 6, 7] : dagen, minPerWeek: min, indienNodig: false, moment })
}

// ── Protocollen ─────────────────────────────────────────────────────────────

export interface ProtocolInvoer {
  hoofdstuk: string
  titel: string
  inhoud: string
  belangrijk: boolean
  gepubliceerd: boolean
}

export function leesProtocol(v: unknown, hoofdstukken: readonly string[]): Uitkomst<ProtocolInvoer> {
  const r = alsObject(v)
  if (!r) return fout('Ongeldige invoer.')
  if (typeof r.hoofdstuk !== 'string' || !hoofdstukken.includes(r.hoofdstuk)) return fout('Kies een hoofdstuk.')
  const titel = tekst(r.titel, 140)
  if (!titel) return fout('Vul een titel in (hooguit 140 tekens).')
  const inhoud = typeof r.inhoud === 'string' ? r.inhoud.trim() : ''
  if (inhoud.length > 20000) return fout('Het protocol is te lang.')
  if (r.gepubliceerd === true && inhoud === '') return fout('Een leeg protocol kan niet gepubliceerd worden.')
  return goed({ hoofdstuk: r.hoofdstuk, titel, inhoud, belangrijk: r.belangrijk === true, gepubliceerd: r.gepubliceerd === true })
}

// ── Leads ───────────────────────────────────────────────────────────────────

export const LEAD_STATUSSEN = ['nieuw', 'gebeld', 'afspraak', 'proefles', 'lid', 'geen_interesse'] as const
export type LeadStatus = (typeof LEAD_STATUSSEN)[number]
export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  nieuw: 'Nieuw',
  gebeld: 'Gebeld',
  afspraak: 'Rondleiding gepland',
  proefles: 'Proefles',
  lid: 'Lid geworden',
  geen_interesse: 'Geen interesse',
}

export interface LeadInvoer {
  vestiging: Vestiging
  naam: string
  telefoon: string | null
  email: string | null
  bron: string | null
  status: LeadStatus
  opvolgenOp: string | null
  notitie: string | null
}

export function leesLead(v: unknown): Uitkomst<LeadInvoer> {
  const r = alsObject(v)
  if (!r) return fout('Ongeldige invoer.')
  if (!isVestiging(r.vestiging)) return fout('Kies een vestiging.')
  const naam = tekst(r.naam, 80)
  if (!naam) return fout('Vul een naam in.')
  const telefoon = tekst(r.telefoon, 30)
  const email = tekst(r.email, 120)
  if (telefoon === undefined || email === undefined || (email !== null && !EMAIL.test(email))) return fout('Controleer telefoon en e-mail.')
  if (!telefoon && !email) return fout('Vul een telefoonnummer of e-mailadres in.')
  const bron = tekst(r.bron, 60)
  const status = (LEAD_STATUSSEN as readonly string[]).includes(String(r.status)) ? (r.status as LeadStatus) : 'nieuw'
  const op = r.opvolgenOp === undefined || r.opvolgenOp === null || r.opvolgenOp === '' ? null : r.opvolgenOp
  if (op !== null && !isDatum(op)) return fout('Ongeldige opvolgdatum.')
  const notitie = tekst(r.notitie, 1000)
  if (bron === undefined || notitie === undefined) return fout('Een van de velden is te lang.')
  return goed({ vestiging: r.vestiging, naam, telefoon, email: email?.toLowerCase() ?? null, bron, status, opvolgenOp: op, notitie })
}
