'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check } from 'lucide-react'
import { ptApi } from '@/components/lifeos/pt-dashboard/api'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'

// De PT'er bevestigt na de 20e de eigen uren van de periode. De server telt zelf
// opnieuw uit de agenda; de browser stuurt alleen de periode.

export function BevestigUren({ code, periode, opnieuw }: { code: string; periode: string; opnieuw: boolean }) {
  const router = useRouter()
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  async function bevestig() {
    setBezig(true)
    setFout(null)
    const uit = await ptApi(code, 'uren/bevestig', 'POST', { periode }, () => true)
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    router.refresh()
  }

  return (
    <>
      <button type="button" className="ptd-knop ptd-knop--primair" onClick={() => void bevestig()} disabled={bezig}>
        <Check size={16} aria-hidden /> {opnieuw ? 'Opnieuw bevestigen' : 'Klopt, bevestig mijn uren'}
      </button>
      {fout ? <Foutmelding bericht={fout} /> : null}
    </>
  )
}
