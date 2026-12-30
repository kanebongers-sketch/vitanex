'use client'

import { useMemo, useState } from 'react'
import { DoorClosed } from 'lucide-react'
import { afsluitStand, takenVanVandaag, type Taak } from '@/lib/personeel/taken'
import type { Afsluitronde } from '@/lib/personeel/taken-opslag'
import { klok } from '@/lib/personeel/taken-weergave'
import { useActie } from '../useActie'
import { PERSOON_VELD_ID, useAfvinken } from './AfvinkContext'

// De afsluitronde: "Afsluitronde klaar" legt vast wie er afsloot en hoe laat,
// en hoeveel afsluittaken er nog open stonden. Staat er nog iets open, dan
// vraagt de knop eerst of het toch klaar is. Overgenomen uit AI Your Gym.

export function AfsluitKnop({ taken, dagen, ronde }: { taken: Taak[]; dagen: string[]; ronde: Afsluitronde | null }) {
  const { afvinkingen, vandaag, persoon, eigen, kiesPersoon, vestiging, meld } = useAfvinken()
  const { doe, bezig, fout } = useActie('taken')
  const [bevestig, setBevestig] = useState(false)
  const stand = useMemo(() => afsluitStand(takenVanVandaag(taken, afvinkingen, dagen, vandaag)), [taken, afvinkingen, dagen, vandaag])
  if (stand.totaal === 0) return null
  const open = stand.totaal - stand.klaar

  async function klaar() {
    if (!persoon) {
      meld('Kies eerst wie er afsluit.')
      document.getElementById(PERSOON_VELD_ID)?.focus()
      return
    }
    if (!eigen) kiesPersoon(persoon)
    if (open > 0 && !bevestig) return setBevestig(true)
    if (await doe('afsluitronde', { vestiging, naam: persoon.naam, medewerkerId: persoon.medewerkerId })) setBevestig(false)
  }

  return (
    <section className="pa-paneel pa-afsluit" aria-labelledby="pa-afsluit-kop" data-klaar={ronde ? '' : undefined}>
      <div className="ptd-sectiekop">
        <h3 id="pa-afsluit-kop">Afsluitronde</h3>
        <span>{stand.klaar} van {stand.totaal} gedaan</span>
      </div>
      <div aria-live="polite">
        {ronde ? (
          <p className="ptd-hint">
            Afgemeld door <strong>{ronde.door}</strong> om {klok(ronde.op)}
            {ronde.openTaken > 0 ? `, met ${ronde.openTaken} ${ronde.openTaken === 1 ? 'taak' : 'taken'} nog open.` : ', alles af.'}
          </p>
        ) : null}
        {bevestig ? <p className="ptd-fout" role="alert">Er {open === 1 ? 'staat nog 1 taak' : `staan nog ${open} taken`} open. Toch afsluiten?</p> : null}
        {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      </div>
      <div className="ptd-acties">
        {bevestig ? <button type="button" className="ptd-knop" onClick={() => setBevestig(false)}>Terug</button> : null}
        <button type="button" className="ptd-knop ptd-knop--primair" onClick={() => void klaar()} disabled={bezig}>
          <DoorClosed size={18} aria-hidden /> {bezig ? 'Bezig…' : bevestig ? 'Ja, afsluitronde klaar' : ronde ? 'Opnieuw afmelden' : 'Afsluitronde klaar'}
        </button>
      </div>
    </section>
  )
}
