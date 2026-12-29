import Link from 'next/link'
import type { WeekDienst } from '@/lib/personeel/rooster'
import { isOpen } from '@/lib/personeel/rooster'
import type { Medewerker } from '@/lib/personeel/rooster-opslag'
import { dagKort } from '@/lib/personeel/taken-weergave'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { NeemKnop } from './RoosterActies'

// De diensten van de week als lijst om te plannen: per dienst wijzigen
// (planner) of een open dienst oppakken (trainer).

interface Props {
  diensten: readonly WeekDienst[]
  medewerkers: ReadonlyMap<string, Medewerker>
  wijzigHref?: (id: string) => string
  nieuwHref?: (datum: string) => string
  dagen: readonly string[]
  /** Trainer die open diensten kan oppakken. */
  jij?: string | null
}

export function PlanLijst({ diensten, medewerkers, wijzigHref, nieuwHref, dagen, jij }: Props) {
  return (
    <div className="pa-plan">
      {dagen.map((dag) => {
        const vandaag = diensten.filter((d) => d.datum === dag).sort((a, b) => a.begin.localeCompare(b.begin))
        return (
          <section key={dag} className="pa-plan-dag" aria-label={dagKort(dag)}>
            <h3>{dagKort(dag)}</h3>
            <ul>
              {vandaag.map((d) => {
                const m = d.medewerkerId ? medewerkers.get(d.medewerkerId) : undefined
                return (
                  <li key={d.id} className={`pa-plan-dienst pa-kleur-${m?.kleur ?? 'zand'}${isOpen(d) ? ' is-open' : ''}`}>
                    <span className="pa-plan-tijd">{d.begin}–{d.eind}</span>
                    <span className="pa-plan-wie">{isOpen(d) ? 'Open dienst' : (m?.naam ?? 'Onbekend')}{d.uursoort !== 'werk' ? ` · ${d.uursoort}` : ''}</span>
                    <small>{VESTIGING_LABEL[d.vestiging]}{d.notitie ? ` · ${d.notitie}` : ''}</small>
                    {wijzigHref ? <Link className="ptd-knop ptd-knop--klein" href={wijzigHref(d.id)}>Wijzigen</Link> : null}
                    {jij && isOpen(d) ? <NeemKnop id={d.id} medewerkerId={jij} /> : null}
                  </li>
                )
              })}
              {vandaag.length === 0 ? <li className="pa-zacht pa-plan-leeg">Geen diensten</li> : null}
            </ul>
            {nieuwHref ? <Link className="ptd-tekstknop" href={nieuwHref(dag)}>+ Dienst</Link> : null}
          </section>
        )
      })}
    </div>
  )
}
