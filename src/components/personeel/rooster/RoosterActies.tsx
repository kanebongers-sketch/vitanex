'use client'

import { useState } from 'react'
import { useActie } from '../useActie'

// Week kopieren naar de volgende week (planner) en een open dienst oppakken (trainer).

export function KopieerWeekKnop({ maandag, vestiging }: { maandag: string; vestiging: string }) {
  const { doe, bezig, fout } = useActie('rooster')
  const [klaar, setKlaar] = useState(false)
  return (
    <span className="pa-mens-acties">
      <button type="button" className="ptd-knop ptd-knop--klein" disabled={bezig}
        onClick={async () => { if (window.confirm('Alle diensten van deze week naar volgende week kopieren?')) setKlaar((await doe('kopieerWeek', { maandag, vestiging })) !== null) }}>
        Week kopieren naar volgende week
      </button>
      {klaar ? <span className="ptd-hint" role="status">Gekopieerd.</span> : null}
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}

export function NeemKnop({ id, medewerkerId }: { id: string; medewerkerId: string }) {
  const { doe, bezig, fout } = useActie('rooster')
  return (
    <span className="pa-mens-acties">
      <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig} onClick={() => void doe('neem', { id, medewerkerId })}>Oppakken</button>
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}
