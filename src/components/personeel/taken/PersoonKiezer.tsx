'use client'

import { useState, type FormEvent } from 'react'
import { kortWie } from '@/lib/personeel/taken'
import { PERSOON_VELD_ID, useAfvinken } from './AfvinkContext'

// "Afvinken als": wie er nu in de club staat. Kies iemand uit het team of vul
// een naam of initialen in, zoals op het papier. Na 10 minuten zonder gebruik is
// de naam weg. Met een eigen login valt er niets te kiezen.

const ANDERS = 'anders'

export function PersoonKiezer() {
  const { persoon, kiesPersoon, medewerkers, eigen, fout, meld } = useAfvinken()
  const [andersOpen, setAndersOpen] = useState(false)
  const [invoer, setInvoer] = useState('')
  const toonAnders = andersOpen || (persoon !== null && persoon.medewerkerId === null) || medewerkers.length === 0
  const waarde = persoon?.medewerkerId ?? (toonAnders ? ANDERS : '')

  function kies(id: string) {
    meld(null)
    if (id === ANDERS) return setAndersOpen(true)
    setAndersOpen(false)
    const m = medewerkers.find((x) => x.id === id)
    kiesPersoon(m ? { naam: m.naam, medewerkerId: m.id } : null)
  }

  function bevestig(e: FormEvent) {
    e.preventDefault()
    const naam = invoer.replace(/\s+/g, ' ').trim().slice(0, 40)
    if (!naam) return
    meld(null)
    kiesPersoon({ naam: naam.length <= 4 ? naam.toUpperCase() : naam, medewerkerId: null })
    setInvoer('')
    setAndersOpen(false)
  }

  if (eigen && persoon) {
    return (
      <section className="pa-persoon" aria-label="Wie vinkt af">
        <span className="pa-avatar" aria-hidden>{kortWie(persoon.naam)}</span>
        <span className="ptd-label">Je vinkt af als {persoon.naam}</span>
        {fout ? <p className="ptd-fout pa-persoon-fout" role="alert">{fout}</p> : null}
      </section>
    )
  }

  return (
    <section className="pa-persoon" aria-label="Wie vinkt af" data-leeg={persoon ? undefined : ''}>
      <span className="pa-avatar" aria-hidden>{persoon ? kortWie(persoon.naam) : '?'}</span>
      {medewerkers.length > 0 ? (
        <label className="ptd-veld">
          <span>Afvinken als</span>
          <select id={PERSOON_VELD_ID} className="ptd-invoer" value={waarde} onChange={(e) => kies(e.target.value)}>
            <option value="">Kies wie je bent</option>
            {medewerkers.map((m) => <option key={m.id} value={m.id}>{m.naam}</option>)}
            <option value={ANDERS}>Iemand anders</option>
          </select>
        </label>
      ) : (
        <span className="ptd-label">{persoon ? `Afvinken als ${persoon.naam}` : 'Wie vinkt af?'}</span>
      )}
      {toonAnders ? (
        <form className="pa-persoon-anders" onSubmit={bevestig}>
          <label className="sr-only" htmlFor={medewerkers.length > 0 ? 'pa-taken-naam' : PERSOON_VELD_ID}>Naam of initialen</label>
          <input
            id={medewerkers.length > 0 ? 'pa-taken-naam' : PERSOON_VELD_ID}
            className="ptd-invoer"
            value={invoer}
            onChange={(e) => setInvoer(e.target.value)}
            placeholder={persoon && !persoon.medewerkerId ? persoon.naam : 'Naam of initialen'}
            maxLength={40}
            autoComplete="off"
          />
          <button type="submit" className="ptd-knop" disabled={!invoer.trim()}>Gebruik</button>
        </form>
      ) : null}
      {fout ? <p className="ptd-fout pa-persoon-fout" role="alert">{fout}</p> : null}
    </section>
  )
}
