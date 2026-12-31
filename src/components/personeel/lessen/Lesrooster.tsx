import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { LESDAGEN, lesroosterUrl, type Les } from '@/lib/personeel/lessen'
import type { Lesrooster } from '@/lib/personeel/lessen-opslag'
import { appPad } from '@/lib/personeel/paden'
import { dagLang, klok } from '@/lib/personeel/taken-weergave'
import { nlDelen } from '@/lib/personeel/tijd'
import type { Vestiging } from '@/lib/personeel/vestigingen'
import './lessen.css'

// Het groepslesrooster van fitfactory.nl: vandaag als lijst (ook op de pagina
// Vandaag) en de hele week, op de pc naast elkaar en op de telefoon onder elkaar.

function Lijst({ lessen, nu }: { lessen: Les[]; nu: string | null }) {
  return (
    <ul className={nu === null ? 'pa-lessen' : 'pa-lessen pa-lessen--dag'}>
      {lessen.map((l) => {
        const bezig = nu !== null && l.begin <= nu && nu < l.eind
        return (
          <li key={`${l.begin}-${l.eind}-${l.naam}`} data-voorbij={(nu !== null && l.eind <= nu) || undefined} data-bezig={bezig || undefined}>
            <span>{l.begin} tot {l.eind}</span>
            <strong>{l.naam}{bezig ? <small> nu bezig</small> : null}</strong>
          </li>
        )
      })}
    </ul>
  )
}

/** De lessen van vandaag, met wat nu bezig is; wat voorbij is staat gedimd. */
export function LessenVandaag({ lessen, dag, nu, vestiging, link = false }: { lessen: Les[]; dag: number; nu: string; vestiging: Vestiging; link?: boolean }) {
  const vandaag = lessen.filter((l) => l.dag === dag)
  return (
    <section className="pa-paneel" aria-labelledby="pa-lessen-vandaag">
      <h2 id="pa-lessen-vandaag">Groepslessen vandaag</h2>
      {vandaag.length > 0 ? <Lijst lessen={vandaag} nu={nu} /> : <p>{lessen.length > 0 ? 'Vandaag staan er geen groepslessen op het rooster.' : 'Het rooster is nog niet opgehaald.'}</p>}
      {link ? <Link className="ptd-knop" href={appPad('lessen', vestiging)}>Hele week <ArrowRight aria-hidden size={16} /></Link> : null}
    </section>
  )
}

export function WeekLessen({ lessen, dag }: { lessen: Les[]; dag: number }) {
  return (
    <section className="ptd-sectie" aria-labelledby="pa-lessen-week">
      <div className="ptd-sectiekop"><h2 id="pa-lessen-week">Hele week</h2><span>{lessen.length} lessen per week</span></div>
      <nav className="pa-lesdagen" aria-label="Naar een dag">
        {LESDAGEN.map((naam, i) => <a key={naam} href={`#les-${naam.toLowerCase()}`} aria-label={naam} data-vandaag={dag === i + 1 || undefined}>{naam.slice(0, 2)}</a>)}
      </nav>
      <div className="pa-lesweek">
        {LESDAGEN.map((naam, i) => {
          const hier = lessen.filter((l) => l.dag === i + 1)
          return (
            <section key={naam} id={`les-${naam.toLowerCase()}`} data-vandaag={dag === i + 1 || undefined} aria-label={naam}>
              <h3>{naam}{dag === i + 1 ? <small> vandaag</small> : null}</h3>
              {hier.length > 0 ? <Lijst lessen={hier} nu={null} /> : <p className="ptd-hint">Geen lessen</p>}
            </section>
          )
        })}
      </div>
    </section>
  )
}

/** Waar het rooster vandaan komt en van wanneer het is. */
export function LessenBron({ rooster, vandaag }: { rooster: Lesrooster; vandaag: string }) {
  const url = lesroosterUrl(rooster.vestiging)
  if (!url) return null
  const op = rooster.opgehaaldOp
  const datum = op ? nlDelen(new Date(op)).datum : null
  return (
    <p className="ptd-hint">
      Komt vanzelf van <a className="ptd-tekstknop" href={url} target="_blank" rel="noreferrer">fitfactory.nl</a>
      {op && datum ? `, laatst opgehaald ${datum === vandaag ? 'vandaag' : dagLang(datum)} om ${klok(op)}.` : '.'}
      {' '}Een wijziging op de website staat hier meestal binnen een uur. Op feestdagen kan het anders zijn.
    </p>
  )
}
