import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { zichtbareVestigingen } from '@/lib/personeel/afscherming'
import { appPad } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { dagenVanWeek, maandagUitWeekParam, plusDagen, weekParam, isoWeek } from '@/lib/personeel/tijd'
import { LAAG_LABEL, ONDERDEEL, type Laag } from '@/lib/personeel/lagen'
import { VESTIGINGEN, VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { bezetting, isOpen, perDag, urenPerMedewerker, urenTekst, weekCijfers } from '@/lib/personeel/rooster'
import { haalRoosterBeeld, type RoosterBeeld } from '@/lib/personeel/rooster-pagina'
import { filterDiensten, leesFilter, type RoosterFilter } from '@/lib/personeel/rooster-filter'
import { ruilbaar } from '@/lib/personeel/ruil-opslag'
import { Schil } from '@/components/personeel/Schil'
import { PersoonFilter } from '@/components/personeel/rooster/PersoonFilter'
import { Verversen } from '@/components/personeel/Verversen'
import { WeekRaster } from '@/components/personeel/rooster/WeekRaster'
import { BezettingTabel } from '@/components/personeel/rooster/BezettingTabel'
import { WeekAgenda } from '@/components/personeel/rooster/WeekAgenda'
import { WeekNav } from '@/components/personeel/rooster/WeekNav'
import { AfwezigLijst, UrenLijst } from '@/components/personeel/rooster/WeekDelen'
import { RuilenLeiding, RuilenTrainer } from '@/components/personeel/rooster/RuilBord'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { PlanSectie, planFormulier, planHrefs } from '@/components/personeel/rooster/Plannen'
import { PlanLijst } from '@/components/personeel/rooster/PlanLijst'
import '@/components/personeel/rooster-uren.css'

// /testomgeving/[club/]rooster: het personeelsrooster per laag, uit de eigen
// gegevens van de personeelsapp (pa_*, migratie 518).

export const metadata: Metadata = { title: 'Rooster' }

interface Keuze {
  week: string
  vestiging: Vestiging | null
  wie: string | null
  /** Alleen deze personen tonen; leeg = iedereen. */
  toon: RoosterFilter
}

function pad(k: Keuze): string {
  return appPad('rooster', k.vestiging, { week: k.week, ...(k.wie ? { wie: k.wie } : {}), ...(k.toon.length > 0 ? { toon: k.toon.join(',') } : {}) })
}

type Mensen = ReadonlyMap<string, RoosterBeeld['team'][number]>

function Tegels({ beeld, laag }: { beeld: RoosterBeeld; laag: Laag }) {
  const c = weekCijfers(beeld.diensten)
  // Een trainer ziet het hele rooster, maar de cijfers bovenaan zijn de eigen.
  const eigen = laag === 'trainer' ? weekCijfers(beeld.diensten.filter((d) => d.medewerkerId === beeld.wie)) : c
  const leiding = laag === 'regio' || laag === 'clubmanager'
  return (
    <div className="ptd-tegels">
      <Tegel getal={String(eigen.diensten - eigen.open - eigen.afwezig)} label="Diensten" uitleg={laag === 'trainer' ? 'van jou' : 'ingepland'} />
      {laag !== 'clubcomputer' ? <Tegel getal={urenTekst(eigen.minuten)} label="Uren" uitleg={laag === 'trainer' ? 'van jou' : 'ingepland'} accent /> : null}
      <Tegel getal={String(c.open)} label="Open diensten" uitleg={c.open > 0 ? 'nog niemand ingepland' : 'alles bezet'} />
      {leiding ? <Tegel getal={String(new Set(beeld.afwezig.map((a) => a.medewerkerId)).size)} label="Ziek of verlof" uitleg="medewerkers deze week" /> : null}
    </div>
  )
}

interface WeekProps {
  beeld: RoosterBeeld
  mensen: Mensen
  /** Alleen als er ook diensten uit een andere club bij staan. */
  toonVestiging: boolean
  dagen: readonly string[]
  vandaag: string
  kop: string
  waar: string
  leeg: string | null
  nieuwHref?: (dag: string) => string
  wijzigHref?: (id: string) => string
}

function Week({ beeld, mensen, toonVestiging, dagen, vandaag, kop, waar, leeg, nieuwHref, wijzigHref }: WeekProps) {
  const deel = { dagen, notities: beeld.notities, medewerkers: mensen, vandaag, toonVestiging, jij: beeld.wie }
  return (
    <section className="ptd-sectie" aria-labelledby="pa-week-kop">
      <div className="ptd-sectiekop"><h2 id="pa-week-kop">{kop}</h2><span>{waar}</span></div>
      {leeg && beeld.diensten.length === 0 && beeld.notities.length === 0 ? <p className="pa-leeg">{leeg}</p> : (
        <>
          <div className="pa-alleen-pc"><WeekAgenda {...deel} diensten={beeld.diensten} nieuwHref={nieuwHref} wijzigHref={wijzigHref} /></div>
          <div className="pa-alleen-tel"><WeekRaster {...deel} perDag={perDag(beeld.diensten, dagen)} /></div>
        </>
      )}
    </section>
  )
}

function OpenDiensten({ beeld, mensen, dagen, wie }: { beeld: RoosterBeeld; mensen: Mensen; dagen: readonly string[]; wie: string }) {
  const open = beeld.diensten.filter(isOpen)
  if (open.length === 0) return null
  return (
    <section className="ptd-sectie" aria-labelledby="pa-open-kop">
      <div className="ptd-sectiekop"><h2 id="pa-open-kop">Open diensten</h2><span>pak er een op</span></div>
      <PlanLijst diensten={open} medewerkers={mensen} dagen={dagen.filter((d) => open.some((x) => x.datum === d))} jij={wie} />
    </section>
  )
}

function leegTekst(club: string): string {
  return `Er staan deze week nog geen diensten in ${club}. Kijk een week verder of vraag het de clubmanager.`
}

function Kiezers({ beeld, keuze, laag, maandag, vandaag, test }: { beeld: RoosterBeeld; keuze: Keuze; laag: Laag; maandag: string; vandaag: string; test: boolean }) {
  const naarWeek = (dag: string) => pad({ ...keuze, week: weekParam(dag) })
  return (
    <div className="pa-kiezers">
      <WeekNav week={isoWeek(maandag).week} vorige={naarWeek(plusDagen(maandag, -7))} volgende={naarWeek(plusDagen(maandag, 7))} nu={weekParam(vandaag) !== keuze.week ? naarWeek(vandaag) : null} />
      {laag === 'trainer' && test ? (
        <nav className="pa-rij" aria-label="Bekijk als medewerker">
          {beeld.vanClub.map((m) => (
            <Link key={m.id} className="ptd-chip" href={pad({ ...keuze, wie: m.id })} aria-current={m.id === beeld.wie ? 'true' : undefined}>{m.naam}</Link>
          ))}
        </nav>
      ) : null}
    </div>
  )
}

function Bezetting({ beeld, dagen, vandaag, keuze }: { beeld: RoosterBeeld; dagen: readonly string[]; vandaag: string; keuze: Keuze }) {
  return (
    <section className="ptd-sectie" aria-labelledby="pa-bez-kop">
      <div className="ptd-sectiekop"><h2 id="pa-bez-kop">Bezetting</h2><span>diensten per vestiging en dag, klik voor de week</span></div>
      <BezettingTabel dagen={dagen} rijen={bezetting(beeld.diensten, VESTIGINGEN, dagen)} vandaag={vandaag} hrefVestiging={(v) => pad({ ...keuze, vestiging: v })} />
    </section>
  )
}

function OnderRooster({ beeld, mensen, laag, vestiging, dagen, clubs, nu }: { beeld: RoosterBeeld; mensen: Mensen; laag: Laag; vestiging: Vestiging | null; dagen: readonly string[]; clubs: readonly Vestiging[]; nu: Date }) {
  const { wie } = beeld
  if (laag === 'trainer' && wie) {
    return (
      <>
        <OpenDiensten beeld={beeld} mensen={mensen} dagen={dagen} wie={wie} />
        <RuilenTrainer jij={wie} ruilen={beeld.ruilen} mensen={mensen} eigen={beeld.diensten.filter((d) => clubs.includes(d.vestiging) && ruilbaar(d, wie, nu))} />
        <UrenLijst uren={urenPerMedewerker(beeld.diensten.filter((d) => d.vestiging === vestiging))} mensen={mensen} />
      </>
    )
  }
  if (laag !== 'regio' && laag !== 'clubmanager') return null
  return (
    <>
      <RuilenLeiding ruilen={beeld.ruilen} mensen={mensen} />
      <AfwezigLijst lijst={beeld.afwezig} mensen={mensen} />
      <UrenLijst uren={urenPerMedewerker(beeld.diensten)} mensen={mensen} />
    </>
  )
}

export default async function TestRooster(props: PaginaProps) {
  const { toegang, sessie, laag, club, vestiging, zoek } = await openPagina(props, 'rooster')
  const nu = new Date()
  const vandaag = dagSleutelNl(nu)
  const maandag = maandagUitWeekParam(zoek.week, vandaag)
  const dagen = dagenVanWeek(maandag)
  const beeld = await haalRoosterBeeld(createLifeosAdminClient(), lifeosUserId(), { sessie, vestiging, maandag, vandaag, nu, gevraagd: Array.isArray(zoek.wie) ? zoek.wie[0] : zoek.wie })
  if (!beeld) {
    return <Schil toegang={toegang} actief="rooster" club={club}><Foutmelding bericht="Het rooster kon niet geladen worden. Vernieuw de pagina." /></Schil>
  }

  const mensen: Mensen = new Map(beeld.team.map((m) => [m.id, m]))
  // Wie van de club een dienst heeft deze week, of al gekozen is, staat in het filter.
  const inWeek = new Set(beeld.diensten.map((d) => d.medewerkerId))
  const gevraagd = typeof zoek.toon === 'string' ? zoek.toon.split(',') : []
  const kiesbaar = beeld.team.filter((m) => inWeek.has(m.id) || (gevraagd.includes(m.id) && beeld.vanClub.includes(m)))
  const keuze: Keuze = { week: weekParam(maandag), vestiging, wie: sessie.test ? beeld.wie : null, toon: leesFilter(zoek.toon, kiesbaar.map((m) => m.id)) }
  const { week } = isoWeek(maandag)
  const clubs = zichtbareVestigingen(sessie)
  const clubNaam = vestiging ? VESTIGING_LABEL[vestiging] : ''
  const planDatum = typeof zoek.datum === 'string' && dagen.includes(zoek.datum) ? zoek.datum : (dagen.includes(vandaag) ? vandaag : maandag)
  const plant = (laag === 'regio' || laag === 'clubmanager') && vestiging !== null
  const hrefs = planHrefs(pad(keuze), planDatum)
  const formulier = plant ? planFormulier({ beeld, vestiging, regio: laag === 'regio', zoek, datum: planDatum, terug: hrefs.terug }) : null
  if (formulier) return <Schil toegang={toegang} actief="rooster" club={club}>{formulier}</Schil>

  return (
    <Schil toegang={toegang} actief="rooster" club={club} clubHref={(v) => pad({ ...keuze, vestiging: v, toon: [] })}>
      {plant ? null : <Verversen />}
      <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={vestiging ? `Rooster ${clubNaam}` : 'Rooster'}>
        <p className="ff-hero-sub">{ONDERDEEL.rooster.perLaag[laag]}</p>
      </FfHero>
      <Kiezers beeld={beeld} keuze={keuze} laag={laag} maandag={maandag} vandaag={vandaag} test={sessie.test === true} />
      <Tegels beeld={beeld} laag={laag} />
      {laag === 'regio' && !vestiging ? <Bezetting beeld={beeld} dagen={dagen} vandaag={vandaag} keuze={keuze} /> : (
        <>
        <PersoonFilter mensen={kiesbaar} filter={keuze.toon} open={beeld.diensten.filter(isOpen).length} href={(toon) => pad({ ...keuze, toon })} />
        <Week beeld={{ ...beeld, diensten: filterDiensten(beeld.diensten, keuze.toon) }} mensen={mensen} toonVestiging={laag === 'trainer' && beeld.diensten.some((d) => d.vestiging !== vestiging)} vandaag={vandaag} dagen={dagen}
          kop={`Week ${week}`}
          waar={laag === 'trainer' ? `${clubNaam}, jouw diensten hebben een rand` : clubNaam}
          leeg={plant || keuze.toon.length > 0 ? null : leegTekst(clubNaam)} nieuwHref={plant ? hrefs.nieuw : undefined} wijzigHref={plant ? hrefs.wijzig : undefined} />
        </>
      )}
      {plant ? <PlanSectie beeld={beeld} mensen={mensen} vestiging={vestiging} week={week} maandag={maandag} dagen={dagen} planDatum={planDatum} hrefs={hrefs} /> : null}
      <OnderRooster beeld={beeld} mensen={mensen} laag={laag} vestiging={vestiging} dagen={dagen} clubs={clubs} nu={nu} />
    </Schil>
  )
}
