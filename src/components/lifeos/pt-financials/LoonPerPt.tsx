'use client'

import { useEffect, useRef, useState } from 'react'
import { finPost } from './api-post'

// Loon per PT'er bij Instellingen: doorberekend loon per uur (wat het de
// werkgever kost) en de bonus per uur. Elk veld wordt meteen opgeslagen;
// Kwartaal invoeren rekent er vanzelf mee.

export interface LoonRij {
  persoonId: string
  naam: string
  uurloon: string
  bonus: string
  ingesteld: boolean
}

type Stand = 'rust' | 'bezig' | 'ok' | { fout: string }

function Rij({ code, begin }: { code: string; begin: LoonRij }) {
  const [r, setR] = useState(begin)
  const [stand, setStand] = useState<Stand>(begin.ingesteld ? 'ok' : 'rust')
  const huidig = useRef(r)
  const laatst = useRef(JSON.stringify([begin.uurloon, begin.bonus]))
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    huidig.current = r
  }, [r])

  async function bewaar() {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const nu = huidig.current
    const sleutel = JSON.stringify([nu.uurloon, nu.bonus])
    if (sleutel === laatst.current) return
    setStand('bezig')
    const f = await finPost(`/api/pt/${encodeURIComponent(code)}/financials/loon`, { persoonId: nu.persoonId, uurloon: nu.uurloon, bonus: nu.bonus })
    if (f) return setStand({ fout: f })
    laatst.current = sleutel
    setStand('ok')
  }

  function zet(k: 'uurloon' | 'bonus', w: string) {
    setR((x) => ({ ...x, [k]: w }))
    setStand('rust')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void bewaar(), 800)
  }

  return (
    <tr>
      <th scope="row">{r.naam}</th>
      <td><input inputMode="decimal" aria-label={`Loon per uur ${r.naam}`} placeholder="bijv. 24,50" value={r.uurloon} onChange={(e) => zet('uurloon', e.target.value)} onBlur={() => void bewaar()} /></td>
      <td><input inputMode="decimal" aria-label={`Bonus per uur ${r.naam}`} value={r.bonus} onChange={(e) => zet('bonus', e.target.value)} onBlur={() => void bewaar()} /></td>
      <td aria-live="polite" className="finx-meta">
        {stand === 'bezig' ? 'Opslaan…' : stand === 'ok' ? 'Opgeslagen' : stand === 'rust' ? (r.uurloon.trim() ? '' : 'Nog invullen') : <span className="ptd-fout">{stand.fout}</span>}
      </td>
    </tr>
  )
}

export function LoonPerPt({ code, rijen }: { code: string; rijen: readonly LoonRij[] }) {
  return (
    <div className="ptd-scroll">
      <table className="ptd-tabel finx-tabel finx-invoer">
        <caption className="sr-only">Loon per PT-medewerker</caption>
        <thead>
          <tr><th scope="col">PT&apos;er</th><th scope="col">Loon per uur, doorberekend (€)</th><th scope="col">Bonus per uur (€)</th><th scope="col"><span className="sr-only">Opslaan</span></th></tr>
        </thead>
        <tbody>{rijen.map((r) => <Rij key={r.persoonId} code={code} begin={r} />)}</tbody>
      </table>
    </div>
  )
}
