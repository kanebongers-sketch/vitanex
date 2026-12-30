import { SOORT_LABEL, STATUS_LABEL, euro, isOpen, type Clubzaak } from '@/lib/personeel/clubzaken'
import { dagLang, opMoment } from '@/lib/personeel/taken-weergave'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { WegKnop } from '../inrichten/WegKnop'
import { StatusKnoppen } from './StatusKnoppen'

// Een clubzaak in de lijst (server), met knoppen voor wie hem mag afhandelen.

interface Props {
  z: Clubzaak
  handeltAf: boolean
  /** Van de eigen club: intrekken kan zolang niemand hem heeft opgepakt. */
  eigen: boolean
  metVestiging: boolean
}

export function Zaak({ z, handeltAf, eigen, metVestiging }: Props) {
  return (
    <li className={`pa-paneel pa-cz${z.urgent && isOpen(z) ? ' pa-cz--spoed' : ''}`}>
      <div className="pa-cz-kop">
        <span className="ptd-chip">{SOORT_LABEL[z.soort]}</span>
        <strong>{z.titel}</strong>
        <span className={isOpen(z) ? 'pa-status-open' : 'pa-status-af'}>{z.urgent && isOpen(z) ? 'Spoed · ' : ''}{STATUS_LABEL[z.status]}</span>
      </div>
      <p className="ptd-meta">
        {metVestiging ? `${VESTIGING_LABEL[z.vestiging]} · ` : ''}{opMoment(z.aangemaaktOp)}{z.door ? ` · ${z.door}` : ''}
        {z.bedragCent !== null ? ` · ${euro(z.bedragCent)}` : ''}{z.datum ? ` uitgegeven op ${dagLang(z.datum)}` : ''}
      </p>
      {z.omschrijving ? <p className="pa-cz-tekst">{z.omschrijving}</p> : null}
      {z.reactie ? <p className="pa-cz-reactie"><b>Reactie{z.afgehandeldDoor ? ` van ${z.afgehandeldDoor}` : ''}:</b> {z.reactie}</p> : null}
      {handeltAf ? <StatusKnoppen key={z.status} zaak={z} /> : null}
      {eigen && z.status === 'open' ? <WegKnop onderdeel="clubzaken" actie="weg" id={z.id} label="Intrekken" vraag={`"${z.titel}" intrekken?`} /> : null}
    </li>
  )
}
