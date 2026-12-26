import Link from 'next/link'
import { Plus } from 'lucide-react'
import type { PtOverzicht } from '@/lib/lifeos/pt-dashboard/overzicht'
import type { DoelenWeergave } from '@/lib/lifeos/pt-dashboard/doelen'
import { Tegel } from './Tegel'
import { DoelVoortgang } from './DoelVoortgang'

// Home, onderaan: hoe sta je ervoor (cijfers en de doelen van Kane). Wat vandaag
// moet staat in "Te doen" (TeDoenLijst); de grafieken staan bij Groei. Puur.

interface Props {
  o: PtOverzicht
  /** Doelen van Kane met voortgang; leeg/null = verborgen. */
  doelen?: DoelenWeergave | null
}

export function Overzicht({ o, doelen }: Props) {
  const leeg = o.leads.totaal === 0 && o.klanten.lopend === 0
  return (
    <section className="ptd-sectie" aria-labelledby="stand-kop">
      <div className="ptd-sectiekop">
        <h2 id="stand-kop">Hoe sta je ervoor</h2>
        <span>de grafieken staan bij Groei</span>
      </div>
      {leeg ? (
        <p className="ptd-leeg">
          Welkom! Begin met je leads: iedereen die je spreekt over personal training, op de vloer, bij een intake of aan de
          telefoon. Zet ook je huidige PT-klanten erin met hun abonnement. Elke week bespreken we dit in het coachgesprek.
        </p>
      ) : null}
      <div className="ptd-tegels">
        <Tegel getal={String(o.leads.dezeWeek)} label="Leads deze week" uitleg={`${o.leads.dezeMaand} deze maand`} />
        <Tegel getal={String(o.leads.open)} label="Open leads" uitleg={o.teLaat.length > 0 ? `${o.teLaat.length} opvolging te laat` : 'niets te laat'} />
        <Tegel
          getal={String(o.leads.klant)}
          label="Klant geworden"
          uitleg={o.leads.conversie === null ? 'nog geen leads' : `${o.leads.conversie}% van alle leads${o.leads.succes === null ? '' : ` · ${o.leads.succes}% van de afgesloten`}`}
          accent
        />
        <Tegel getal={String(o.klanten.lopend)} label="Lopende klanten" uitleg={`${o.klanten.sessiesPerWeek} sessies per week`} />
      </div>
      {doelen ? <DoelVoortgang weergave={doelen} /> : null}
    </section>
  )
}

/** De twee knoppen die een PT'er het vaakst nodig heeft, bovenaan Home. */
export function SnelleKnoppen({ code }: { code: string }) {
  return (
    <div className="ptd-acties">
      <Link className="ptd-knop ptd-knop--primair" href={`/${code}/lead?nieuw=1`}><Plus size={18} aria-hidden /> Lead invullen</Link>
      <Link className="ptd-knop" href={`/${code}/klanten?nieuw=1`}><Plus size={18} aria-hidden /> Klant toevoegen</Link>
    </div>
  )
}
