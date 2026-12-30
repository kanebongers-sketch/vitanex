import Link from 'next/link'
import { isOpen } from '@/lib/personeel/rooster'
import type { Medewerker, UrenDienst } from '@/lib/personeel/rooster-opslag'
import { dagDatum } from '@/lib/personeel/tijd'
import { urenVast } from '@/lib/personeel/uren'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { NeemKnop } from './RoosterActies'

// De diensten van de week als lijst om te plannen: per dienst wijzigen
// (planner) of een open dienst oppakken (trainer).

interface Props {
  diensten: readonly UrenDienst[]
  medewerkers: ReadonlyMap<string, Medewerker>
  wijzigHref?: (id: string) => string
  nieuwHref?: (datum: string) => string
  dagen: readonly string[]
  /** Trainer die open diensten kan oppakken. */
  jij?: string | null
}

function Dienst({ d, m, wijzigHref, jij }: { d: UrenDienst; m: Medewerker | undefined } & Pick<Props, 'wijzigHref' | 'jij'>) {
  return (
    <li className={`pa-plan-dienst pa-kleur-${m?.kleur ?? 'zand'}${isOpen(d) ? ' is-open' : ''}`}>
      <span className="pa-plan-tijd">{d.begin} tot {d.eind}</span>
      <span className="pa-plan-wie">{isOpen(d) ? 'Open dienst' : (m?.naam ?? 'Onbekend')}{d.uursoort !== 'werk' ? ` · ${d.uursoort}` : ''}</span>
      <small>{VESTIGING_LABEL[d.vestiging]}{d.notitie ? ` · ${d.notitie}` : ''}</small>
      {wijzigHref && urenVast(d) ? <small>Uren {d.uurStatus}, de dienst ligt vast</small> : null}
      {wijzigHref ? <Link className="ptd-knop ptd-knop--klein" href={wijzigHref(d.id)}>{urenVast(d) ? 'Bekijken' : 'Wijzigen'}</Link> : null}
      {jij && isOpen(d) ? <NeemKnop id={d.id} medewerkerId={jij} /> : null}
    </li>
  )
}

export function PlanLijst({ diensten, medewerkers, wijzigHref, nieuwHref, dagen, jij }: Props) {
  return (
    <div className="pa-plan">
      {dagen.map((dag) => {
        const vandaag = diensten.filter((d) => d.datum === dag).sort((a, b) => a.begin.localeCompare(b.begin))
        return (
          <section key={dag} className="pa-plan-dag" aria-label={dagDatum(dag)}>
            <h3>{dagDatum(dag)}</h3>
            <ul>
              {vandaag.map((d) => <Dienst key={d.id} d={d} m={d.medewerkerId ? medewerkers.get(d.medewerkerId) : undefined} wijzigHref={wijzigHref} jij={jij} />)}
              {vandaag.length === 0 ? <li className="pa-zacht pa-plan-leeg">Geen diensten</li> : null}
            </ul>
            {nieuwHref ? <Link className="ptd-tekstknop" href={nieuwHref(dag)}>+ Dienst</Link> : null}
          </section>
        )
      })}
    </div>
  )
}
