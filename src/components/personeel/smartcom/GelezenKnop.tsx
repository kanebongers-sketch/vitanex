'use client'

import { useState } from 'react'
import { useActie } from '../useActie'

// "Gelezen" bevestigen voor de versie die op het scherm staat; is er intussen
// een nieuwere, dan weigert de server. Met een eigen login ben je dat zelf, op
// de clubcomputer kies je je naam.

interface Props {
  id: string
  versie: number
  /** Met een eigen login: heb jij deze versie al gelezen? null = kiezen uit de lijst. */
  eigen: { gelezen: boolean } | null
  mensen: readonly { id: string; naam: string }[]
}

export function GelezenKnop({ id, versie, eigen, mensen }: Props) {
  const { doe, bezig, fout } = useActie('smartcom')
  const [wie, setWie] = useState('')
  if (eigen?.gelezen) return <p className="ptd-hint pa-status-af">Je hebt versie {versie} gelezen.</p>
  if (!eigen && mensen.length === 0) return <p className="ptd-hint pa-status-af">Iedereen van deze club heeft versie {versie} gelezen.</p>
  const gekozen = mensen.some((m) => m.id === wie) ? wie : ''

  return (
    <div className="pa-gelezen">
      {eigen ? null : (
        <label className="ptd-veld">
          <span>Gelezen door</span>
          <select className="ptd-invoer" value={gekozen} onChange={(e) => setWie(e.target.value)}>
            <option value="">Kies je naam</option>
            {mensen.map((m) => <option key={m.id} value={m.id}>{m.naam}</option>)}
          </select>
        </label>
      )}
      <button type="button" className="ptd-knop ptd-knop--primair" disabled={bezig || (!eigen && !gekozen)}
        onClick={() => void doe('gelezen', { id, versie, ...(eigen ? {} : { medewerkerId: gekozen }) })}>
        Ik heb dit gelezen
      </button>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </div>
  )
}
