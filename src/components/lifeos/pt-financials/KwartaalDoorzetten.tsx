'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { finPost } from './api-post'

// Laatste stap: alles staat al opgeslagen; doorzetten legt vast dat het
// kwartaal is ingevoerd en opent de cijfers van dat kwartaal.

export function KwartaalDoorzetten({ code, kwartaal, naar, open }: { code: string; kwartaal: string; naar: string; open: readonly string[] }) {
  const router = useRouter()
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  async function door() {
    if (open.length > 0 && !window.confirm(`Nog open: ${open.join('; ')}. Toch doorzetten? Je kunt later alles nog aanvullen.`)) return
    setBezig(true)
    const f = await finPost(`/api/pt/${encodeURIComponent(code)}/financials/kwartaal`, { actie: 'doorzetten', kwartaal })
    setBezig(false)
    setFout(f)
    if (!f) router.push(naar)
  }

  return (
    <>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      <div className="ptd-acties">
        <button type="button" className="ptd-knop ptd-knop--primair" disabled={bezig} onClick={() => void door()}>{bezig ? 'Bezig…' : 'Opslaan en doorzetten'}</button>
      </div>
    </>
  )
}
