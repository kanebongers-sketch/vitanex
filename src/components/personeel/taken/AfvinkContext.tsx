'use client'

import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { koppen } from '../koppen'
import { afvinkIndex, vakSleutel, type Afvinking } from '@/lib/personeel/taken'

// De staat van een takenpagina, zoals in AI Your Gym: wie er afvinkt (onthouden
// op dit apparaat, per vestiging; de pc in de club gaat van hand tot hand) en
// de vinkjes van de week. Een tik zet het vinkje meteen; lukt opslaan niet,
// dan gaat het terug en komt er een melding.

export interface Persoon {
  naam: string
  medewerkerId: string | null
}

export interface MedewerkerKeuze {
  id: string
  naam: string
}

interface Staat {
  vestiging: string
  vandaag: string
  medewerkers: MedewerkerKeuze[]
  persoon: Persoon | null
  kiesPersoon: (p: Persoon | null) => void
  afvinkingen: Afvinking[]
  vak: (taakId: string, datum: string) => Afvinking | null
  isBezig: (taakId: string, datum: string) => boolean
  wissel: (taakId: string, datum: string, titel: string) => void
  fout: string | null
  meld: (fout: string | null) => void
}

const Ctx = createContext<Staat | null>(null)
export const PERSOON_VELD_ID = 'pa-taken-persoon'
const GEBEURTENIS = 'pa-taken-persoon'

const sleutel = (v: string) => `pa-taken-persoon:${v}`

function lees(v: string): string | null {
  try {
    return window.localStorage.getItem(sleutel(v))
  } catch {
    return null
  }
}

function ontleed(ruw: string | null): Persoon | null {
  if (!ruw) return null
  try {
    const v: unknown = JSON.parse(ruw)
    if (typeof v !== 'object' || v === null || !('naam' in v) || typeof v.naam !== 'string' || !v.naam.trim()) return null
    const id = 'medewerkerId' in v && typeof v.medewerkerId === 'string' ? v.medewerkerId : null
    return { naam: v.naam.trim().slice(0, 60), medewerkerId: id }
  } catch {
    return null
  }
}

function abonneer(melding: () => void): () => void {
  window.addEventListener('storage', melding)
  window.addEventListener(GEBEURTENIS, melding)
  return () => {
    window.removeEventListener('storage', melding)
    window.removeEventListener(GEBEURTENIS, melding)
  }
}

function usePersoon(vestiging: string): [Persoon | null, (p: Persoon | null) => void] {
  const ruw = useSyncExternalStore(abonneer, () => lees(vestiging), () => null)
  const opgeslagen = useMemo(() => ontleed(ruw), [ruw])
  const [sessie, setSessie] = useState<Persoon | null>(null)
  const zet = useCallback((p: Persoon | null) => {
    setSessie(p)
    try {
      if (p) window.localStorage.setItem(sleutel(vestiging), JSON.stringify(p))
      else window.localStorage.removeItem(sleutel(vestiging))
    } catch {
      // Geen opslag (priverenster): de keuze geldt alleen nu.
    }
    window.dispatchEvent(new Event(GEBEURTENIS))
  }, [vestiging])
  return [sessie ?? opgeslagen, zet]
}

async function post(body: Record<string, unknown>): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; fout: string }> {
  try {
    const r = await fetch('/api/personeel/taken', { method: 'POST', headers: koppen(), body: JSON.stringify(body) })
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>
    return r.ok ? { ok: true, data: j } : { ok: false, fout: typeof j.fout === 'string' ? j.fout : 'Opslaan is niet gelukt.' }
  } catch {
    return { ok: false, fout: 'Geen verbinding. Probeer het opnieuw.' }
  }
}

interface Props {
  vestiging: string
  vandaag: string
  medewerkers: MedewerkerKeuze[]
  begin: Afvinking[]
  children: ReactNode
}

export function AfvinkProvider({ vestiging, vandaag, medewerkers, begin, children }: Props) {
  const [persoon, kiesPersoon] = usePersoon(vestiging)
  const [lijst, setLijst] = useState(begin)
  const [vorigeBegin, setVorigeBegin] = useState(begin)
  const [bezig, setBezig] = useState<ReadonlySet<string>>(() => new Set())
  const [fout, setFout] = useState<string | null>(null)
  if (begin !== vorigeBegin) {
    setVorigeBegin(begin)
    setLijst(begin)
  }
  const index = useMemo(() => afvinkIndex(lijst), [lijst])
  const vak = useCallback((t: string, d: string) => index.get(vakSleutel(t, d)) ?? null, [index])
  const isBezig = useCallback((t: string, d: string) => bezig.has(vakSleutel(t, d)), [bezig])

  const wissel = useCallback((taakId: string, datum: string, titel: string) => {
    const k = vakSleutel(taakId, datum)
    if (bezig.has(k)) return
    const huidig = index.get(k) ?? null
    if (!huidig && !persoon) {
      setFout('Kies eerst wie er afvinkt.')
      document.getElementById(PERSOON_VELD_ID)?.focus()
      return
    }
    setFout(null)
    setBezig((o) => new Set(o).add(k))
    const tijdelijk: Afvinking | null = huidig ? null : { taakId, datum, door: persoon?.naam ?? '?', medewerkerId: persoon?.medewerkerId ?? null, gedaanOp: new Date().toISOString() }
    setLijst((l) => (huidig ? l.filter((a) => vakSleutel(a.taakId, a.datum) !== k) : [...l, tijdelijk as Afvinking]))
    void post(huidig ? { actie: 'afvinken', taakId, datum, gedaan: false } : { actie: 'afvinken', taakId, datum, naam: persoon?.naam, medewerkerId: persoon?.medewerkerId }).then((r) => {
      setBezig((o) => new Set([...o].filter((x) => x !== k)))
      if (r.ok) return
      setLijst((l) => (huidig ? [...l, huidig] : l.filter((a) => vakSleutel(a.taakId, a.datum) !== k)))
      setFout(`${titel}: ${r.fout}`)
    })
  }, [bezig, index, persoon])

  const waarde = useMemo<Staat>(() => ({
    vestiging, vandaag, medewerkers, persoon, kiesPersoon, afvinkingen: lijst, vak, isBezig, wissel, fout, meld: setFout,
  }), [vestiging, vandaag, medewerkers, persoon, kiesPersoon, lijst, vak, isBezig, wissel, fout])
  return <Ctx.Provider value={waarde}>{children}</Ctx.Provider>
}

export function useAfvinken(): Staat {
  const s = useContext(Ctx)
  if (!s) throw new Error('useAfvinken buiten AfvinkProvider')
  return s
}
