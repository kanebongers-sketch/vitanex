import { urenTekst } from '@/lib/personeel/rooster'
import type { UrenDienst } from '@/lib/personeel/rooster-opslag'
import { dagDatum } from '@/lib/personeel/tijd'
import { gewerktMin, magDoorgeven, urenVast } from '@/lib/personeel/uren'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { UrenRegel } from './UrenActies'
import { formulierDienst } from './UrenLeiding'

// De eigen diensten van een trainer met de gewerkte tijden. Doorgeven is klaar,
// niemand hoeft het goed te keuren; verbeteren kan tot de uren verwerkt zijn.

function Dienst({ d, nu, teLaat }: { d: UrenDienst; nu: Date; teLaat: boolean }) {
  const mag = magDoorgeven(d, nu)
  const open = d.uurStatus === 'gepland'
  const status = d.uurStatus === 'verwerkt' ? 'Verwerkt' : !open ? 'Doorgegeven' : !mag ? 'Kan nog niet' : teLaat ? 'Te laat, geef nu door' : 'Nog doorgeven'
  return (
    <li className="pa-uren-dienst">
      <div className="pa-mens-tekst">
        <strong>{dagDatum(d.datum)}</strong>
        <span>{VESTIGING_LABEL[d.vestiging]} · <span className={!open ? 'pa-status-af' : teLaat ? 'pa-status-open' : undefined}>{status}</span></span>
      </div>
      {urenVast(d) ? (
        <small className="pa-zacht">{d.gewerktBegin ?? d.begin} tot {d.gewerktEind ?? d.eind}, {urenTekst(gewerktMin(d))} uur. Klopt er iets niet? Vraag het je clubmanager.</small>
      ) : mag ? <UrenRegel d={formulierDienst(d)} knop={open ? 'Doorgeven' : 'Bijwerken'} /> : null}
    </li>
  )
}

export function UrenTrainer({ diensten, nu, deadline, teLaat }: { diensten: readonly UrenDienst[]; nu: Date; deadline: string; teLaat: boolean }) {
  return (
    <section className="ptd-sectie" aria-labelledby="pa-mijn-kop">
      <div className="ptd-sectiekop"><h2 id="pa-mijn-kop">Jouw uren</h2><span>uiterlijk {deadline} alles doorgeven</span></div>
      <p className="ptd-hint">Vul je echte tijden in. Vanaf een week voor de 16e kun je ook de dagen doorgeven die nog komen. Loopt het toch anders, dan werk je ze bij.</p>
      {diensten.length === 0 ? <p className="ptd-hint">Geen diensten in deze periode. Zodra je bent ingepland, geef je hier je uren door.</p> : (
        <ul className="pa-mensen">{diensten.map((d) => <Dienst key={d.id} d={d} nu={nu} teLaat={teLaat} />)}</ul>
      )}
    </section>
  )
}
