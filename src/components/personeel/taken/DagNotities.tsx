'use client'

import { useState, type FormEvent } from 'react'
import type { DagNotitie } from '@/lib/personeel/taken-opslag'
import { klok } from '@/lib/personeel/taken-weergave'
import { WegKnop } from '../inrichten/WegKnop'
import { useActie } from '../useActie'
import { useAfvinken } from './AfvinkContext'

// Onder de taken: notities van de dag voor de volgende dienst ("koffie op",
// "kluisje 12 kapot"), met wie en hoe laat. Zoals het notitieveld in AI Your Gym.

export function DagNotities({ datum, notities }: { datum: string; notities: DagNotitie[] }) {
  const { vestiging, persoon } = useAfvinken()
  const { doe, bezig, fout } = useActie('taken')
  const [tekst, setTekst] = useState('')

  async function plaats(e: FormEvent) {
    e.preventDefault()
    if (await doe('notitie', { vestiging, datum, tekst, naam: persoon?.naam, medewerkerId: persoon?.medewerkerId })) setTekst('')
  }

  return (
    <section className="pa-paneel" aria-labelledby="pa-notities-kop">
      <h3 id="pa-notities-kop">Notities voor het team</h3>
      {notities.length > 0 ? (
        <ul className="ptd-lijst">
          {notities.map((n) => (
            <li key={n.id} className="pa-taak-rij">
              <span>{n.tekst} <small>{n.door ?? 'Onbekend'} · {klok(n.op)}</small></span>
              <WegKnop onderdeel="taken" actie="notitieWeg" id={n.id} label="Weg" vraag="Deze notitie weghalen?" />
            </li>
          ))}
        </ul>
      ) : <p className="ptd-hint">Nog geen notities op deze dag. Schrijf op wat de volgende dienst moet weten.</p>}
      <form className="pa-persoon-anders" onSubmit={(e) => void plaats(e)}>
        <label className="sr-only" htmlFor="pa-notitie-tekst">Nieuwe notitie</label>
        <input id="pa-notitie-tekst" className="ptd-invoer" value={tekst} onChange={(e) => setTekst(e.target.value)} maxLength={500} placeholder="Bijvoorbeeld: koffie bijna op" autoComplete="off" />
        <button type="submit" className="ptd-knop" disabled={bezig || !tekst.trim()}>Plaatsen</button>
      </form>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </section>
  )
}
