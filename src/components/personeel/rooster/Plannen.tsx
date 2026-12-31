import Link from 'next/link'
import type { ReactNode } from 'react'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { appPad } from '@/lib/personeel/paden'
import type { RoosterBeeld } from '@/lib/personeel/rooster-pagina'
import { isTijd } from '@/lib/personeel/tijd'
import type { Zoek } from '@/lib/personeel/paden'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { DienstFormulier } from './DienstFormulier'
import { NotitieFormulier } from './NotitieFormulier'
import { PlanLijst } from './PlanLijst'
import { KopieerWeekKnop } from './RoosterActies'
import { MededelingenLijst } from './WeekDelen'

// Plannen in een gekozen club: de regiomanager overal, de clubmanager in de
// eigen club. De lijst onder het rooster, en het formulier voor een dienst of
// mededeling (via ?plan= of ?dienst=).

type Mensen = ReadonlyMap<string, RoosterBeeld['team'][number]>

export interface PlanHrefs {
  terug: string
  nieuw: (datum: string) => string
  wijzig: (id: string) => string
  notitie: string
}

export function planHrefs(terug: string, planDatum: string): PlanHrefs {
  const met = (extra: Record<string, string>) => `${terug}&${new URLSearchParams(extra).toString()}`
  return { terug, nieuw: (datum) => met({ plan: 'dienst', datum }), wijzig: (id) => met({ dienst: id }), notitie: met({ plan: 'notitie', datum: planDatum }) }
}

/** Het formulier dat het adres vraagt, of null als er niets gevraagd is. */
export function planFormulier({ beeld, vestiging, regio, zoek, datum, terug }: { beeld: RoosterBeeld; vestiging: Vestiging; regio: boolean; zoek: Zoek; datum: string; terug: string }): ReactNode {
  const dienst = typeof zoek.dienst === 'string' ? beeld.diensten.find((d) => d.id === zoek.dienst) : undefined
  if (!dienst && zoek.plan !== 'dienst' && zoek.plan !== 'notitie') return null
  const notitie = !dienst && zoek.plan === 'notitie'
  const kiesbaar = beeld.team
    // Alleen de regiomanager plant iemand uit een andere club in; wie uit dienst is staat alleen nog bij de eigen dienst.
    .filter((m) => m.id === dienst?.medewerkerId || (m.actief && m.laag !== 'eigenaar' && (regio || m.vestigingen.includes(vestiging))))
    .map((m) => ({ id: m.id, naam: m.naam, vestigingen: m.vestigingen }))
  return (
    <>
      <FfHero beeld="binnen" klein boventitel={`Rooster · ${VESTIGING_LABEL[vestiging]}`} titel={notitie ? 'Mededeling' : dienst ? 'Dienst wijzigen' : 'Dienst toevoegen'} />
      {notitie ? <NotitieFormulier vestiging={vestiging} datum={datum} terug={terug} /> : (
        <DienstFormulier medewerkers={kiesbaar} terug={terug} vestiging={vestiging} datum={dienst?.datum ?? datum} begin={isTijd(zoek.begin) ? zoek.begin : undefined} eind={isTijd(zoek.eind) ? zoek.eind : undefined}
          urenHref={appPad('uren', vestiging, { periode: dienst?.datum ?? datum })} dienst={dienst} />
      )}
    </>
  )
}

interface Props {
  beeld: RoosterBeeld
  mensen: Mensen
  vestiging: Vestiging
  week: number
  maandag: string
  dagen: readonly string[]
  planDatum: string
  hrefs: PlanHrefs
}

export function PlanSectie({ beeld, mensen, vestiging, week, maandag, dagen, planDatum, hrefs }: Props) {
  const leeg = beeld.diensten.length === 0
  return (
    <section className="ptd-sectie" aria-labelledby="pa-plan-kop">
      <div className="ptd-sectiekop"><h2 id="pa-plan-kop">Plannen</h2><span>{VESTIGING_LABEL[vestiging]}, week {week}</span></div>
      <div className="pa-rij">
        <Link className="ptd-knop ptd-knop--primair ptd-knop--klein" href={hrefs.nieuw(planDatum)}>Dienst toevoegen</Link>
        <Link className="ptd-knop ptd-knop--klein" href={hrefs.notitie}>Mededeling</Link>
        {leeg ? null : <KopieerWeekKnop key={maandag} maandag={maandag} vestiging={vestiging} />}
      </div>
      {leeg ? <p className="ptd-hint">Deze week is nog leeg. Voeg een dienst toe, of open een gevulde week en kopieer die naar de week erna.</p> : null}
      <PlanLijst diensten={beeld.diensten} medewerkers={mensen} dagen={dagen} wijzigHref={hrefs.wijzig} nieuwHref={hrefs.nieuw} />
      <MededelingenLijst notities={beeld.notities} />
    </section>
  )
}
