import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { wieBenJij } from '@/lib/personeel/afscherming'
import { appPad } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { isSchakelbaar, staatUit } from '@/lib/personeel/instellingen'
import { ONDERDEEL, type Onderdeel } from '@/lib/personeel/lagen'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { haalRooster, type Medewerker } from '@/lib/personeel/rooster-opslag'
import { isAfwezig, isOpen, type WeekDienst } from '@/lib/personeel/rooster'
import { afsluitStand, takenDag, takenVanVandaag, tellerStanden, TELLERS, TELLER_LABEL, type Afvinking, type Taak } from '@/lib/personeel/taken'
import { haalAfvinkingen, haalTaken } from '@/lib/personeel/taken-opslag'
import { haalAfwezigheid } from '@/lib/personeel/afwezig-opslag'
import { deelIn, vanVestiging } from '@/lib/personeel/afwezig'
import { lesroosterUrl } from '@/lib/personeel/lessen'
import { haalLesroosters } from '@/lib/personeel/lessen-opslag'
import { dagenVanWeek, isoWeekdag, maandagVan, nlDelen, plusDagen } from '@/lib/personeel/tijd'
import { dagLang } from '@/lib/personeel/taken-weergave'
import { feestdagOp, komendeFeestdagen } from '@/lib/personeel/feestdagen'
import '@/components/personeel/taken-clubzaken.css'
import { BelClubmanager } from '@/components/personeel/afwezig/BelClubmanager'
import { Schil } from '@/components/personeel/Schil'
import { Verversen } from '@/components/personeel/Verversen'
import { EigenDienst, Mededelingen, PerVestiging, TakenPaneel, WieWerkt, type Stand } from '@/components/personeel/VandaagDelen'
import { LessenVandaag } from '@/components/personeel/lessen/Lesrooster'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'

// /testomgeving (alle clubs) en /testomgeving/<club>: Vandaag, uit de eigen
// gegevens. De volgorde volgt het werk: een trainer ziet eerst de eigen dienst,
// de clubcomputer eerst de taken, de leiding eerst de cijfers. Alleen de leiding
// ziet hoeveel mensen er ziek zijn.

export const metadata: Metadata = { title: 'Vandaag' }

/** Hoe ver een trainer vooruit kijkt voor de volgende dienst. */
const VOORUIT = 14

function standVan(v: Vestiging | null, diensten: readonly WeekDienst[], taken: readonly Taak[], vinkjes: readonly Afvinking[], dag: string, vandaag: string): Stand {
  const hier = diensten.filter((d) => d.datum === vandaag && (!v || d.vestiging === v) && !isAfwezig(d))
  const t = takenVanVandaag(taken.filter((x) => !v || x.vestiging === v), vinkjes, dagenVanWeek(maandagVan(dag)), dag)
  return {
    werk: hier.filter((d) => !isOpen(d)).sort((a, b) => a.begin.localeCompare(b.begin)),
    open: hier.filter(isOpen).length,
    tellers: tellerStanden(t),
    afsluit: afsluitStand(t),
  }
}

function LinkTegel({ naar, club, ...tegel }: { naar: Onderdeel; club: Vestiging | null; getal: string; label: string; uitleg: string; accent?: boolean }) {
  return <Link className="pa-tegel-link" href={appPad(naar, club)}><Tegel {...tegel} /></Link>
}

export default async function TestVandaag(props: PaginaProps) {
  const { toegang, sessie, laag, club, vestiging, zoek } = await openPagina(props, null)
  const moment = new Date()
  const { datum: vandaag, tijd: nu } = nlDelen(moment)
  // Na middernacht hoort de takenlijst nog bij de avond ervoor, net als op de pagina Taken.
  const dag = takenDag(moment)
  const week = dagenVanWeek(maandagVan(dag))
  const trainer = laag === 'trainer'
  const leiding = laag === 'regio' || laag === 'clubmanager'
  const admin = createLifeosAdminClient()
  const uid = lifeosUserId()
  const [rooster, taken, afw, lesroosters] = await Promise.all([
    // Een trainer kan ook in een andere club staan; daarvan blijft hieronder alleen de eigen dienst over.
    haalRooster(admin, uid, vandaag, plusDagen(vandaag, trainer ? VOORUIT : 1), trainer ? null : vestiging),
    haalTaken(admin, uid, vestiging),
    leiding ? haalAfwezigheid(admin, uid, vandaag) : [],
    vestiging && lesroosterUrl(vestiging) && !staatUit(toegang.uit, vestiging, 'lessen') ? haalLesroosters(admin, uid, [vestiging]) : null,
  ])
  const vinkjes = taken ? await haalAfvinkingen(admin, uid, taken, week[0], week[6]) : null
  if (!rooster || !taken || !vinkjes || !afw) {
    return <Schil toegang={toegang} actief={null} club={club}><Foutmelding bericht="Vandaag kon niet geladen worden. Vernieuw de pagina." /></Schil>
  }

  const team = rooster.medewerkers
  const mensen = new Map<string, Medewerker>(team.map((m) => [m.id, m]))
  const vanClub = team.filter((m) => m.laag !== 'eigenaar' && vestiging !== null && m.vestigingen.includes(vestiging))
  const metDienst = vanClub.filter((m) => rooster.diensten.some((d) => d.medewerkerId === m.id))
  const wie = trainer ? wieBenJij(sessie, [...metDienst, ...vanClub].map((m) => m.id), null) : null
  const eigen = wie === null ? [] : rooster.diensten
    .filter((d) => d.medewerkerId === wie && !isAfwezig(d) && (d.datum > vandaag || d.eind > nu))
    .sort((a, b) => a.datum.localeCompare(b.datum) || a.begin.localeCompare(b.begin))

  const van = (v: Vestiging | null) => standVan(v, rooster.diensten, taken, vinkjes, dag, vandaag)
  const stand = van(vestiging)
  const indeling = deelIn(vanVestiging(afw, team, vestiging), vandaag)
  // Een mededeling voor een persoon ziet alleen die persoon zelf en de leiding.
  const mededelingen = rooster.notities.filter((n) => n.datum === vandaag && n.soort === 'mededeling' && (!vestiging || n.vestiging === vestiging)
    && (leiding || n.medewerkerId === null || n.medewerkerId === wie))
  const feestdag = feestdagOp(vandaag)

  const aan = (o: Onderdeel) => !staatUit(toegang.uit, vestiging, o)
  const mededelingBlok = <Mededelingen lijst={mededelingen} metClub={vestiging === null} />
  const tegels = (
    <div className="ptd-tegels">
      {aan('rooster') ? <LinkTegel naar="rooster" club={vestiging} getal={String(stand.werk.length)} label="Diensten" uitleg="ingepland vandaag" /> : null}
      {aan('rooster') ? <LinkTegel naar="rooster" club={vestiging} getal={String(stand.open)} label="Open diensten" uitleg={stand.open > 0 ? 'nog niemand ingepland' : 'geen vandaag'} accent={stand.open > 0} /> : null}
      {aan('taken') ? TELLERS.map((t) => {
        const { af, totaal } = stand.tellers[t]
        return <LinkTegel key={t} naar="taken" club={vestiging} getal={String(totaal - af)} label={TELLER_LABEL[t]} uitleg={totaal > 0 ? `nog te doen, ${af} van ${totaal} af` : 'geen vandaag'} accent={totaal > af} />
      }) : null}
      {aan('afwezig') ? <LinkTegel naar="afwezig" club={vestiging} getal={String(indeling.ziek.length)} label="Ziek" uitleg={indeling.aanvragen.length > 0 ? `${indeling.aanvragen.length} verlof wacht op besluit` : 'nu gemeld'} /> : null}
    </div>
  )

  return (
    <Schil toegang={toegang} actief={null} club={club}>
      <Verversen />
      <div className="pa-hero-vandaag">
        <FfHero beeld="team" boventitel={vestiging ? VESTIGING_LABEL[vestiging] : 'Alle vestigingen'} titel="Vandaag">
          <p className="ff-hero-sub pa-datum">{dagLang(vandaag)}{feestdag ? `, ${feestdag}` : ''}</p>
        </FfHero>
      </div>

      {vestiging && isSchakelbaar(zoek.uit) && !aan(zoek.uit) ? (
        <p className="ptd-hint" role="status">
          {ONDERDEEL[zoek.uit].titel} staat uit in {VESTIGING_LABEL[vestiging]}.{' '}
          {leiding ? <Link className="ptd-tekstknop" href={appPad('instellingen', vestiging)}>Aanzetten bij Instellingen</Link> : 'Je clubmanager kan het aanzetten.'}
        </p>
      ) : null}
      {vestiging === null ? (
        <>
          {tegels}
          {mededelingBlok}
          <PerVestiging standVan={van} ziekIn={(v) => vanVestiging(indeling.ziek, team, v).length} />
        </>
      ) : trainer ? (
        <>
          <div className="pa-vandaag-twee">
            {aan('rooster') ? <EigenDienst diensten={eigen} vandaag={vandaag} vestiging={vestiging} voorbeeld={sessie.test && wie ? mensen.get(wie)?.naam ?? null : null} /> : null}
            {aan('taken') ? <TakenPaneel stand={stand} vestiging={vestiging} /> : null}
          </div>
          {mededelingBlok}
        </>
      ) : (
        <>
          {leiding ? tegels : null}
          {mededelingBlok}
          <div className="pa-vandaag-twee">
            {aan('taken') ? <TakenPaneel stand={stand} vestiging={vestiging} /> : null}
            {aan('rooster') ? <WieWerkt stand={stand} mensen={mensen} vestiging={vestiging} /> : null}
          </div>
        </>
      )}

      {vestiging && lesroosters?.[0] ? <LessenVandaag lessen={lesroosters[0].lessen} dag={isoWeekdag(vandaag)} nu={nu} vestiging={vestiging} link /> : null}

      {vestiging && trainer ? (
        <BelClubmanager vestiging={VESTIGING_LABEL[vestiging]}
          managers={team.filter((m) => m.actief && m.laag === 'clubmanager' && m.vestigingen.includes(vestiging)).map((m) => ({ id: m.id, naam: m.naam, telefoon: m.telefoon }))} />
      ) : null}

      <section className="ptd-sectie" aria-labelledby="pa-feest-kop">
        <div className="ptd-sectiekop"><h2 id="pa-feest-kop">Komende feestdagen</h2><span>openingstijden kunnen afwijken</span></div>
        <ul className="pa-feestlijst">
          {komendeFeestdagen(vandaag, 4).map((f) => (
            <li key={f.datum}><strong>{f.naam}</strong><span>{dagLang(f.datum)}</span></li>
          ))}
        </ul>
      </section>
    </Schil>
  )
}
