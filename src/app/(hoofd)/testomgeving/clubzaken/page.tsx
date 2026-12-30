import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { magAfhandelen } from '@/lib/personeel/afscherming'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { SOORTEN, SOORT_LABEL, STATUS_LABEL, euro, isOpen, isSoort, openPerSoort, sorteer, type Clubzaak } from '@/lib/personeel/clubzaken'
import { haalClubzaken, haalRoutes } from '@/lib/personeel/notities-opslag'
import { haalTeam } from '@/lib/personeel/rooster-opslag'
import { routesVoorAlle } from '@/lib/personeel/clubzaken'
import { VESTIGINGEN, VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { dagKort } from '@/lib/personeel/taken-weergave'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { TESTLOCATIE } from '@/lib/personeel/club-keuze'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { ClubzaakFormulier } from '@/components/personeel/clubzaken/ClubzaakFormulier'
import { RouteFormulier } from '@/components/personeel/clubzaken/RouteFormulier'
import { StatusKnoppen } from '@/components/personeel/clubzaken/StatusKnoppen'
import { WegKnop } from '@/components/personeel/inrichten/WegKnop'

// /testomgeving/[club/]clubzaken: facilitair, inkoop, declaraties en klachten
// (opdracht Kane 29-12-2026). Clubmanager meldt voor de eigen vestiging,
// de regiomanager ziet alles en handelt af.

export const metadata: Metadata = { title: 'Clubzaken' }

function Zaak({ z, handeltAf, eigen, alleVestigingen }: { z: Clubzaak; handeltAf: boolean; eigen: boolean; alleVestigingen: boolean }) {
  return (
    <li className={`pa-paneel pa-cz${z.urgent && isOpen(z) ? ' pa-cz--spoed' : ''}`}>
      <div className="pa-cz-kop">
        <span className="ptd-chip">{SOORT_LABEL[z.soort]}</span>
        <strong>{z.titel}</strong>
        <span className={isOpen(z) ? 'pa-status-open' : 'pa-status-af'}>{z.urgent && isOpen(z) ? 'Spoed · ' : ''}{STATUS_LABEL[z.status]}</span>
      </div>
      <p className="ptd-meta">
        {alleVestigingen ? `${VESTIGING_LABEL[z.vestiging]} · ` : ''}{dagKort(z.aangemaaktOp.slice(0, 10))}{z.door ? ` · ${z.door}` : ''}
        {z.bedragCent !== null ? ` · ${euro(z.bedragCent)}` : ''}{z.datum ? ` uitgegeven op ${dagKort(z.datum)}` : ''}
      </p>
      {z.omschrijving ? <p className="pa-cz-tekst">{z.omschrijving}</p> : null}
      {z.reactie ? <p className="pa-cz-reactie"><b>Reactie{z.afgehandeldDoor ? ` van ${z.afgehandeldDoor}` : ''}:</b> {z.reactie}</p> : null}
      {handeltAf && isOpen(z) ? <StatusKnoppen zaak={z} /> : null}
      {eigen && z.status === 'open' ? <WegKnop onderdeel="clubzaken" actie="weg" id={z.id} label="Intrekken" vraag={`"${z.titel}" intrekken?`} /> : null}
    </li>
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
  const naam = new Map(team.map((m) => [m.id, m.naam]))
  const mailAan = Boolean(process.env.PT_MAIL_VAN?.trim() && process.env.RESEND_API_KEY?.trim())
  const naar = (s: (typeof SOORTEN)[number]) => [...routes[s].behandelaars.map((id) => naam.get(id)).filter(Boolean), ...routes[s].emails].join(', ')
  const telling = openPerSoort(zaken)
  const getoond = sorteer(filter ? zaken.filter((z) => z.soort === filter) : zaken)
  const open = getoond.filter(isOpen)
  const klaar = getoond.filter((z) => !isOpen(z)).slice(0, 30)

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
      <p className="ptd-hint">{filter ? `${SOORT_LABEL[filter]} gaat naar: ${naar(filter) || 'nog niemand ingesteld, alleen de regiomanager ziet het'}.` : `Elke melding komt bij de regiomanager${regio ? '' : ' en bij wie die soort afhandelt'}.`}</p>
      <ClubzaakFormulier key={vestiging ?? 'alle'} vestigingen={vestiging ? [vestiging] : VESTIGINGEN} vestiging={vestiging ?? TESTLOCATIE} vandaag={dagSleutelNl(new Date())} soort={filter ?? undefined} />
      <section className="ptd-sectie" aria-labelledby="pa-cz-open">
        <div className="ptd-sectiekop"><h2 id="pa-cz-open">Open</h2><span>{filter ? SOORT_LABEL[filter] : 'alles'} · spoed bovenaan</span></div>
        {open.length === 0 ? <p className="ptd-hint">Niets open.</p> : <ul className="pa-cz-lijst">{open.map((z) => <Zaak key={z.id} z={z} handeltAf={magAfhandelen(sessie, routes[z.soort].behandelaars)} eigen={!regio} alleVestigingen={vestiging === null} />)}</ul>}
      </section>
      <section className="ptd-sectie" aria-labelledby="pa-cz-klaar">
        <div className="ptd-sectiekop"><h2 id="pa-cz-klaar">Afgehandeld</h2><span>laatste 30</span></div>
        {klaar.length === 0 ? <p className="ptd-hint">Nog niets afgehandeld.</p> : <ul className="pa-cz-lijst">{klaar.map((z) => <Zaak key={z.id} z={z} handeltAf={magAfhandelen(sessie, routes[z.soort].behandelaars)} eigen={!regio} alleVestigingen={vestiging === null} />)}</ul>}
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
