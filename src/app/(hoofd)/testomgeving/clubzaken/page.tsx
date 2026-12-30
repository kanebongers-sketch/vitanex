import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { magAfhandelen } from '@/lib/personeel/afscherming'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { SOORTEN, SOORT_LABEL, isOpen, isSoort, openPerSoort, routesVoorAlle, sorteer, type Clubzaak, type Soort } from '@/lib/personeel/clubzaken'
import { haalClubzaken, haalRoutes } from '@/lib/personeel/notities-opslag'
import { haalTeam } from '@/lib/personeel/rooster-opslag'
import { VESTIGINGEN, VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { TESTLOCATIE } from '@/lib/personeel/club-keuze'
import '@/components/personeel/taken-clubzaken.css'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { ClubzaakFormulier } from '@/components/personeel/clubzaken/ClubzaakFormulier'
import { RouteFormulier } from '@/components/personeel/clubzaken/RouteFormulier'
import { Zaak } from '@/components/personeel/clubzaken/Zaak'

// /testomgeving/[club/]clubzaken: facilitair, inkoop, declaraties en klachten
// (opdracht Kane 29-12-2026). Clubmanager meldt voor de eigen vestiging,
// de regiomanager ziet alles en handelt af. Wie een soort afhandelt ziet die
// soort ook van de andere clubs, en verder niets van die clubs.

export const metadata: Metadata = { title: 'Clubzaken' }

const HISTORIE = 30

interface LijstProps {
  zaken: readonly Clubzaak[]
  leeg: string
  handeltAf: (z: Clubzaak) => boolean
  eigen: boolean
  metVestiging: boolean
}

function Lijst({ zaken, leeg, ...rest }: LijstProps) {
  if (zaken.length === 0) return <p className="ptd-hint">{leeg}</p>
  return <ul className="pa-cz-lijst">{zaken.map((z) => <Zaak key={z.id} z={z} handeltAf={rest.handeltAf(z)} eigen={rest.eigen} metVestiging={rest.metVestiging} />)}</ul>
}

/** Behandelaar: de eigen soort van de andere clubs (opdracht Kane 29-12-2026: een soort voor alle clubs). */
function AndereClubs({ zaken, soorten }: { zaken: readonly Clubzaak[]; soorten: readonly Soort[] }) {
  const alle = sorteer(zaken)
  const rest = { handeltAf: () => true, eigen: false, metVestiging: true }
  return (
    <section className="ptd-sectie" aria-labelledby="pa-cz-andere">
      <div className="ptd-sectiekop"><h2 id="pa-cz-andere">Andere clubs</h2><span>jij handelt {soorten.map((s) => SOORT_LABEL[s].toLowerCase()).join(' en ')} af voor alle clubs</span></div>
      <Lijst zaken={alle.filter(isOpen)} leeg="Niets open bij de andere clubs." {...rest} />
      {alle.some((z) => !isOpen(z)) ? (
        <details className="pa-uitleg">
          <summary>Afgehandeld bij de andere clubs</summary>
          <Lijst zaken={alle.filter((z) => !isOpen(z)).slice(0, HISTORIE)} leeg="" {...rest} />
        </details>
      ) : null}
    </section>
  )
}

export default async function TestClubzaken(props: PaginaProps) {
  const { toegang, sessie, laag, club, vestiging, zoek } = await openPagina(props, 'clubzaken')
  if (!zietOnderdeel(laag, 'clubzaken')) return <GeenToegang toegang={toegang} onderdeel="clubzaken" club={club} />
  const regio = laag === 'regio'
  const filter = isSoort(zoek.soort) ? zoek.soort : null
  const admin = createLifeosAdminClient()
  const [zaken, routeLijst, team] = await Promise.all([haalClubzaken(admin, lifeosUserId(), vestiging), haalRoutes(admin, lifeosUserId()), haalTeam(admin, lifeosUserId())])
  if (!zaken || !routeLijst || !team) return <Schil toegang={toegang} actief="clubzaken" club={club}><Foutmelding bericht="Clubzaken konden niet geladen worden. Vernieuw de pagina." /></Schil>

  const routes = routesVoorAlle(routeLijst)
  const magAf = (z: Clubzaak) => magAfhandelen(sessie, routes[z.soort].behandelaars)
  const mijnSoorten = regio ? [] : SOORTEN.filter((s) => magAfhandelen(sessie, routes[s].behandelaars))
  const overal = await haalClubzaken(admin, lifeosUserId(), null, mijnSoorten)
  const elders = overal?.filter((z) => z.vestiging !== vestiging && (!filter || z.soort === filter))
  const naam = new Map(team.map((m) => [m.id, m.naam]))
  const mailAan = Boolean(process.env.PT_MAIL_VAN?.trim() && process.env.RESEND_API_KEY?.trim())
  const naar = (s: (typeof SOORTEN)[number]) => [...routes[s].behandelaars.map((id) => naam.get(id)).filter(Boolean), ...routes[s].emails].join(', ')
  const telling = openPerSoort(zaken)
  const getoond = sorteer(filter ? zaken.filter((z) => z.soort === filter) : zaken)
  const open = getoond.filter(isOpen)
  const klaar = getoond.filter((z) => !isOpen(z)).slice(0, HISTORIE)
  const rest = { handeltAf: magAf, eigen: !regio, metVestiging: vestiging === null }

  return (
    <Schil toegang={toegang} actief="clubzaken" club={club} clubHref={(v) => appPad('clubzaken', v, filter ? { soort: filter } : {})}>
      <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={vestiging ? `Clubzaken ${VESTIGING_LABEL[vestiging]}` : 'Clubzaken'}>
        <p className="ff-hero-sub">{ONDERDEEL.clubzaken.perLaag[laag]}</p>
      </FfHero>
      <div className="ptd-tegels">
        {SOORTEN.map((s) => (
          <Link key={s} href={appPad('clubzaken', vestiging, filter === s ? {} : { soort: s })} className="pa-tegel-link" aria-current={filter === s ? 'true' : undefined}>
            <Tegel getal={String(telling[s])} label={SOORT_LABEL[s]} uitleg="open" accent={telling[s] > 0} />
          </Link>
        ))}
      </div>
      <p className="ptd-hint">{filter ? `${SOORT_LABEL[filter]} gaat naar ${regio ? naar(filter) || 'nog niemand, alleen de regiomanager ziet het' : 'de regiomanager en wie deze soort afhandelt'}.` : `Elke melding komt bij de regiomanager${regio ? '' : ' en bij wie die soort afhandelt'}.`}</p>
      <ClubzaakFormulier key={vestiging ?? 'alle'} vestigingen={vestiging ? [vestiging] : VESTIGINGEN} vestiging={vestiging ?? TESTLOCATIE} vandaag={dagSleutelNl(new Date())} soort={filter ?? undefined} />
      <section className="ptd-sectie" aria-labelledby="pa-cz-open">
        <div className="ptd-sectiekop"><h2 id="pa-cz-open">Open</h2><span>{filter ? SOORT_LABEL[filter] : 'alles'} · spoed bovenaan</span></div>
        <Lijst zaken={open} leeg="Niets open. Meld hierboven wat kapot is, op is of niet klopt." {...rest} />
      </section>
      {elders === undefined ? <Foutmelding bericht="De zaken van de andere clubs konden niet geladen worden. Vernieuw de pagina." />
        : mijnSoorten.length > 0 && (!filter || mijnSoorten.includes(filter)) ? <AndereClubs zaken={elders} soorten={mijnSoorten} /> : null}
      <section className="ptd-sectie" aria-labelledby="pa-cz-klaar">
        <div className="ptd-sectiekop"><h2 id="pa-cz-klaar">Afgehandeld</h2><span>laatste {HISTORIE}</span></div>
        <Lijst zaken={klaar} leeg="Nog niets afgehandeld." {...rest} />
      </section>
      {regio && vestiging === null ? (
        <section className="ptd-sectie" aria-labelledby="pa-cz-routes">
          <div className="ptd-sectiekop"><h2 id="pa-cz-routes">Wie handelt af</h2><span>per soort, voor alle vestigingen</span></div>
          {mailAan ? null : <p className="ptd-hint">Mailen staat nog uit: er is geen afzender ingesteld (PT_MAIL_VAN op een geverifieerd domein en RESEND_API_KEY). Behandelaars zien de meldingen wel in de app.</p>}
          <div className="pa-routes">
            {SOORTEN.map((s) => (
              <RouteFormulier key={s} route={routes[s]}
                mensen={team.filter((m) => m.actief && (m.laag === 'clubmanager' || m.laag === 'eigenaar')).map((m) => ({ id: m.id, naam: m.naam, rol: m.laag === 'eigenaar' ? 'eigenaar' : 'clubmanager' }))} />
            ))}
          </div>
        </section>
      ) : null}
    </Schil>
  )
}
