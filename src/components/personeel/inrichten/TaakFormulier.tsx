'use client'

import { useRef, useState, type FormEvent } from 'react'
import { DAGEN, DAG_LABEL } from '@/lib/personeel/inrichten'
import { MOMENTEN, MOMENT_LABEL, TAAK_SOORTEN, TAAK_SOORT_LABEL, type TaakSoort } from '@/lib/personeel/invoer'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { useActie } from '../useActie'

// Stap 3 van de intake: een taak toevoegen aan een vestiging. Vaste dagen, een
// minimum per week (poetsrooster) of alleen als het nodig is.

type Wanneer = 'dagen' | 'minimum' | 'nodig'

export function TaakFormulier({ vestiging }: { vestiging: Vestiging }) {
  const { doe, bezig, fout } = useActie('taken')
  const [soort, setSoort] = useState<TaakSoort>('dagelijks')
  const [wanneer, setWanneer] = useState<Wanneer>('dagen')
  const [klaar, setKlaar] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  async function opslaan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setKlaar(null)
    const f = new FormData(e.currentTarget)
    const ok = await doe('nieuw', {
      vestiging, soort, titel: f.get('titel'), uitleg: f.get('uitleg'), moment: soort === 'afsluiten' ? 'afsluiten' : f.get('moment'),
      dagen: wanneer === 'dagen' ? f.getAll('dagen') : [],
      minPerWeek: wanneer === 'minimum' ? f.get('minPerWeek') : null,
      indienNodig: wanneer === 'nodig',
    })
    if (ok) {
      formRef.current?.reset()
      setKlaar('Taak toegevoegd.')
    }
  }

  return (
    <form ref={formRef} className="ptd-form pa-paneel" onSubmit={(e) => void opslaan(e)} aria-labelledby="pa-taak-kop">
      <h2 id="pa-taak-kop">Taak toevoegen aan {VESTIGING_LABEL[vestiging]}</h2>
      <div className="ptd-keuzes" role="radiogroup" aria-label="Soort">
        {TAAK_SOORTEN.map((s) => (
          <button key={s} type="button" className="ptd-chip" aria-pressed={soort === s} onClick={() => setSoort(s)}>
            {TAAK_SOORT_LABEL[s]}
          </button>
        ))}
      </div>
      <div className="pa-velden">
        <label className="ptd-veld pa-veld-breed">
          <span>Taak</span>
          <input className="ptd-invoer" name="titel" required maxLength={120} placeholder="Bijvoorbeeld: kleedkamers dweilen" autoComplete="off" />
        </label>
        {soort !== 'afsluiten' ? (
          <label className="ptd-veld">
            <span>Moment</span>
            <select className="ptd-invoer" name="moment" defaultValue="vrij">
              {MOMENTEN.filter((m) => m !== 'afsluiten').map((m) => <option key={m} value={m}>{MOMENT_LABEL[m]}</option>)}
            </select>
          </label>
        ) : null}
        <label className="ptd-veld pa-veld-breed">
          <span>Uitleg (optioneel)</span>
          <input className="ptd-invoer" name="uitleg" maxLength={500} autoComplete="off" />
        </label>
      </div>
      <div className="ptd-keuzes" role="radiogroup" aria-label="Wanneer">
        <button type="button" className="ptd-chip" aria-pressed={wanneer === 'dagen'} onClick={() => setWanneer('dagen')}>Vaste dagen</button>
        <button type="button" className="ptd-chip" aria-pressed={wanneer === 'minimum'} onClick={() => setWanneer('minimum')}>Minimaal per week</button>
        <button type="button" className="ptd-chip" aria-pressed={wanneer === 'nodig'} onClick={() => setWanneer('nodig')}>Indien nodig</button>
      </div>
      {wanneer === 'dagen' ? (
        <fieldset className="pa-velden">
          <legend className="ptd-label">Dagen</legend>
          {DAGEN.map((d) => (
            <label key={d} className="ptd-vink">
              <input type="checkbox" name="dagen" value={d} defaultChecked /> {DAG_LABEL[d]}
            </label>
          ))}
        </fieldset>
      ) : wanneer === 'minimum' ? (
        <label className="ptd-veld">
          <span>Keer per week</span>
          <input className="ptd-invoer" name="minPerWeek" type="number" min={1} max={7} defaultValue={1} required />
        </label>
      ) : (
        <p className="ptd-hint">Staat op de lijst zonder vaste dag; afvinken als het gedaan is.</p>
      )}
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      {klaar ? <p className="ptd-hint pa-status-af" role="status">{klaar}</p> : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Toevoegen'}</button>
      </div>
    </form>
  )
}
