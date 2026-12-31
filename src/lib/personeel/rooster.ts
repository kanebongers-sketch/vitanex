// ─── Personeelsapp: het rooster per laag (PUUR) ─────────────────────────────
// De diensten komen uit het personeelsrooster van AI Your Gym (club_diensten,
// sportschool Fit Factory). Hier alleen kiezen wat een laag ziet en de week
// samenvatten; plannen en wijzigen blijven bij de regels van Club.

import { plusDagen, tijdNaarMinuten } from '@/lib/personeel/tijd'
import type { Kleur } from '@/lib/personeel/kleuren'
import type { Laag } from './lagen'
import type { Vestiging } from './vestigingen'

export interface RoosterMedewerker {
  id: string
  naam: string
  kleur: Kleur
  demo: boolean
}

export interface WeekDienst {
  id: string
  vestiging: Vestiging
  datum: string
  begin: string
  eind: string
  medewerkerId: string | null
  status: 'gepland' | 'geruild' | 'ziek'
  uursoort: 'werk' | 'ziek' | 'verlof'
  notitie: string | null
  demo: boolean
}

export interface Kijker {
  laag: Laag
  /** Gekozen vestiging; null = alle (alleen regio). */
  vestiging: Vestiging | null
  /** Trainer: wie "jij" bent. */
  medewerkerId: string | null
  /** Trainer: de clubs waar die werkt (uit het team, niet uit de diensten). */
  clubs?: readonly Vestiging[]
  vandaag: string
}

/** Een open dienst: nog niemand ingepland. */
export function isOpen(d: Pick<WeekDienst, 'medewerkerId'>): boolean {
  return d.medewerkerId === null
}

/** Ziek of verlof: telt niet als bezetting. */
export function isAfwezig(d: Pick<WeekDienst, 'status' | 'uursoort'>): boolean {
  return d.status === 'ziek' || d.uursoort !== 'werk'
}

export function duurMin(d: Pick<WeekDienst, 'begin' | 'eind'>): number {
  return Math.max(0, tijdNaarMinuten(d.eind) - tijdNaarMinuten(d.begin))
}

/** Overlappen twee tijdvakken op dezelfde dag? Aansluitend (12:00 en 12:00) is geen overlap. */
export function overlapt(a: { begin: string; eind: string }, b: { begin: string; eind: string }): boolean {
  return tijdNaarMinuten(a.begin) < tijdNaarMinuten(b.eind) && tijdNaarMinuten(b.begin) < tijdNaarMinuten(a.eind)
}

/**
 * Wat deze laag van het rooster ziet. Regio: alles of een vestiging.
 * Clubmanager: een vestiging (zonder keuze niets). Trainer: het hele
 * rooster van de club die open staat, ook van collega's (opdracht Kane
 * 31-12-2026), plus de eigen en de open diensten van de andere eigen clubs. Dat
 * een collega ziek of met verlof is ziet een trainer nooit: die dienst valt weg,
 * en een opmerking bij de dienst van een collega ook.
 * Clubcomputer: een vestiging, alleen vandaag en morgen.
 */
export function zichtbaar<T extends WeekDienst>(diensten: readonly T[], k: Kijker): T[] {
  switch (k.laag) {
    case 'regio':
      return k.vestiging ? diensten.filter((d) => d.vestiging === k.vestiging) : [...diensten]
    case 'clubmanager':
      return k.vestiging ? diensten.filter((d) => d.vestiging === k.vestiging) : []
    case 'trainer': {
      if (!k.medewerkerId) return []
      const waar = new Set(k.clubs ?? [])
      return diensten.flatMap((d) => {
        if (d.medewerkerId === k.medewerkerId || (isOpen(d) && waar.has(d.vestiging))) return [d]
        const vanCollega = d.vestiging === k.vestiging && waar.has(d.vestiging) && !isAfwezig(d)
        return vanCollega ? [{ ...d, notitie: null }] : []
      })
    }
    case 'clubcomputer': {
      if (!k.vestiging) return []
      const morgen = plusDagen(k.vandaag, 1)
      return diensten.filter((d) => d.vestiging === k.vestiging && (d.datum === k.vandaag || d.datum === morgen))
    }
  }
}

export interface WeekCijfers {
  diensten: number
  open: number
  afwezig: number
  /** Ingeplande werkminuten (zonder open, ziek en verlof). */
  minuten: number
}

export function weekCijfers(diensten: readonly WeekDienst[]): WeekCijfers {
  let open = 0
  let afwezig = 0
  let minuten = 0
  for (const d of diensten) {
    if (isAfwezig(d)) afwezig++
    else if (isOpen(d)) open++
    else minuten += duurMin(d)
  }
  return { diensten: diensten.length, open, afwezig, minuten }
}

/** Per dag de diensten, op begintijd. */
export function perDag(diensten: readonly WeekDienst[], dagen: readonly string[]): Map<string, WeekDienst[]> {
  const uit = new Map(dagen.map((d) => [d, [] as WeekDienst[]]))
  for (const d of diensten) uit.get(d.datum)?.push(d)
  for (const lijst of uit.values()) lijst.sort((a, b) => a.begin.localeCompare(b.begin) || a.eind.localeCompare(b.eind))
  return uit
}

export interface BezettingCel {
  diensten: number
  open: number
}

/** Regio-overzicht: per vestiging per dag het aantal diensten en open diensten. */
export function bezetting(diensten: readonly WeekDienst[], vestigingen: readonly Vestiging[], dagen: readonly string[]): Map<Vestiging, BezettingCel[]> {
  const uit = new Map(vestigingen.map((v) => [v, dagen.map(() => ({ diensten: 0, open: 0 }))]))
  for (const d of diensten) {
    const i = dagen.indexOf(d.datum)
    const rij = uit.get(d.vestiging)
    if (i < 0 || !rij || isAfwezig(d)) continue
    if (isOpen(d)) rij[i].open++
    else rij[i].diensten++
  }
  return uit
}

export interface UrenRegel {
  medewerkerId: string
  minuten: number
  diensten: number
}

/** Ingeplande uren per medewerker, meeste eerst. */
export function urenPerMedewerker(diensten: readonly WeekDienst[]): UrenRegel[] {
  const per = new Map<string, UrenRegel>()
  for (const d of diensten) {
    if (!d.medewerkerId || isAfwezig(d)) continue
    const r = per.get(d.medewerkerId) ?? { medewerkerId: d.medewerkerId, minuten: 0, diensten: 0 }
    r.minuten += duurMin(d)
    r.diensten++
    per.set(d.medewerkerId, r)
  }
  return [...per.values()].sort((a, b) => b.minuten - a.minuten || a.medewerkerId.localeCompare(b.medewerkerId))
}

/** "38" of "37,5" uur. */
export function urenTekst(minuten: number): string {
  const u = Math.round((minuten / 60) * 10) / 10
  return String(u).replace('.', ',')
}

/** Een notitie in het rooster: een mededeling of een blok "Geen afspraken". Zonder tijd = de hele dag. */
export interface DagNotitie {
  id: string
  vestiging: Vestiging
  datum: string
  van: string | null
  tot: string | null
  soort: 'mededeling' | 'geen_afspraken'
  medewerkerId: string | null
  tekst: string
}

/** Notities volgen dezelfde regels als de diensten: een trainer ziet die van de eigen clubs. */
export function zichtbareNotities(notities: readonly DagNotitie[], k: Kijker): DagNotitie[] {
  switch (k.laag) {
    case 'regio':
    case 'clubmanager':
      return k.vestiging ? notities.filter((n) => n.vestiging === k.vestiging) : k.laag === 'regio' ? [...notities] : []
    case 'trainer': {
      const waar = new Set(k.clubs ?? [])
      return notities.filter((n) => waar.has(n.vestiging) && (n.medewerkerId === null || n.medewerkerId === k.medewerkerId))
    }
    case 'clubcomputer': {
      const morgen = plusDagen(k.vandaag, 1)
      return k.vestiging ? notities.filter((n) => n.vestiging === k.vestiging && (n.datum === k.vandaag || n.datum === morgen)) : []
    }
  }
}
