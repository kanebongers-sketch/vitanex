import Link from 'next/link'
import type { SupabaseClient } from '@supabase/supabase-js'
import { TAAK_SOORTEN, TAAK_SOORT_LABEL } from '@/lib/personeel/invoer'
import { achterstand, historie, moetVandaag, opMoment, takenVanVandaag, vorigeMaandagen } from '@/lib/personeel/taken'
import { haalAfsluitrondes, haalAfvinkingen, haalNotities, haalTaken } from '@/lib/personeel/taken-opslag'
import { haalTeam } from '@/lib/personeel/rooster-opslag'
import { dagenVanWeek, isoWeek, maandagVan } from '@/lib/personeel/tijd'
import { appPad } from '@/lib/personeel/paden'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { AfvinkProvider } from './AfvinkContext'
import { PersoonKiezer } from './PersoonKiezer'
import { TakenRaster } from './TakenRaster'
import { DagNotities } from './DagNotities'
import { AfsluitKnop } from './AfsluitKnop'
import { Achterstand, Historie } from './Overzicht'

// De taken van een vestiging (server): de dag of de week als raster om af te
// vinken, of het overzicht voor de clubmanager en de regiomanager.

export type Weergave = 'dag' | 'week' | 'overzicht'
const WEKEN = 4

interface Props {
  admin: SupabaseClient
  userId: string
  vestiging: Vestiging
  weergave: Weergave
  /** De dag die je ziet (dag) of een dag in de week die je ziet. */
  dag: string
  vandaag: string
  /** Mag deze laag de taken instellen (link naar Inrichten)? */
  magInstellen: boolean
}

export async function VestigingTaken({ admin, userId, vestiging, weergave, dag, vandaag, magInstellen }: Props) {
  const maandag = maandagVan(dag)
  const week = dagenVanWeek(maandag)
  const maandagen = vorigeMaandagen(maandag, WEKEN)
  const van = weergave === 'overzicht' ? maandagen[0] : maandag
  const taken = await haalTaken(admin, userId, vestiging)
  const [vinkjes, notities, rondes, team] = await Promise.all([
    taken ? haalAfvinkingen(admin, userId, taken, van, week[6]) : null,
    haalNotities(admin, userId, vestiging, weergave === 'overzicht' ? maandag : dag, weergave === 'overzicht' ? week[6] : dag),
    haalAfsluitrondes(admin, userId, vestiging, maandag, week[6]),
    haalTeam(admin, userId),
  ])
  if (!taken || !vinkjes || !notities || !rondes) return <Foutmelding bericht="De taken konden niet geladen worden. Vernieuw de pagina." />

  if (taken.length === 0) {
    return (
      <section className="pa-leeg">
        <h2>Nog geen taken in {VESTIGING_LABEL[vestiging]}</h2>
        <p>Zet de dagelijkse taken, de afsluitronde en het poetsrooster klaar, of neem de lijst van een andere vestiging over.</p>
        {magInstellen ? <Link className="ptd-knop ptd-knop--primair" href={appPad('inrichten', 'regio', vestiging, { stap: 'taken' })}>Taken instellen</Link> : null}
      </section>
    )
  }

  if (weergave === 'overzicht') {
    const regels = achterstand(taken, vinkjes, week, vandaag)
    const verstreken = week.filter((d) => d < vandaag).length
    return (
      <>
        <div className="ptd-tegels">
          <Tegel getal={String(regels.filter((r) => r.gemisteDagen.length > 0).reduce((s, r) => s + r.tekort, 0))} label="Gemist" uitleg="vaste taken niet gedaan deze week" />
          <Tegel getal={String(regels.filter((r) => r.gemisteDagen.length === 0).length)} label="Achter" uitleg="poetstaken onder het minimum" />
          <Tegel getal={`${rondes.filter((r) => r.datum < vandaag).length}/${verstreken}`} label="Afgesloten" uitleg="afsluitrondes afgemeld" accent />
          <Tegel getal={String(notities.length)} label="Notities" uitleg="deze week" />
        </div>
        <section className="ptd-sectie" aria-labelledby="pa-achter-kop">
          <div className="ptd-sectiekop"><h2 id="pa-achter-kop">Niet gedaan</h2><span>vandaag telt nog niet mee</span></div>
          <Achterstand regels={regels} />
        </section>
        <section className="ptd-sectie" aria-labelledby="pa-historie-kop">
          <div className="ptd-sectiekop"><h2 id="pa-historie-kop">Laatste {WEKEN} weken</h2><span>hoe vaak gedaan tegenover het minimum</span></div>
          <Historie rijen={historie(taken, vinkjes, maandagen)} weekNummers={maandagen.map((m) => isoWeek(m).week)} />
        </section>
      </>
    )
  }

  const dagen = weergave === 'dag' ? [dag] : week
  const items = takenVanVandaag(taken, vinkjes, week, vandaag)
  const medewerkers = (team ?? []).filter((m) => m.laag !== 'eigenaar' && m.vestigingen.includes(vestiging)).map((m) => ({ id: m.id, naam: m.naam }))
  return (
    <AfvinkProvider key={`${vestiging}-${maandag}`} vestiging={vestiging} vandaag={vandaag} medewerkers={medewerkers} begin={vinkjes}>
      {week.includes(vandaag) ? <p className="ptd-hint">Vandaag nog te doen: <strong>{moetVandaag(items)}</strong> {moetVandaag(items) === 1 ? 'taak' : 'taken'}.</p> : null}
      <PersoonKiezer />
      {TAAK_SOORTEN.map((s) => (
        <TakenRaster key={s} titel={TAAK_SOORT_LABEL[s]} taken={opMoment(taken.filter((t) => t.soort === s))} dagen={dagen} />
      ))}
      {weergave === 'dag' ? <DagNotities datum={dag} notities={notities} /> : null}
      {weergave === 'dag' && dag === vandaag ? <AfsluitKnop taken={taken} dagen={week} ronde={rondes.find((r) => r.datum === vandaag) ?? null} /> : null}
    </AfvinkProvider>
  )
}
