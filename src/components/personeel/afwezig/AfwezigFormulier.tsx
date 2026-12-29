'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useActie } from '../useActie'

// Ziek melden of verlof aanvragen. Ziek: einddatum mag leeg (loopt door tot
// beter gemeld); de diensten in die periode komen open in het rooster.

interface Props {
  mensen: readonly { id: string; naam: string }[]
  vandaag: string
}

export function AfwezigFormulier({ mensen, vandaag }: Props) {
  const { doe, bezig, fout } = useActie('afwezig')
  const [soort, setSoort] = useState<'ziek' | 'verlof'>('ziek')
  const [klaar, setKlaar] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  async function opslaan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setKlaar(null)
    const f = new FormData(e.currentTarget)
    const ok = await doe('melden', { medewerkerId: f.get('medewerker'), soort, van: f.get('van'), tot: f.get('tot'), opmerking: f.get('opmerking') })
    if (ok) {
      formRef.current?.reset()
      setKlaar(soort === 'ziek' ? 'Ziekmelding opgeslagen. Diensten in die periode staan nu open in het rooster.' : 'Verlof aangevraagd. De clubmanager beslist.')
    }
  }

  return (
    <form ref={formRef} className="pa-paneel ptd-form" onSubmit={opslaan} aria-labelledby="pa-afw-kop">
      <h2 id="pa-afw-kop">{soort === 'ziek' ? 'Ziek melden' : 'Verlof aanvragen'}</h2>
      <div className="ptd-keuzes" role="group" aria-label="Soort">
        <button type="button" className="ptd-chip" aria-pressed={soort === 'ziek'} onClick={() => setSoort('ziek')}>Ziek</button>
        <button type="button" className="ptd-chip" aria-pressed={soort === 'verlof'} onClick={() => setSoort('verlof')}>Verlof</button>
      </div>
      <div className="pa-velden">
        <label className="ptd-veld pa-veld-breed">
          <span>Wie</span>
          <select className="ptd-invoer" name="medewerker" required defaultValue="">
            <option value="" disabled>Kies een medewerker</option>
            {mensen.map((m) => <option key={m.id} value={m.id}>{m.naam}</option>)}
          </select>
        </label>
        <label className="ptd-veld">
          <span>Eerste dag</span>
          <input className="ptd-invoer" type="date" name="van" required defaultValue={vandaag} />
        </label>
        <label className="ptd-veld">
          <span>{soort === 'ziek' ? 'Laatste dag (als bekend)' : 'Laatste dag'}</span>
          <input className="ptd-invoer" type="date" name="tot" required={soort === 'verlof'} />
        </label>
        <label className="ptd-veld pa-veld-breed">
          <span>Opmerking (optioneel)</span>
          <input className="ptd-invoer" name="opmerking" maxLength={300} autoComplete="off" placeholder={soort === 'ziek' ? 'Geen medische details' : 'Bijvoorbeeld: vakantie'} />
        </label>
      </div>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      {klaar ? <p className="ptd-hint" role="status">{klaar}</p> : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : soort === 'ziek' ? 'Ziek melden' : 'Aanvragen'}</button>
      </div>
    </form>
  )
}
