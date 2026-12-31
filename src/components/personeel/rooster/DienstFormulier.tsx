'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { VESTIGINGEN, VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { minutenNaarTijd, tijdNaarMinuten } from '@/lib/personeel/tijd'
import { BevestigKnop } from '../BevestigKnop'
import { useActie } from '../useActie'

// Een dienst toevoegen of wijzigen (regiomanager en clubmanager). Zonder
// medewerker is het een open dienst die het team kan oppakken.

export interface KiesMedewerker {
  id: string
  naam: string
  vestigingen: readonly Vestiging[]
}

interface Props {
  medewerkers: readonly KiesMedewerker[]
  terug: string
  /** Vaste vestiging (clubmanager); null = kiezen. */
  vestiging: Vestiging | null
  datum: string
  /** Begintijd vooraf (klik in de agenda). */
  begin?: string
  /** Eindtijd vooraf (getrokken in de agenda). */
  eind?: string
  dienst?: { id: string; vestiging: Vestiging; datum: string; begin: string; eind: string; medewerkerId: string | null; notitie: string | null; uurStatus: 'gepland' | 'doorgegeven' | 'verwerkt' }
  /** De pagina Uren, om vaste uren eerst terug te zetten. */
  urenHref: string
}

export function DienstFormulier({ medewerkers, terug, vestiging, datum, begin, eind, dienst, urenHref }: Props) {
  const vast = dienst?.uurStatus === 'verwerkt'
  // Na een klik in de agenda: standaard 4 uur, hooguit tot 23:00.
  const eindStandaard = eind ?? (begin ? minutenNaarTijd(Math.min(23 * 60, tijdNaarMinuten(begin) + 240)) : '14:00')
  const router = useRouter()
  const { doe, bezig, fout } = useActie('rooster')
  const [vest, setVest] = useState<Vestiging>(dienst?.vestiging ?? vestiging ?? 'someren')
  const eigen = medewerkers.filter((m) => m.vestigingen.includes(vest))
  const anderen = medewerkers.filter((m) => !m.vestigingen.includes(vest))

  async function opslaan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const gegevens = {
      id: dienst?.id,
      vestiging: vest,
      datum: f.get('datum'),
      begin: f.get('begin'),
      eind: f.get('eind'),
      medewerkerId: f.get('medewerker') || null,
      notitie: f.get('notitie'),
      weken: f.get('weken'),
    }
    if (await doe(dienst ? 'wijzig' : 'nieuw', gegevens)) router.push(terug)
  }

  async function verwijder() {
    if (!dienst) return
    if (await doe('verwijder', { id: dienst.id })) router.push(terug)
  }

  return (
    <form className="ptd-form pa-paneel" onSubmit={(e) => void opslaan(e)} aria-labelledby="pa-dienst-kop">
      <h2 id="pa-dienst-kop">{dienst ? 'Dienst wijzigen' : 'Dienst toevoegen'}</h2>
      {vast ? (
        <p className="ptd-hint">De uren van deze dienst zijn al verwerkt, daarom ligt de dienst vast. Klopt er iets niet, dan zet de regiomanager de uren eerst terug bij <Link href={urenHref}>Uren</Link>.</p>
      ) : dienst?.uurStatus === 'doorgegeven' ? (
        <p className="ptd-hint">Voor deze dienst zijn al uren doorgegeven. Wijzig je de medewerker, dag of tijd, dan moeten die opnieuw.</p>
      ) : null}
      <fieldset className="pa-velden pa-veldset" disabled={vast}>
        <legend className="sr-only">Gegevens van de dienst</legend>
        <label className="ptd-veld">
          <span>Vestiging</span>
          <select className="ptd-invoer" value={vest} onChange={(e) => setVest(e.target.value as Vestiging)} disabled={vestiging !== null}>
            {VESTIGINGEN.map((v) => <option key={v} value={v}>{VESTIGING_LABEL[v]}</option>)}
          </select>
        </label>
        <label className="ptd-veld">
          <span>Datum</span>
          <input className="ptd-invoer" type="date" name="datum" required defaultValue={dienst?.datum ?? datum} />
        </label>
        <label className="ptd-veld">
          <span>Van</span>
          <input className="ptd-invoer" type="time" name="begin" required step={900} defaultValue={dienst?.begin ?? begin ?? '08:00'} />
        </label>
        <label className="ptd-veld">
          <span>Tot</span>
          <input className="ptd-invoer" type="time" name="eind" required step={900} defaultValue={dienst?.eind ?? eindStandaard} />
        </label>
        <label className="ptd-veld pa-veld-breed">
          <span>Medewerker</span>
          <select className="ptd-invoer" name="medewerker" defaultValue={dienst?.medewerkerId ?? ''}>
            <option value="">Open dienst (nog niemand)</option>
            {eigen.length > 0 ? (
              <optgroup label={VESTIGING_LABEL[vest]}>
                {eigen.map((m) => <option key={m.id} value={m.id}>{m.naam}</option>)}
              </optgroup>
            ) : null}
            {anderen.length > 0 ? (
              <optgroup label="Andere vestigingen">
                {anderen.map((m) => <option key={m.id} value={m.id}>{m.naam}</option>)}
              </optgroup>
            ) : null}
          </select>
        </label>
        <label className="ptd-veld pa-veld-breed">
          <span>Notitie (optioneel)</span>
          <input className="ptd-invoer" name="notitie" maxLength={300} defaultValue={dienst?.notitie ?? ''} placeholder="Bijvoorbeeld: opening, afsluiten, intake om 10:00" />
        </label>
        {!dienst ? (
          <label className="ptd-veld">
            <span>Herhalen</span>
            <select className="ptd-invoer" name="weken" defaultValue="1">
              <option value="1">Alleen deze week</option>
              {[2, 4, 8, 12].map((n) => <option key={n} value={n}>{n} weken, zelfde dag en tijd</option>)}
            </select>
          </label>
        ) : null}
      </fieldset>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      <div className="ptd-acties">
        {vast ? null : <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Opslaan…' : 'Opslaan'}</button>}
        <Link className="ptd-knop" href={terug}>{vast ? 'Terug naar het rooster' : 'Annuleren'}</Link>
        {dienst && !vast ? (
          <BevestigKnop label="Verwijderen" className="ptd-tekstknop pa-gevaar" bevestig="Verwijderen" onBevestig={verwijder} bezig={bezig}
            vraag={dienst.uurStatus === 'doorgegeven' ? 'Dienst en doorgegeven uren verwijderen?' : 'Deze dienst verwijderen?'} />
        ) : null}
      </div>
    </form>
  )
}
