'use client'

import { useState } from 'react'
import { useActie } from '../useActie'

// "Gelezen" bevestigen voor deze versie. In de testomgeving kies je wie; met een
// eigen inlog per medewerker valt die keuze straks weg.

export function GelezenKnop({ id, mensen }: { id: string; mensen: readonly { id: string; naam: string }[] }) {
  const { doe, bezig, fout } = useActie('smartcom')
  const [wie, setWie] = useState('')
  return (
    <div className="pa-gelezen">
      <label className="ptd-veld">
        <span>Gelezen door</span>
        <select className="ptd-invoer" value={wie} onChange={(e) => setWie(e.target.value)}>
          <option value="">Kies je naam</option>
          {mensen.map((m) => <option key={m.id} value={m.id}>{m.naam}</option>)}
        </select>
      </label>
      <button type="button" className="ptd-knop ptd-knop--primair" disabled={bezig || !wie} onClick={() => void doe('gelezen', { id, medewerkerId: wie })}>
        Ik heb dit gelezen
      </button>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </div>
  )
}
