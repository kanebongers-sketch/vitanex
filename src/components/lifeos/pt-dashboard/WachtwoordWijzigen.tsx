'use client'

import { useState, type FormEvent } from 'react'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { WACHTWOORD_MIN } from '@/lib/lifeos/leads/leads'
import { WachtwoordVeld } from './PinPoort'
import { leesLeeg, ptApi } from './api'

// Eigen wachtwoord wijzigen. Daarna zijn alle andere toestellen uitgelogd; dit
// toestel blijft ingelogd (de server zet een nieuwe sessie).

export function WachtwoordWijzigen({ code }: { code: string }) {
  const [oud, setOud] = useState('')
  const [nieuw, setNieuw] = useState('')
  const [herhaal, setHerhaal] = useState('')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  const [klaar, setKlaar] = useState(false)

  async function verstuur(e: FormEvent) {
    e.preventDefault()
    if (bezig) return
    if (nieuw.length < WACHTWOORD_MIN) return setFout(`Kies minstens ${WACHTWOORD_MIN} tekens.`)
    if (nieuw !== herhaal) return setFout('De twee nieuwe wachtwoorden zijn niet gelijk.')
    setBezig(true)
    setFout(null)
    const uit = await ptApi(code, 'wachtwoord', 'POST', { oud, nieuw }, leesLeeg)
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    setOud('')
    setNieuw('')
    setHerhaal('')
    setKlaar(true)
  }

  return (
    <form onSubmit={(e) => void verstuur(e)} className="ptd-form ptd-smal" aria-labelledby="ww-kop">
      <h3 id="ww-kop">Wachtwoord wijzigen</h3>
      <p className="ptd-tekst">Minstens {WACHTWOORD_MIN} tekens met een letter en een cijfer. Daarna ben je op je andere toestellen uitgelogd.</p>
      <WachtwoordVeld id="ww-oud" label="Huidig wachtwoord" waarde={oud} onWijzig={setOud} nieuw={false} />
      <WachtwoordVeld id="ww-nieuw" label="Nieuw wachtwoord" waarde={nieuw} onWijzig={setNieuw} nieuw />
      <WachtwoordVeld id="ww-herhaal" label="Herhaal nieuw wachtwoord" waarde={herhaal} onWijzig={setHerhaal} nieuw />
      <div>
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Opslaan'}</button>
      </div>
      {klaar ? <p className="ptd-tekst" role="status">Je wachtwoord is gewijzigd.</p> : null}
      {fout ? <Foutmelding bericht={fout} /> : null}
      <p className="ptd-hint">Huidig wachtwoord vergeten? Log uit en kies Wachtwoord vergeten: je krijgt een link in je mail.</p>
    </form>
  )
}
