'use client'

import { useId, useRef, useState, type FormEvent } from 'react'
import { MEDEWERKER_LAGEN, MEDEWERKER_LAAG_LABEL, type MedewerkerLaag } from '@/lib/personeel/invoer'
import { KLEUREN, KLEUR_LABEL, type Kleur } from '@/lib/personeel/kleuren'
import type { Medewerker } from '@/lib/personeel/rooster-opslag'
import { VESTIGINGEN, VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { useActie } from '../useActie'

// Stap 2 van de intake: iemand aan het team toevoegen, met functie en vestiging.
// Een eigenaar hoort bij alle vestigingen en kiest er geen.

interface Props {
  /** De vestiging die al aangevinkt staat (de gekozen vestiging in de intake). */
  vestiging: Vestiging | null
  /** Bestaande medewerker: dan wijzigen in plaats van toevoegen. */
  bestaand?: Medewerker
  /** Na opslaan bij wijzigen (bijvoorbeeld het formulier sluiten). */
  klaarMet?: () => void
  /** Clubmanager: alleen de eigen vestiging, geen keuzelijst. */
  vast?: Vestiging
  /** Welke functies gekozen mogen worden (clubmanager: trainer en PT'er). */
  lagen?: readonly MedewerkerLaag[]
  /** Het e-mailadres (de inlognaam) wijzigt hier alleen de regiomanager. */
  inlogVast?: boolean
}

export function MedewerkerFormulier({ vestiging, bestaand, klaarMet, vast, lagen = MEDEWERKER_LAGEN, inlogVast }: Props) {
  const { doe, bezig, fout } = useActie('team')
  const [laag, setLaag] = useState<MedewerkerLaag>(bestaand?.laag ?? lagen[0] ?? 'trainer')
  const [klaar, setKlaar] = useState<string | null>(null)
  const [email, setEmail] = useState(bestaand?.email ?? '')
  const kopId = useId()
  // De database logt iemand met een ander adres overal uit en wist het wachtwoord.
  const anderAdres = Boolean(bestaand?.email) && email.trim().toLowerCase() !== bestaand?.email?.toLowerCase()
  const formRef = useRef<HTMLFormElement>(null)

  async function opslaan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setKlaar(null)
    const f = new FormData(e.currentTarget)
    const naam = String(f.get('naam') ?? '').trim()
    const ok = await doe(bestaand ? 'wijzig' : 'nieuw', {
      id: bestaand?.id, naam, email: f.get('email'), telefoon: f.get('telefoon'), laag, kleur: f.get('kleur'),
      vestigingen: laag === 'eigenaar' ? [] : vast ? [...new Set([...(bestaand?.vestigingen ?? []), vast])] : f.getAll('vestigingen'), contracturen: f.get('contracturen'),
    })
    if (ok && bestaand) klaarMet?.()
    else if (ok) {
      formRef.current?.reset()
      setEmail('')
      setKlaar(`${naam} staat in het team.`)
    }
  }

  return (
    <form ref={formRef} className="ptd-form pa-paneel" onSubmit={(e) => void opslaan(e)} aria-labelledby={kopId}>
      <h2 id={kopId}>{bestaand ? `${bestaand.naam} wijzigen` : 'Iemand toevoegen'}</h2>
      <div className="ptd-keuzes" role="group" aria-label="Functie">
        {lagen.map((l) => (
          <button key={l} type="button" className="ptd-chip" aria-pressed={laag === l} onClick={() => setLaag(l)}>
            {MEDEWERKER_LAAG_LABEL[l]}
          </button>
        ))}
      </div>
      <div className="pa-velden">
        <label className="ptd-veld">
          <span>Naam</span>
          <input className="ptd-invoer" name="naam" required maxLength={80} autoComplete="off" defaultValue={bestaand?.naam} />
        </label>
        <label className="ptd-veld">
          <span>E-mail (optioneel)</span>
          <input className="ptd-invoer" name="email" type="email" maxLength={120} autoComplete="off" readOnly={inlogVast} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="ptd-veld">
          <span>Telefoon (optioneel)</span>
          <input className="ptd-invoer" name="telefoon" type="tel" maxLength={30} autoComplete="off" defaultValue={bestaand?.telefoon ?? ''} />
        </label>
        <label className="ptd-veld">
          <span>Contracturen per week</span>
          <input className="ptd-invoer" name="contracturen" type="number" min={0} max={60} step={0.5} inputMode="decimal" defaultValue={bestaand?.contracturen ?? ''} />
        </label>
        <label className="ptd-veld">
          <span>Kleur in het rooster</span>
          <select className="ptd-invoer" name="kleur" defaultValue={bestaand?.kleur ?? 'zand'}>
            {KLEUREN.map((k: Kleur) => <option key={k} value={k}>{KLEUR_LABEL[k]}</option>)}
          </select>
        </label>
      </div>
      {vast ? (
        <p className="ptd-hint">Werkt in {VESTIGING_LABEL[vast]}.</p>
      ) : laag === 'eigenaar' ? (
        <p className="ptd-hint">Een eigenaar ziet alle vestigingen.</p>
      ) : (
        <fieldset className="pa-velden">
          <legend className="ptd-label">Vestiging</legend>
          {VESTIGINGEN.map((v) => (
            <label key={v} className="ptd-vink">
              <input type="checkbox" name="vestigingen" value={v} defaultChecked={bestaand ? bestaand.vestigingen.includes(v) : v === vestiging} /> {VESTIGING_LABEL[v]}
            </label>
          ))}
        </fieldset>
      )}
      {inlogVast ? <p className="ptd-hint">Het e-mailadres en de functie wijzigt de regiomanager, want hiermee logt {bestaand?.naam} in.</p> : null}
      {anderAdres ? <p className="ptd-hint pa-status-open" role="status">Met een ander e-mailadres wordt {bestaand?.naam} overal uitgelogd en moet opnieuw een wachtwoord kiezen. Stuur daarna een nieuwe uitnodiging.</p> : null}
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      {klaar ? <p className="ptd-hint pa-status-af" role="status">{klaar}</p> : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : bestaand ? 'Opslaan' : 'Toevoegen'}</button>
        {bestaand && klaarMet ? <button type="button" className="ptd-knop" onClick={klaarMet}>Annuleren</button> : null}
      </div>
    </form>
  )
}
