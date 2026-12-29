// ─── Personeelsapp: het rooster per laag (PUUR) ─────────────────────────────
// De diensten komen uit het personeelsrooster van AI Your Gym (club_diensten,
// sportschool Fit Factory). Hier alleen kiezen wat een laag ziet en de week
// samenvatten; plannen en wijzigen blijven bij de regels van Club.

import { plusDagen, tijdNaarMinuten } from '@/lib/club/rooster/tijd'
import type { Kleur } from '@/lib/club/personeel/typen'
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

/**
 * Wat deze laag van het rooster ziet. Regio: alles of een vestiging.
 * Clubmanager: een vestiging (zonder keuze niets). Trainer: alleen de eigen
 * diensten plus de open diensten van de vestigingen waar hij werkt.
 * Clubcomputer: een vestiging, alleen vandaag en morgen.
 */
export function zichtbaar(diensten: readonly WeekDienst[], k: Kijker): WeekDienst[] {
  switch (k.laag) {
    case 'regio':
      return k.vestiging ? diensten.filter((d) => d.vestiging === k.vestiging) : [...diensten]
    case 'clubmanager':
      return k.vestiging ? diensten.filter((d) => d.vestiging === k.vestiging) : []
    case 'trainer': {
      if (!k.medewerkerId) return []
      const eigen = diensten.filter((d) => d.medewerkerId === k.medewerkerId)
      const waar = new Set(eigen.map((d) => d.vestiging))
      return diensten.filter((d) => d.medewerkerId === k.medewerkerId || (isOpen(d) && waar.has(d.vestiging)))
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

/** Notities volgen dezelfde regels als de diensten: de trainer ziet die van de vestigingen waar hij werkt. */
export function zichtbareNotities(notities: readonly DagNotitie[], k: Kijker, zicht: readonly WeekDienst[]): DagNotitie[] {
  switch (k.laag) {
    case 'regio':
    case 'clubmanager':
      return k.vestiging ? notities.filter((n) => n.vestiging === k.vestiging) : k.laag === 'regio' ? [...notities] : []
    case 'trainer': {
      const waar = new Set(zicht.filter((d) => d.medewerkerId === k.medewerkerId).map((d) => d.vestiging))
      return notities.filter((n) => waar.has(n.vestiging) && (n.medewerkerId === null || n.medewerkerId === k.medewerkerId))
    }
    case 'clubcomputer': {
      const morgen = plusDagen(k.vandaag, 1)
      return k.vestiging ? notities.filter((n) => n.vestiging === k.vestiging && (n.datum === k.vandaag || n.datum === morgen)) : []
    }
  }
}
