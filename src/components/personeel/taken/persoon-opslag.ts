import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { naamVerlopen } from '@/lib/personeel/taken'

// Wie er afvinkt, onthouden op dit apparaat en per vestiging. De pc in de club
// gaat van hand tot hand: na 10 minuten zonder gebruik is de naam weg, zodat
// niemand per ongeluk afvinkt als een collega.

export interface Persoon {
  naam: string
  medewerkerId: string | null
}

const GEBEURTENIS = 'pa-taken-persoon'
const KIJK_MS = 15_000
const sleutel = (v: string) => `pa-taken-persoon:${v}`
/** Zonder opslag in de browser (een privevenster) geldt de keuze zolang de pagina openstaat. */
const geheugen = new Map<string, string>()

/** De opgeslagen keuze, of null als die er niet is of te oud is. */
export function geldigeKeuze(ruw: string | null, nu: number): Persoon | null {
  if (!ruw) return null
  try {
    const v: unknown = JSON.parse(ruw)
    if (typeof v !== 'object' || v === null || !('naam' in v) || typeof v.naam !== 'string' || !v.naam.trim()) return null
    if (naamVerlopen('op' in v && typeof v.op === 'number' ? v.op : null, nu)) return null
    return { naam: v.naam.trim().slice(0, 60), medewerkerId: 'medewerkerId' in v && typeof v.medewerkerId === 'string' ? v.medewerkerId : null }
  } catch {
    return null
  }
}

function lees(v: string): string | null {
  let ruw = geheugen.get(v) ?? null
  try {
    ruw = window.localStorage.getItem(sleutel(v)) ?? ruw
  } catch {
    // Geen opslag: het geheugen van de pagina.
  }
  const p = geldigeKeuze(ruw, Date.now())
  return p ? JSON.stringify(p) : null
}

function bewaar(v: string, p: Persoon | null) {
  geheugen.delete(v)
  const ruw = p ? JSON.stringify({ ...p, op: Date.now() }) : null
  try {
    if (ruw) window.localStorage.setItem(sleutel(v), ruw)
    else window.localStorage.removeItem(sleutel(v))
  } catch {
    if (ruw) geheugen.set(v, ruw)
  }
  window.dispatchEvent(new Event(GEBEURTENIS))
}

function abonneer(melding: () => void): () => void {
  window.addEventListener('storage', melding)
  window.addEventListener(GEBEURTENIS, melding)
  return () => {
    window.removeEventListener('storage', melding)
    window.removeEventListener(GEBEURTENIS, melding)
  }
}

/** Opnieuw kiezen met dezelfde persoon telt als gebruik en begint de 10 minuten opnieuw. */
export function usePersoon(vestiging: string): [Persoon | null, (p: Persoon | null) => void] {
  const ruw = useSyncExternalStore(abonneer, () => lees(vestiging), () => null)
  const persoon = useMemo(() => (ruw ? (JSON.parse(ruw) as Persoon) : null), [ruw])
  const kies = useCallback((p: Persoon | null) => bewaar(vestiging, p), [vestiging])
  useEffect(() => {
    const klok = window.setInterval(() => window.dispatchEvent(new Event(GEBEURTENIS)), KIJK_MS)
    return () => window.clearInterval(klok)
  }, [])
  return [persoon, kies]
}
