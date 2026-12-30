'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { koppen } from './koppen'

// Een wijziging in de personeelsapp: POST naar /api/personeel/<onderdeel> en
// daarna de pagina opnieuw laden (de server leest de nieuwe stand).

export function useActie(onderdeel: string) {
  const router = useRouter()
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  async function doe(actie: string, gegevens: Record<string, unknown> = {}): Promise<boolean> {
    setBezig(true)
    setFout(null)
    try {
      const r = await fetch(`/api/personeel/${onderdeel}`, {
        method: 'POST',
        headers: koppen(),
        body: JSON.stringify({ actie, ...gegevens }),
      })
      const j = (await r.json().catch(() => ({}))) as { fout?: string }
      if (!r.ok) {
        setFout(j.fout ?? 'Er ging iets mis. Probeer het opnieuw.')
        return false
      }
      router.refresh()
      return true
    } catch {
      setFout('Geen verbinding. Probeer het opnieuw.')
      return false
    } finally {
      setBezig(false)
    }
  }

  return { doe, bezig, fout, setFout }
}
