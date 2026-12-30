'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { afvinkIndex, vakSleutel, type Afvinking } from '@/lib/personeel/taken'
import { klok } from '@/lib/personeel/taken-weergave'
import { usePersoon, type Persoon } from './persoon-opslag'

// De staat van een takenpagina, zoals in AI Your Gym: wie er afvinkt en de
// vinkjes van de week. Een tik zet het vinkje meteen; lukt opslaan niet, dan
// gaat het terug en komt er een melding. Het vinkje van een collega verdwijnt
// nooit met een enkele tik.

export interface MedewerkerKeuze {
  id: string
  naam: string
}

interface Staat {
  vestiging: string
  vandaag: string
  medewerkers: MedewerkerKeuze[]
  /** Met een eigen login ben je altijd jezelf en valt er niets te kiezen. */
  eigen: boolean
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

type Uitkomst = { ok: true; data: Record<string, unknown> } | { ok: false; fout: string }

async function post(body: Record<string, unknown>): Promise<Uitkomst> {
  try {
    const r = await fetch('/api/personeel/taken', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>
    return r.ok ? { ok: true, data: j } : { ok: false, fout: typeof j.fout === 'string' ? j.fout : 'Opslaan is niet gelukt.' }
  } catch {
    return { ok: false, fout: 'Geen verbinding. Probeer het opnieuw.' }
  }
}

/** Het vinkje zoals de server het opsloeg; zonder bruikbaar antwoord het eigen vinkje. */
function vanServer(d: Record<string, unknown>, eigen: Afvinking): Afvinking {
  return {
    ...eigen,
    door: typeof d.door === 'string' ? d.door : eigen.door,
    gedaanOp: typeof d.gedaanOp === 'string' ? d.gedaanOp : eigen.gedaanOp,
    medewerkerId: typeof d.medewerkerId === 'string' ? d.medewerkerId : null,
  }
}

function useVinkjes(begin: Afvinking[]) {
  const [lijst, setLijst] = useState(begin)
  const [vorigeBegin, setVorigeBegin] = useState(begin)
  if (begin !== vorigeBegin) {
    setVorigeBegin(begin)
    setLijst(begin)
  }
  const index = useMemo(() => afvinkIndex(lijst), [lijst])
  /** Zet of haalt het vinkje van een vak; null = leeg vak. */
  const zet = useCallback((taakId: string, datum: string, v: Afvinking | null) => {
    setLijst((l) => [...l.filter((a) => a.taakId !== taakId || a.datum !== datum), ...(v ? [v] : [])])
  }, [])
  return { lijst, index, zet }
}

interface Props {
  vestiging: string
  vandaag: string
  medewerkers: MedewerkerKeuze[]
  /** De medewerker van een eigen login; null = kiezen uit de lijst. */
  eigen: Persoon | null
  begin: Afvinking[]
  children: ReactNode
}

export function AfvinkProvider({ vestiging, vandaag, medewerkers, eigen, begin, children }: Props) {
  const [gekozen, kiesPersoon] = usePersoon(vestiging)
  const persoon = eigen ?? gekozen
  const { lijst, index, zet } = useVinkjes(begin)
  const [bezig, setBezig] = useState<ReadonlySet<string>>(() => new Set())
  const [vraagt, setVraagt] = useState<string | null>(null)
  const [fout, setFout] = useState<string | null>(null)
  const vak = useCallback((t: string, d: string) => index.get(vakSleutel(t, d)) ?? null, [index])
  const isBezig = useCallback((t: string, d: string) => bezig.has(vakSleutel(t, d)), [bezig])

  const bewaar = useCallback(async (k: string, titel: string, huidig: Afvinking | null, nieuw: Afvinking | null) => {
    const { taakId, datum } = (nieuw ?? huidig) as Afvinking
    setBezig((o) => new Set(o).add(k))
    zet(taakId, datum, nieuw)
    const r = await post(nieuw ? { actie: 'afvinken', taakId, datum, naam: nieuw.door, medewerkerId: nieuw.medewerkerId } : { actie: 'afvinken', taakId, datum, gedaan: false })
    setBezig((o) => new Set([...o].filter((x) => x !== k)))
    if (!r.ok) {
      zet(taakId, datum, huidig)
      setFout(`${titel}: ${r.fout}`)
    } else if (nieuw) {
      const echt = vanServer(r.data, nieuw)
      zet(taakId, datum, echt)
      if (r.data.alGedaan === true && echt.door !== nieuw.door) setFout(`${titel} was al gedaan door ${echt.door} om ${klok(echt.gedaanOp)}.`)
    }
  }, [zet])

  const wissel = useCallback((taakId: string, datum: string, titel: string) => {
    const k = vakSleutel(taakId, datum)
    if (bezig.has(k)) return
    const huidig = index.get(k) ?? null
    if (!huidig && !persoon) {
      setFout('Kies eerst wie er afvinkt.')
      document.getElementById(PERSOON_VELD_ID)?.focus()
      return
    }
    if (huidig && huidig.door !== persoon?.naam && vraagt !== k) {
      setVraagt(k)
      setFout(`${titel} is afgevinkt door ${huidig.door} om ${klok(huidig.gedaanOp)}. Tik nog een keer om dat vinkje weg te halen.`)
      return
    }
    setVraagt(null)
    setFout(null)
    if (persoon && !eigen) kiesPersoon(persoon)
    const nieuw = huidig || !persoon ? null : { taakId, datum, door: persoon.naam, medewerkerId: persoon.medewerkerId, gedaanOp: new Date().toISOString() }
    void bewaar(k, titel, huidig, nieuw)
  }, [bezig, index, persoon, eigen, vraagt, kiesPersoon, bewaar])

  const waarde = useMemo<Staat>(() => ({
    vestiging, vandaag, medewerkers, eigen: eigen !== null, persoon, kiesPersoon, afvinkingen: lijst, vak, isBezig, wissel, fout, meld: setFout,
  }), [vestiging, vandaag, medewerkers, eigen, persoon, kiesPersoon, lijst, vak, isBezig, wissel, fout])
  return <Ctx.Provider value={waarde}>{children}</Ctx.Provider>
}

export function useAfvinken(): Staat {
  const s = useContext(Ctx)
  if (!s) throw new Error('useAfvinken buiten AfvinkProvider')
  return s
}
