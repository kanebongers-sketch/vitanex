'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { NET_GEWIJZIGD, NOTITIE_WEG, naarVel, uitVel, type Notitie, type Plek } from '@/lib/personeel/notities'

// Een vel dat zichzelf opslaat: kort nadat je stopt met typen, en meteen als je
// het vel verlaat. Er loopt altijd hooguit een opslag tegelijk. Wijzigde iemand
// anders de notitie, dan stopt het opslaan en blijft je eigen tekst staan.

const RUST_MS = 1_200
/** Wie aan een stuk doortypt wordt toch om de zoveel tijd opgeslagen. */
const HOOGUIT_MS = 10_000
const OPNIEUW_MS = 8_000

export type VelStatus = 'rust' | 'typt' | 'bezig' | 'bewaard' | 'leeg' | 'fout'

type Uitkomst = { ok: true; id: string; bijgewerktOp: string } | { ok: false; fout: string; vast: boolean }

async function stuur(body: Record<string, unknown>): Promise<Uitkomst> {
  try {
    const r = await fetch('/api/personeel/notities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true })
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>
    if (r.ok && typeof j.id === 'string' && typeof j.bijgewerktOp === 'string') return { ok: true, id: j.id, bijgewerktOp: j.bijgewerktOp }
    const fout = typeof j.fout === 'string' ? j.fout : 'Opslaan is niet gelukt.'
    return { ok: false, fout, vast: fout === NET_GEWIJZIGD || fout === NOTITIE_WEG }
  } catch {
    return { ok: false, fout: 'Geen verbinding.', vast: false }
  }
}

interface Opties {
  notitie: Notitie | null
  plek: Plek
  /** Een nieuw vel heeft zijn plek in het boek gekregen. */
  opGemaakt: (id: string) => void
}

export function useVel({ notitie, plek, opGemaakt }: Opties) {
  const router = useRouter()
  const begin = notitie ? naarVel(notitie) : ''
  const [tekst, setTekst] = useState(begin)
  const [status, setStatus] = useState<VelStatus>('rust')
  const [fout, setFout] = useState<{ tekst: string; vast: boolean } | null>(null)
  const stand = useRef({ tekst: begin, bewaard: begin, id: notitie?.id ?? null, versie: notitie?.bijgewerktOp ?? null, vast: false, vuilSinds: 0 })
  const loopt = useRef<Promise<boolean> | null>(null)
  const klok = useRef<number | undefined>(undefined)
  const gemaakt = useRef(opGemaakt)
  useEffect(() => { gemaakt.current = opGemaakt }, [opGemaakt])

  /** Alles opslaan wat nog niet bewaard is; false = dat lukte niet. */
  const bewaar = useCallback((): Promise<boolean> => {
    window.clearTimeout(klok.current)
    if (loopt.current) return loopt.current
    const s = stand.current
    const ronde = async (): Promise<boolean> => {
      let iets = false
      while (s.tekst !== s.bewaard) {
        if (s.vast) return false
        const nu = s.tekst
        const vel = uitVel(nu)
        if (!vel) {
          setStatus('leeg')
          return true
        }
        setStatus('bezig')
        const r = await stuur(s.id ? { actie: 'wijzig', id: s.id, plek, ...vel, bijgewerktOp: s.versie } : { actie: 'nieuw', plek, ...vel })
        if (!r.ok) {
          s.vast = r.vast
          setFout({ tekst: r.fout, vast: r.vast })
          setStatus('fout')
          return false
        }
        const nieuw = s.id === null
        Object.assign(s, { id: r.id, versie: r.bijgewerktOp, bewaard: nu, vuilSinds: 0 })
        setFout(null)
        if (nieuw) gemaakt.current(r.id)
        iets = true
      }
      if (iets) {
        setStatus('bewaard')
        router.refresh()
      }
      return true
    }
    const belofte = ronde().finally(() => { loopt.current = null })
    loopt.current = belofte
    return belofte
  }, [plek, router])

  const typ = useCallback((nieuw: string) => {
    const s = stand.current
    s.tekst = nieuw
    setTekst(nieuw)
    if (s.vast) return
    if (nieuw === s.bewaard) {
      window.clearTimeout(klok.current)
      return setStatus('rust')
    }
    const nu = Date.now()
    s.vuilSinds ||= nu
    setStatus('typt')
    window.clearTimeout(klok.current)
    klok.current = window.setTimeout(() => void bewaar(), Math.min(RUST_MS, Math.max(0, s.vuilSinds + HOOGUIT_MS - nu)))
  }, [bewaar])

  /** Na een botsing: jouw tekst als een eigen, nieuwe notitie. */
  const alsNieuw = useCallback(() => {
    Object.assign(stand.current, { id: null, versie: null, bewaard: '', vast: false })
    void bewaar()
  }, [bewaar])

  /** De notitie is verwijderd: niets meer opslaan. */
  const vergeet = useCallback(() => {
    window.clearTimeout(klok.current)
    stand.current.bewaard = stand.current.tekst
  }, [])

  // Zonder verbinding vanzelf opnieuw proberen.
  useEffect(() => {
    if (!fout || fout.vast) return
    const t = window.setInterval(() => void bewaar(), OPNIEUW_MS)
    return () => window.clearInterval(t)
  }, [fout, bewaar])

  // Een collega heeft de notitie bijgewerkt en hier staat niets open: neem de nieuwe tekst over.
  useEffect(() => {
    const s = stand.current
    if (!notitie || notitie.id !== s.id || s.tekst !== s.bewaard || loopt.current || !s.versie) return
    if (Date.parse(notitie.bijgewerktOp) <= Date.parse(s.versie)) return
    const vers = naarVel(notitie)
    Object.assign(s, { tekst: vers, bewaard: vers, versie: notitie.bijgewerktOp })
    setTekst(vers)
    setStatus('rust')
  }, [notitie])

  // Weg van het vel, het tabblad of de pagina: meteen bewaren.
  useEffect(() => {
    const vuil = () => stand.current.tekst !== stand.current.bewaard && uitVel(stand.current.tekst) !== null
    const verborgen = () => { if (document.visibilityState === 'hidden' && vuil()) void bewaar() }
    const dicht = (e: BeforeUnloadEvent) => {
      if (!vuil()) return
      void bewaar()
      e.preventDefault()
    }
    document.addEventListener('visibilitychange', verborgen)
    window.addEventListener('beforeunload', dicht)
    return () => {
      document.removeEventListener('visibilitychange', verborgen)
      window.removeEventListener('beforeunload', dicht)
      if (vuil()) void bewaar()
    }
  }, [bewaar])

  return { tekst, status, fout, typ, bewaar, alsNieuw, vergeet }
}
