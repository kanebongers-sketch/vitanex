'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ptApi } from '@/components/lifeos/pt-dashboard/api'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'

// Alleen voor Kane: de deadline voor het doorgeven van deze periode. Meteen opgeslagen.

export function DeadlineKiezer({ code, periode, deadline, min, max }: { code: string; periode: string; deadline: string; min: string; max: string }) {
  const router = useRouter()
  const [waarde, setWaarde] = useState(deadline)
  const [fout, setFout] = useState<string | null>(null)

  async function zet(datum: string) {
    setWaarde(datum)
    setFout(null)
    if (!datum) return
    const uit = await ptApi(code, 'uren/deadline', 'POST', { periode, deadline: datum }, () => true)
    if (!uit.ok) {
      setWaarde(deadline)
      return setFout(uit.fout)
    }
    router.refresh()
  }

  return (
    <div className="ptd-veld uren-deadline">
      <label htmlFor="uren-deadline">Deadline doorgeven</label>
      <input id="uren-deadline" type="date" value={waarde} min={min} max={max} onChange={(e) => void zet(e.target.value)} />
      {fout ? <Foutmelding bericht={fout} /> : null}
    </div>
  )
}
