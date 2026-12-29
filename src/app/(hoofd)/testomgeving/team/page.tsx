import Link from 'next/link'
import type { Metadata } from 'next'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, leesLaag, testPad, zietOnderdeel, type Laag } from '@/lib/personeel/lagen'
import { MEDEWERKER_LAGEN, MEDEWERKER_LAAG_LABEL, type MedewerkerLaag } from '@/lib/personeel/invoer'
import { haalTeam } from '@/lib/personeel/rooster-opslag'
import { VESTIGINGEN, VESTIGING_LABEL, leesVestiging, type Vestiging } from '@/lib/personeel/vestigingen'
import { zonderClubmanager, vestigingenLijst } from '@/lib/personeel/inrichten'
import { TestSchil } from '@/components/personeel/TestSchil'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { TeamRij } from '@/components/personeel/team/TeamRij'
import { MedewerkerFormulier } from '@/components/personeel/inrichten/MedewerkerFormulier'
import { GeenToegang } from '@/components/personeel/GeenToegang'

// /testomgeving/team: iedereen die bij Fit Factory werkt, met functie,
// vestiging en contact. Regiomanager: alle vestigingen en wijzigen.
// Clubmanager: het team van de eigen vestiging (Someren in de test).

export const metadata: Metadata = { title: 'Team' }

const TESTLOCATIE: Vestiging = 'someren'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function pad(laag: Laag, v: Vestiging | null): string {
  const q = new URLSearchParams()
  if (laag !== 'regio') q.set('als', laag)
  if (v) q.set('vestiging', v)
  const s = q.toString()
  return `/testomgeving/team${s ? `?${s}` : ''}`
}

export default async function TestTeam({ searchParams }: Props) {
  await eisTestToegang()
  const zoek = await searchParams
  const laag = leesLaag(zoek.als)
  if (!zietOnderdeel(laag, 'team')) return <GeenToegang laag={laag} onderdeel="team" />
  const vestiging = laag === 'clubmanager' ? TESTLOCATIE : leesVestiging(zoek.vestiging)
  const team = await haalTeam(createLifeosAdminClient(), lifeosUserId())
  if (!team) {
    return <TestSchil laag={laag} actief="team"><Foutmelding bericht="Het team kon niet geladen worden. Vernieuw de pagina." /></TestSchil>
  }
  const hier = vestiging ? team.filter((m) => m.laag === 'eigenaar' || m.vestigingen.includes(vestiging)) : team
  const geenManager = zonderClubmanager(team)
  // Regiomanager wijzigt iedereen; de clubmanager voegt trainers en PT'ers toe
  // aan de eigen vestiging en wijzigt alleen die (opdracht Kane 29-12-2026).
  const isManager = laag === 'clubmanager'
  const managerLagen: MedewerkerLaag[] = ['trainer', 'pt']
  const magWijzigen = laag === 'regio' || isManager
  const magRij = (l: MedewerkerLaag) => laag === 'regio' || (isManager && managerLagen.includes(l))

  return (
    <TestSchil laag={laag} actief="team">
      <FfHero beeld="team" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={vestiging ? `Team ${VESTIGING_LABEL[vestiging]}` : 'Team'}>
        <p className="ff-hero-sub">{ONDERDEEL.team.perLaag[laag]}</p>
      </FfHero>

      <div className="ptd-tegels">
        {MEDEWERKER_LAGEN.map((l, i) => (
          <Tegel key={l} getal={String(hier.filter((m) => m.laag === l).length)} label={MEDEWERKER_LAAG_LABEL[l]} uitleg={vestiging ? VESTIGING_LABEL[vestiging] : 'alle vestigingen'} accent={i === 1} />
        ))}
      </div>

      {laag === 'regio' ? (
        <nav className="pa-rij" aria-label="Vestiging">
          <Link href={pad(laag, null)} className="ptd-chip" aria-current={vestiging === null ? 'true' : undefined}>Iedereen</Link>
          {VESTIGINGEN.map((v) => (
            <Link key={v} href={pad(laag, v)} className="ptd-chip" aria-current={v === vestiging ? 'true' : undefined}>{VESTIGING_LABEL[v]}</Link>
          ))}
        </nav>
      ) : null}

      {laag === 'regio' && geenManager.length > 0 ? (
        <p className="ptd-hint pa-status-open">Nog geen clubmanager in {vestigingenLijst(geenManager)}.</p>
      ) : null}

      <section className="ptd-sectie" aria-labelledby="pa-team-kop">
        <div className="ptd-sectiekop"><h2 id="pa-team-kop">{hier.length} {hier.length === 1 ? 'medewerker' : 'medewerkers'}</h2><span>op functie en naam</span></div>
        {hier.length === 0 ? (
          <p className="ptd-hint">Hier werkt nog niemand.</p>
        ) : (
          <ul className="pa-mensen">
            {MEDEWERKER_LAGEN.flatMap((l) => hier.filter((m) => m.laag === l)).map((m) => <TeamRij key={m.id} m={m} magWijzigen={magRij(m.laag)} vast={isManager ? TESTLOCATIE : undefined} lagen={isManager ? managerLagen : undefined} />)}
          </ul>
        )}
      </section>

      {magWijzigen ? <MedewerkerFormulier key={vestiging ?? 'alle'} vestiging={vestiging} vast={isManager ? TESTLOCATIE : undefined} lagen={isManager ? managerLagen : undefined} /> : (
        <p className="ptd-hint">Iemand toevoegen of wijzigen doen de regiomanager en de clubmanager. <Link href={testPad('team', 'regio')}>Bekijk als regiomanager</Link></p>
      )}
    </TestSchil>
  )
}
