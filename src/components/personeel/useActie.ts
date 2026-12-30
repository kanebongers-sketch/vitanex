'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

// Een wijziging in de personeelsapp: POST naar /api/personeel/<onderdeel> en
// daarna de pagina opnieuw laden (de server leest de nieuwe stand). `bezig`
// blijft aan tot die nieuwe stand er is, zodat niemand dubbel klikt.

export type ActieAntwoord = Record<string, unknown>

export function useActie(onderdeel: string) {
  const router = useRouter()
  const [stuurt, setStuurt] = useState(false)
  const [laadt, start] = useTransition()
  const [fout, setFout] = useState<string | null>(null)

  /** Het antwoord van de server, of null als het niet lukte (dan staat `fout` klaar). */
  async function doe(actie: string, gegevens: Record<string, unknown> = {}): Promise<ActieAntwoord | null> {
    setStuurt(true)
    setFout(null)
    try {
      const r = await fetch(`/api/personeel/${onderdeel}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actie, ...gegevens }),
      })
      const j = (await r.json().catch(() => ({}))) as ActieAntwoord
      if (!r.ok) {
        setFout(typeof j.fout === 'string' ? j.fout : 'Er ging iets mis. Probeer het opnieuw.')
        return null
      }
      start(() => router.refresh())
      return j
    } catch {
      setFout('Geen verbinding. Probeer het opnieuw.')
      return null
    } finally {
      setStuurt(false)
    }
  }

  return { doe, bezig: stuurt || laadt, fout, setFout }
}
