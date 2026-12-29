// ─── Personeelsapp: inrichten, de eigen intake (PUUR) ───────────────────────
// Opdracht Kane 29-12-2026: Fit Factory richt de personeelsapp in met een eigen
// intake (zelfde stappen als de startwizard van AI Your Gym, zonder die code):
// vestigingen, team en taken. Een stap telt pas als af als de inhoud er echt
// staat; de regels staan hier, getest.

import { normaliseerTijd, tijdNaarMinuten } from './tijd'
import { VESTIGINGEN, VESTIGING_LABEL, isVestiging, type Vestiging } from './vestigingen'
import { alsObject, type Uitkomst } from './invoer'

export const STAPPEN = ['vestigingen', 'team', 'taken'] as const
export type Stap = (typeof STAPPEN)[number]

export const STAP_INFO: Record<Stap, { titel: string; uitleg: string }> = {
  vestigingen: { titel: 'Vestigingen', uitleg: 'Adres, telefoon, e-mail, openingstijden en bemande uren. Klopt het, dan bevestig je de vestiging.' },
  team: { titel: 'Team', uitleg: 'Iedereen die werkt, met functie en vestiging. Elke vestiging heeft minstens een medewerker nodig.' },
  taken: { titel: 'Taken', uitleg: 'Dagelijkse taken, de afsluitronde en het poetsrooster per vestiging.' },
}

export function leesStap(v: unknown): Stap {
  const w = Array.isArray(v) ? v[0] : v
  return (STAPPEN as readonly string[]).includes(String(w)) ? (w as Stap) : 'vestigingen'
}

/** 1 = maandag ... 7 = zondag, zoals in de database. */
export const DAGEN = [1, 2, 3, 4, 5, 6, 7] as const
export const DAG_LABEL: Record<number, string> = { 1: 'Maandag', 2: 'Dinsdag', 3: 'Woensdag', 4: 'Donderdag', 5: 'Vrijdag', 6: 'Zaterdag', 7: 'Zondag' }

/** Per dag open en dicht; een dag zonder tijden is dicht. */
export type Week = Partial<Record<number, [string, string]>>

export interface VestigingGegevens {
  vestiging: Vestiging
  adres: string | null
  telefoon: string | null
  email: string | null
  openingstijden: Week
  bemand: Week
  gecontroleerdOp: string | null
}

/** Een week uit de database of de invoer; foute dagen vallen weg. */
export function leesWeek(v: unknown): Week {
  const r = alsObject(v)
  const uit: Week = {}
  if (!r) return uit
  for (const d of DAGEN) {
    const dag = r[String(d)]
    if (!Array.isArray(dag) || dag.length !== 2) continue
    const open = normaliseerTijd(dag[0])
    const dicht = normaliseerTijd(dag[1])
    if (open && dicht && tijdNaarMinuten(dicht) > tijdNaarMinuten(open)) uit[d] = [open, dicht]
  }
  return uit
}

export function openDagen(w: Week): number {
  return DAGEN.filter((d) => w[d]).length
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function tekst(v: unknown, max: number): string | null | undefined {
  if (v === undefined || v === null) return null
  if (typeof v !== 'string') return undefined
  const t = v.trim()
  if (t === '') return null
  return t.length <= max ? t : undefined
}

/** Strenge versie voor de invoer: een dag met maar een tijd, of dicht voor open, is een fout. */
function leesWeekStreng(v: unknown, naam: string): Uitkomst<Week> {
  const r = alsObject(v) ?? {}
  const uit: Week = {}
  for (const d of DAGEN) {
    const dag = r[String(d)]
    if (dag === undefined || dag === null) continue
    if (!Array.isArray(dag) || dag.length !== 2) return { ok: false, fout: `${naam}: ${DAG_LABEL[d].toLowerCase()} klopt niet.` }
    const leeg = (x: unknown) => x === null || x === undefined || x === ''
    if (leeg(dag[0]) && leeg(dag[1])) continue
    const open = normaliseerTijd(dag[0])
    const dicht = normaliseerTijd(dag[1])
    if (!open || !dicht) return { ok: false, fout: `${naam}: vul op ${DAG_LABEL[d].toLowerCase()} beide tijden in, of geen.` }
    if (tijdNaarMinuten(dicht) <= tijdNaarMinuten(open)) return { ok: false, fout: `${naam}: op ${DAG_LABEL[d].toLowerCase()} moet de eindtijd na de begintijd liggen.` }
    uit[d] = [open, dicht]
  }
  return { ok: true, waarde: uit }
}

export interface VestigingInvoer {
  vestiging: Vestiging
  adres: string | null
  telefoon: string | null
  email: string | null
  openingstijden: Week
  bemand: Week
  bevestigen: boolean
}

export function leesVestigingInvoer(v: unknown): Uitkomst<VestigingInvoer> {
  const r = alsObject(v)
  if (!r || !isVestiging(r.vestiging)) return { ok: false, fout: 'Kies een vestiging.' }
  const adres = tekst(r.adres, 160)
  if (adres === undefined) return { ok: false, fout: 'Het adres is te lang (hooguit 160 tekens).' }
  const telefoon = tekst(r.telefoon, 30)
  if (telefoon === undefined || (telefoon !== null && !/^[+\d][\d\s-]{5,}$/.test(telefoon))) return { ok: false, fout: 'Dit telefoonnummer klopt niet.' }
  const email = tekst(r.email, 120)
  if (email === undefined || (email !== null && !EMAIL.test(email))) return { ok: false, fout: 'Dit e-mailadres klopt niet.' }
  const open = leesWeekStreng(r.openingstijden, 'Openingstijden')
  if (!open.ok) return open
  const bemand = leesWeekStreng(r.bemand, 'Bemande uren')
  if (!bemand.ok) return bemand
  for (const d of DAGEN) {
    const b = bemand.waarde[d]
    const o = open.waarde[d]
    if (b && (!o || tijdNaarMinuten(b[0]) < tijdNaarMinuten(o[0]) || tijdNaarMinuten(b[1]) > tijdNaarMinuten(o[1]))) {
      return { ok: false, fout: `Bemande uren op ${DAG_LABEL[d].toLowerCase()} vallen buiten de openingstijden.` }
    }
  }
  const invoer: VestigingInvoer = {
    vestiging: r.vestiging, adres, telefoon, email: email?.toLowerCase() ?? null,
    openingstijden: open.waarde, bemand: bemand.waarde, bevestigen: r.bevestigen === true,
  }
  if (invoer.bevestigen) {
    const mist = vestigingMist({ ...invoer, gecontroleerdOp: null })
    if (mist.length > 0) return { ok: false, fout: `Nog niet compleet: ${mist.join(', ')}.` }
  }
  return { ok: true, waarde: invoer }
}

/** Wat een vestiging nog mist om te bevestigen (adres en minstens een open dag). */
export function vestigingMist(v: Omit<VestigingGegevens, 'gecontroleerdOp'> & { gecontroleerdOp: string | null }): string[] {
  const mist: string[] = []
  if (!v.adres) mist.push('adres')
  if (openDagen(v.openingstijden) === 0) mist.push('openingstijden')
  return mist
}

export interface TeamLid {
  laag: string
  vestigingen: string[]
}

export interface StapStand {
  af: boolean
  /** Korte stand, zoals "6 van 8 bevestigd". */
  stand: string
  /** Per vestiging wat nog open staat (leeg = niets). */
  open: Partial<Record<Vestiging, string>>
}

export type InrichtStand = Record<Stap, StapStand>

/** De stand van de hele intake uit wat er echt staat. */
export function inrichtStand(vestigingen: readonly VestigingGegevens[], team: readonly TeamLid[], takenPerVestiging: Partial<Record<Vestiging, number>>): InrichtStand {
  const perV = new Map(vestigingen.map((v) => [v.vestiging, v]))
  const vOpen: Partial<Record<Vestiging, string>> = {}
  const tOpen: Partial<Record<Vestiging, string>> = {}
  const kOpen: Partial<Record<Vestiging, string>> = {}
  for (const v of VESTIGINGEN) {
    const g = perV.get(v)
    if (!g) vOpen[v] = 'nog niets ingevuld'
    else if (!g.gecontroleerdOp) vOpen[v] = vestigingMist(g).length > 0 ? `mist ${vestigingMist(g).join(' en ')}` : 'nog bevestigen'
    const mensen = team.filter((m) => m.vestigingen.includes(v))
    if (mensen.length === 0) tOpen[v] = 'nog niemand'
    if ((takenPerVestiging[v] ?? 0) === 0) kOpen[v] = 'nog geen taken'
  }
  const telAf = (open: Partial<Record<Vestiging, string>>) => VESTIGINGEN.length - Object.keys(open).length
  return {
    vestigingen: { af: telAf(vOpen) === VESTIGINGEN.length, stand: `${telAf(vOpen)} van ${VESTIGINGEN.length} bevestigd`, open: vOpen },
    team: { af: telAf(tOpen) === VESTIGINGEN.length, stand: `${team.length} ${team.length === 1 ? 'medewerker' : 'medewerkers'}, ${telAf(tOpen)} van ${VESTIGINGEN.length} vestigingen bezet`, open: tOpen },
    taken: { af: telAf(kOpen) === VESTIGINGEN.length, stand: `${telAf(kOpen)} van ${VESTIGINGEN.length} vestigingen met taken`, open: kOpen },
  }
}

/** Zonder clubmanager: de vestigingen waar (nog) geen clubmanager staat, als hint. */
export function zonderClubmanager(team: readonly TeamLid[]): Vestiging[] {
  return VESTIGINGEN.filter((v) => !team.some((m) => m.laag === 'clubmanager' && m.vestigingen.includes(v)))
}

export function vestigingenLijst(vs: readonly Vestiging[]): string {
  const namen = vs.map((v) => VESTIGING_LABEL[v])
  return namen.length <= 1 ? (namen[0] ?? '') : `${namen.slice(0, -1).join(', ')} en ${namen[namen.length - 1]}`
}
