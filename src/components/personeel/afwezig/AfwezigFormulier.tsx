'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useActie } from '../useActie'

// Ziek melden of verlof aanvragen. Ziek melden gaat altijd eerst telefonisch
// bij de clubmanager (besluit Kane 29-12-2026); die zet het daarna hier in.
// Trainers zien daarom alleen verlof (`alleenVerlof`). Ziek: einddatum mag
// leeg (loopt door tot beter gemeld); de diensten komen open in het rooster.

interface Props {
  /** Wie er te kiezen is; een persoon = geen kiezer (een trainer is altijd zichzelf). */
  mensen: readonly { id: string; naam: string }[]
  vandaag: string
  alleenVerlof?: boolean
}

function ziekTekst(a: Record<string, unknown>): string {
  const open = typeof a.open === 'number' ? a.open : 0
  if (open === 0) return 'Ziekmelding opgeslagen. Er stonden geen diensten gepland.'
  return `Ziekmelding opgeslagen. ${open} ${open === 1 ? 'dienst staat' : 'diensten staan'} nu open in het rooster.`
}

export function AfwezigFormulier({ mensen, vandaag, alleenVerlof = false }: Props) {
  const { doe, bezig, fout } = useActie('afwezig')
  const [soort, setSoort] = useState<'ziek' | 'verlof'>(alleenVerlof ? 'verlof' : 'ziek')
  const [klaar, setKlaar] = useState<string | null>(null)
  const enige = mensen.length === 1 ? mensen[0] : null
  const formRef = useRef<HTMLFormElement>(null)

  async function opslaan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setKlaar(null)
    const f = new FormData(e.currentTarget)
    const antwoord = await doe('melden', { medewerkerId: enige?.id ?? f.get('medewerker'), soort, van: f.get('van'), tot: f.get('tot'), opmerking: f.get('opmerking') })
    if (antwoord) {
      formRef.current?.reset()
      setKlaar(soort === 'ziek' ? ziekTekst(antwoord) : alleenVerlof ? 'Verlof aangevraagd. De clubmanager beslist.' : 'Verlof staat hieronder bij Verlofaanvragen. Keur het daar goed.')
    }
  }

  return (
    <form ref={formRef} className="pa-paneel ptd-form" onSubmit={opslaan} aria-labelledby="pa-afw-kop">
      <h2 id="pa-afw-kop">{soort === 'ziek' ? 'Ziekmelding invoeren' : 'Verlof aanvragen'}</h2>
      {alleenVerlof ? null : <div className="ptd-keuzes" role="group" aria-label="Soort">
        <button type="button" className="ptd-chip" aria-pressed={soort === 'ziek'} onClick={() => setSoort('ziek')}>Ziek</button>
        <button type="button" className="ptd-chip" aria-pressed={soort === 'verlof'} onClick={() => setSoort('verlof')}>Verlof</button>
      </div>}
      {soort === 'ziek' ? <p className="ptd-hint">Vul dit in nadat de medewerker je gebeld heeft. Ziek melden gaat nooit via de app.</p> : null}
      <div className="pa-velden">
        {enige ? (alleenVerlof ? null : <p className="ptd-hint pa-veld-breed">Voor {enige.naam}</p>) : (
          <label className="ptd-veld pa-veld-breed">
            <span>Wie</span>
            <select className="ptd-invoer" name="medewerker" required defaultValue="">
              <option value="" disabled>Kies een medewerker</option>
              {mensen.map((m) => <option key={m.id} value={m.id}>{m.naam}</option>)}
            </select>
          </label>
        )}
        <label className="ptd-veld">
          <span>Eerste dag</span>
          <input className="ptd-invoer" type="date" name="van" required defaultValue={vandaag} />
        </label>
        <label className="ptd-veld">
          <span>{soort === 'ziek' ? 'Laatste dag (als bekend)' : 'Laatste dag'}</span>
          <input className="ptd-invoer" type="date" name="tot" required={soort === 'verlof'} />
        </label>
        <label className="ptd-veld pa-veld-breed">
          <span>Opmerking (optioneel, {alleenVerlof ? 'alleen jij en je clubmanager zien dit' : 'alleen de leiding en de medewerker zien dit'})</span>
          <input className="ptd-invoer" name="opmerking" maxLength={300} autoComplete="off" placeholder={soort === 'ziek' ? 'Geen medische details' : 'Bijvoorbeeld: vakantie'} />
        </label>
      </div>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      {klaar ? <p className="ptd-hint" role="status">{klaar}</p> : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : soort === 'ziek' ? 'Ziekmelding opslaan' : 'Aanvragen'}</button>
      </div>
    </form>
  )
}
