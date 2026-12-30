import type { SupabaseClient } from '@supabase/supabase-js'
import { TAAK_SOORTEN, TAAK_SOORT_LABEL } from '@/lib/personeel/invoer'
import type { Laag } from '@/lib/personeel/lagen'
import { opMoment, type Afvinking, type Taak } from '@/lib/personeel/taken'
import { achterstand, historie, vorigeMaandagen } from '@/lib/personeel/taken-overzicht'
import { haalAfsluitrondes, haalAfvinkingen, haalNotities, haalTaken, type Afsluitronde } from '@/lib/personeel/taken-opslag'
import { haalTeam, type Medewerker } from '@/lib/personeel/rooster-opslag'
import { dagenVanWeek, isoWeek, maandagVan } from '@/lib/personeel/tijd'
import type { Vestiging } from '@/lib/personeel/vestigingen'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { AfvinkProvider } from './AfvinkContext'
import type { Persoon } from './persoon-opslag'
import { PersoonKiezer } from './PersoonKiezer'
import { NogTeDoen } from './NogTeDoen'
import { TakenRaster } from './TakenRaster'
import { DagNotities } from './DagNotities'
import { AfsluitKnop } from './AfsluitKnop'
import { Achterstand, Historie } from './Overzicht'
import { TakenBeheer, TakenLeeg } from './TakenBeheer'

// De taken van een vestiging (server): de dag of de week als raster om af te
// vinken, het overzicht, of de lijst zelf beheren (clubmanager en regiomanager).

export type Weergave = 'dag' | 'week' | 'overzicht' | 'beheren'
const WEKEN = 4

interface Props {
  admin: SupabaseClient
  userId: string
  vestiging: Vestiging
  weergave: Weergave
  /** De dag die je ziet (dag) of een dag in de week die je ziet. */
  dag: string
  /** De dag van de takenlijst (tot 04:00 de vorige dag). */
  vandaag: string
  laag: Laag
  /** Het id van de medewerker met een eigen login; null = kiezen uit de lijst. */
  eigenId: string | null
  eigenNaam: string
}

function Weekoverzicht({ taken, vinkjes, rondes, notities, week, maandagen, vandaag }: {
  taken: Taak[]; vinkjes: Afvinking[]; rondes: Afsluitronde[]; notities: number; week: string[]; maandagen: string[]; vandaag: string
}) {
  const regels = achterstand(taken, vinkjes, week, vandaag)
  const verstreken = week.filter((d) => d < vandaag).length
  return (
    <>
      <div className="ptd-tegels">
        <Tegel getal={String(regels.filter((r) => r.gemisteDagen.length > 0).reduce((s, r) => s + r.tekort, 0))} label="Gemist" uitleg="vaste taken niet gedaan deze week" />
        <Tegel getal={String(regels.filter((r) => r.gemisteDagen.length === 0).length)} label="Achter" uitleg="poetstaken onder het minimum" />
        <Tegel getal={`${rondes.filter((r) => r.datum < vandaag).length}/${verstreken}`} label="Afgesloten" uitleg="afsluitrondes afgemeld" accent />
        <Tegel getal={String(notities)} label="Notities" uitleg="deze week" />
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

/** Wie er op deze club afvinkt. Met een eigen login alleen jezelf. */
function wieVinktAf(team: Medewerker[], vestiging: Vestiging, eigenId: string | null, eigenNaam: string): { eigen: Persoon | null; keuze: { id: string; naam: string }[] } {
  if (eigenId) return { eigen: { naam: team.find((m) => m.id === eigenId)?.naam ?? eigenNaam, medewerkerId: eigenId }, keuze: [] }
  return { eigen: null, keuze: team.filter((m) => m.laag !== 'eigenaar' && m.vestigingen.includes(vestiging)).map((m) => ({ id: m.id, naam: m.naam })) }
}

export async function VestigingTaken({ admin, userId, vestiging, weergave, dag, vandaag, laag, eigenId, eigenNaam }: Props) {
  const maandag = maandagVan(dag)
  const week = dagenVanWeek(maandag)
  const maandagen = vorigeMaandagen(maandag, WEKEN)
  const overzicht = weergave === 'overzicht'
  const taken = await haalTaken(admin, userId, vestiging)
  if (taken && weergave === 'beheren') return <TakenBeheer taken={taken} vestiging={vestiging} />
  if (taken?.length === 0) return <TakenLeeg vestiging={vestiging} laag={laag} />

  const [vinkjes, notities, rondes, team] = await Promise.all([
    taken ? haalAfvinkingen(admin, userId, taken, overzicht ? maandagen[0] : maandag, week[6]) : null,
    haalNotities(admin, userId, vestiging, overzicht ? maandag : dag, overzicht ? week[6] : dag),
    haalAfsluitrondes(admin, userId, vestiging, maandag, week[6]),
    haalTeam(admin, userId),
  ])
  if (!taken || !vinkjes || !notities || !rondes || !team) return <Foutmelding bericht="De taken konden niet geladen worden. Vernieuw de pagina." />
  if (overzicht) return <Weekoverzicht taken={taken} vinkjes={vinkjes} rondes={rondes} notities={notities.length} week={week} maandagen={maandagen} vandaag={vandaag} />

  const { eigen, keuze } = wieVinktAf(team, vestiging, eigenId, eigenNaam)
  return (
    <AfvinkProvider key={`${vestiging}-${maandag}`} vestiging={vestiging} vandaag={vandaag} medewerkers={keuze} eigen={eigen} begin={vinkjes}>
      {week.includes(vandaag) ? <NogTeDoen taken={taken} week={week} /> : null}
      <PersoonKiezer />
      {TAAK_SOORTEN.map((s) => (
        <TakenRaster key={s} titel={TAAK_SOORT_LABEL[s]} taken={opMoment(taken.filter((t) => t.soort === s))} dagen={weergave === 'dag' ? [dag] : week} week={week} />
      ))}
      {weergave === 'dag' ? <DagNotities datum={dag} notities={notities} /> : null}
      {weergave === 'dag' && dag === vandaag ? <AfsluitKnop taken={taken} dagen={week} ronde={rondes.find((r) => r.datum === vandaag) ?? null} /> : null}
    </AfvinkProvider>
  )
}
