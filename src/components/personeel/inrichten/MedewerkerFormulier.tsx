'use client'

import { useRef, useState, type FormEvent } from 'react'
import { MEDEWERKER_LAGEN, MEDEWERKER_LAAG_LABEL, type MedewerkerLaag } from '@/lib/personeel/invoer'
import { VESTIGINGEN, VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { useActie } from '../useActie'

// Stap 2 van de intake: iemand aan het team toevoegen, met functie en vestiging.
// Een eigenaar hoort bij alle vestigingen en kiest er geen.

interface Props {
  /** De vestiging die al aangevinkt staat (de gekozen vestiging in de intake). */
  vestiging: Vestiging | null
}

export function MedewerkerFormulier({ vestiging }: Props) {
  const { doe, bezig, fout } = useActie('team')
  const [laag, setLaag] = useState<MedewerkerLaag>('trainer')
  const [klaar, setKlaar] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  async function opslaan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setKlaar(null)
    const f = new FormData(e.currentTarget)
    const naam = String(f.get('naam') ?? '').trim()
    const ok = await doe('nieuw', {
      naam, email: f.get('email'), telefoon: f.get('telefoon'), laag,
      vestigingen: laag === 'eigenaar' ? [] : f.getAll('vestigingen'), contracturen: f.get('contracturen'),
    })
    if (ok) {
      formRef.current?.reset()
      setKlaar(`${naam} staat in het team.`)
    }
  }

  return (
    <form ref={formRef} className="ptd-form pa-paneel" onSubmit={(e) => void opslaan(e)} aria-labelledby="pa-mw-kop">
      <h2 id="pa-mw-kop">Iemand toevoegen</h2>
      <div className="ptd-keuzes" role="radiogroup" aria-label="Functie">
        {MEDEWERKER_LAGEN.map((l) => (
          <button key={l} type="button" className="ptd-chip" aria-pressed={laag === l} onClick={() => setLaag(l)}>
            {MEDEWERKER_LAAG_LABEL[l]}
          </button>
        ))}
      </div>
      <div className="pa-velden">
        <label className="ptd-veld">
          <span>Naam</span>
          <input className="ptd-invoer" name="naam" required maxLength={80} autoComplete="off" />
        </label>
        <label className="ptd-veld">
          <span>E-mail (optioneel)</span>
          <input className="ptd-invoer" name="email" type="email" maxLength={120} autoComplete="off" />
        </label>
        <label className="ptd-veld">
          <span>Telefoon (optioneel)</span>
          <input className="ptd-invoer" name="telefoon" type="tel" maxLength={30} autoComplete="off" />
        </label>
        <label className="ptd-veld">
          <span>Contracturen per week</span>
          <input className="ptd-invoer" name="contracturen" type="number" min={0} max={60} step={0.5} inputMode="decimal" />
        </label>
      </div>
      {laag === 'eigenaar' ? (
        <p className="ptd-hint">Een eigenaar ziet alle vestigingen.</p>
      ) : (
        <fieldset className="pa-velden">
          <legend className="ptd-label">Vestiging</legend>
          {VESTIGINGEN.map((v) => (
            <label key={v} className="ptd-vink">
              <input type="checkbox" name="vestigingen" value={v} defaultChecked={v === vestiging} /> {VESTIGING_LABEL[v]}
            </label>
          ))}
        </fieldset>
      )}
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      {klaar ? <p className="ptd-hint pa-status-af" role="status">{klaar}</p> : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Toevoegen'}</button>
      </div>
    </form>
  )
}
