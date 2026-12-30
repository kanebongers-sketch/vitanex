import Link from 'next/link'
import type { StapStand } from '@/lib/personeel/inrichten'
import { MEDEWERKER_LAAG_LABEL, TAAK_SOORTEN, TAAK_SOORT_LABEL } from '@/lib/personeel/invoer'
import type { Medewerker } from '@/lib/personeel/rooster-opslag'
import { opMoment, type Taak } from '@/lib/personeel/taken'
import { VESTIGINGEN, VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { TaakRij } from './TaakRij'
import { WegKnop } from './WegKnop'

// De lijsten in de intake (server): vestigingen met hun stand, het team van een
// vestiging en de taken van een vestiging per soort.

export function VestigingKeuze({ stand, gekozen, href, telling }: {
  stand: StapStand
  gekozen: Vestiging
  href: (v: Vestiging) => string
  telling?: (v: Vestiging) => string
}) {
  return (
    <nav aria-label="Vestiging">
      <ul className="pa-kaarten pa-kaarten--klein">
        {VESTIGINGEN.map((v) => {
          const open = stand.open[v]
          return (
            <li key={v}>
              <Link href={href(v)} className="pa-kaart" aria-current={v === gekozen ? 'page' : undefined} style={v === gekozen ? { borderColor: 'var(--brand)' } : undefined}>
                <strong>{VESTIGING_LABEL[v]}</strong>
                <small className={open ? 'pa-status-open' : 'pa-status-af'}>{[open ?? 'Klaar', telling?.(v)].filter(Boolean).join(' · ')}</small>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export function TeamLijst({ team, vestiging }: { team: Medewerker[]; vestiging: Vestiging }) {
  const hier = team.filter((m) => m.laag === 'eigenaar' || m.vestigingen.includes(vestiging))
  if (hier.length === 0) return <p className="ptd-hint">Nog niemand in {VESTIGING_LABEL[vestiging]}. Voeg hieronder de eerste medewerker toe.</p>
  return (
    <ul className="ptd-lijst">
      {hier.map((m) => (
        <li key={m.id} className="pa-taak-rij">
          <span>
            <strong>{m.naam}</strong>{' '}
            <small>{MEDEWERKER_LAAG_LABEL[m.laag]}{m.laag !== 'eigenaar' && m.vestigingen.length > 1 ? ` · ook ${m.vestigingen.filter((v) => v !== vestiging).map((v) => VESTIGING_LABEL[v]).join(', ')}` : ''}</small>
          </span>
          <WegKnop onderdeel="team" actie="uitDienst" id={m.id} label="Uit dienst" vraag={`${m.naam} uit dienst zetten? Geplande diensten vanaf vandaag worden open.`} />
        </li>
      ))}
    </ul>
  )
}

export function TakenLijst({ taken, vestiging }: { taken: Taak[]; vestiging: Vestiging }) {
  const hier = taken.filter((t) => t.vestiging === vestiging)
  if (hier.length === 0) return <p className="ptd-hint">{VESTIGING_LABEL[vestiging]} heeft nog geen taken. Voeg hieronder de eerste toe.</p>
  return (
    <>
      {TAAK_SOORTEN.map((s) => {
        const lijst = opMoment(hier.filter((t) => t.soort === s))
        if (lijst.length === 0) return null
        return (
          <section key={s} className="ptd-sectie" aria-label={TAAK_SOORT_LABEL[s]}>
            <div className="ptd-sectiekop"><h3>{TAAK_SOORT_LABEL[s]}</h3><span>{lijst.length}</span></div>
            <ul className="ptd-lijst">
              {lijst.map((t) => <TaakRij key={t.id} taak={t} />)}
            </ul>
          </section>
        )
      })}
    </>
  )
}
