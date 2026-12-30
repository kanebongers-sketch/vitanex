import { urenTekst } from '@/lib/personeel/rooster'
import type { UrenDienst } from '@/lib/personeel/rooster-opslag'
import { dagDatum, isBegonnen } from '@/lib/personeel/tijd'
import { gewerktMin, teruggestuurd, urenVast } from '@/lib/personeel/uren'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { UrenRegel } from './UrenActies'
import { formulierDienst } from './UrenLeiding'

// De eigen diensten van een trainer met de gewerkte tijden. Goedgekeurde uren
// zijn alleen te lezen; een dienst die nog moet beginnen heeft nog geen formulier.

const STATUS: Record<UrenDienst['uurStatus'], string> = { gepland: 'Nog doorgeven', doorgegeven: 'Wacht op goedkeuring', goedgekeurd: 'Goedgekeurd', verwerkt: 'Verwerkt' }

function Dienst({ d, nu, vandaag }: { d: UrenDienst; nu: Date; vandaag: string }) {
  const reden = teruggestuurd(d)
  const begonnen = isBegonnen(d, nu)
  const status = reden ? 'Teruggestuurd' : begonnen || d.uurStatus !== 'gepland' ? STATUS[d.uurStatus] : 'Nog niet geweest'
  return (
    <li className="pa-uren-dienst">
      <div className="pa-mens-tekst">
        <strong>{dagDatum(d.datum)} · {d.begin} tot {d.eind}</strong>
        <span>{VESTIGING_LABEL[d.vestiging]} · <span className={reden || (d.uurStatus === 'gepland' && d.datum < vandaag) ? 'pa-status-open' : undefined}>{status}</span></span>
      </div>
      {reden ? <p className="pa-teruggestuurd">{reden}. Pas de tijden aan en geef ze opnieuw door.</p> : null}
      {urenVast(d) ? (
        <small className="pa-zacht">{d.gewerktBegin ?? d.begin} tot {d.gewerktEind ?? d.eind}, {urenTekst(gewerktMin(d))} uur{d.goedgekeurdDoor ? ` · goedgekeurd door ${d.goedgekeurdDoor}` : ''}. Klopt er iets niet? Vraag het je clubmanager.</small>
      ) : begonnen ? <UrenRegel d={formulierDienst(d)} knop={d.uurStatus === 'doorgegeven' ? 'Bijwerken' : 'Doorgeven'} /> : null}
    </li>
  )
}

export function UrenTrainer({ diensten, nu, vandaag }: { diensten: readonly UrenDienst[]; nu: Date; vandaag: string }) {
  return (
    <section className="ptd-sectie" aria-labelledby="pa-mijn-kop">
      <div className="ptd-sectiekop"><h2 id="pa-mijn-kop">Jouw diensten</h2><span>vul de echte tijden in na je dienst</span></div>
      {diensten.length === 0 ? <p className="ptd-hint">Geen diensten in deze periode. Zodra je bent ingepland, geef je hier je uren door.</p> : (
        <ul className="pa-mensen">{diensten.map((d) => <Dienst key={d.id} d={d} nu={nu} vandaag={vandaag} />)}</ul>
      )}
    </section>
  )
}
