import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { MEDEWERKER_LAGEN, MEDEWERKER_LAAG_LABEL, type MedewerkerLaag } from '@/lib/personeel/invoer'
import { haalTeam } from '@/lib/personeel/rooster-opslag'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { zonderClubmanager, vestigingenLijst } from '@/lib/personeel/inrichten'
import { TestSchil } from '@/components/personeel/TestSchil'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { TeamRij } from '@/components/personeel/team/TeamRij'
import { MedewerkerFormulier } from '@/components/personeel/inrichten/MedewerkerFormulier'
import { GeenToegang } from '@/components/personeel/GeenToegang'

// /testomgeving/[club/]team: iedereen die bij Fit Factory werkt, met functie,
// vestiging en contact. Regiomanager: alle vestigingen en wijzigen.
// Clubmanager: het team van de eigen vestiging.

export const metadata: Metadata = { title: 'Team' }

export default async function TestTeam(props: PaginaProps) {
  const { laag, club, vestiging } = await openPagina(props, 'team')
  if (!zietOnderdeel(laag, 'team')) return <GeenToegang laag={laag} onderdeel="team" club={club} />
  const team = await haalTeam(createLifeosAdminClient(), lifeosUserId())
  if (!team) {
    return <TestSchil laag={laag} actief="team" club={club}><Foutmelding bericht="Het team kon niet geladen worden. Vernieuw de pagina." /></TestSchil>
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
    <TestSchil laag={laag} actief="team" club={club}>
      <FfHero beeld="team" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={vestiging ? `Team ${VESTIGING_LABEL[vestiging]}` : 'Team'}>
        <p className="ff-hero-sub">{ONDERDEEL.team.perLaag[laag]}</p>
      </FfHero>

      <div className="ptd-tegels">
        {MEDEWERKER_LAGEN.map((l, i) => (
          <Tegel key={l} getal={String(hier.filter((m) => m.laag === l).length)} label={MEDEWERKER_LAAG_LABEL[l]} uitleg={vestiging ? VESTIGING_LABEL[vestiging] : 'alle vestigingen'} accent={i === 1} />
        ))}
      </div>

      {vestiging === null && geenManager.length > 0 ? (
        <p className="ptd-hint pa-status-open">Nog geen clubmanager in {vestigingenLijst(geenManager)}.</p>
      ) : null}

      <section className="ptd-sectie" aria-labelledby="pa-team-kop">
        <div className="ptd-sectiekop"><h2 id="pa-team-kop">{hier.length} {hier.length === 1 ? 'medewerker' : 'medewerkers'}</h2><span>op functie en naam</span></div>
        {hier.length === 0 ? (
          <p className="ptd-hint">Hier werkt nog niemand.</p>
        ) : (
          <ul className="pa-mensen">
            {MEDEWERKER_LAGEN.flatMap((l) => hier.filter((m) => m.laag === l)).map((m) => <TeamRij key={m.id} m={m} magWijzigen={magRij(m.laag)} vast={isManager ? vestiging ?? undefined : undefined} lagen={isManager ? managerLagen : undefined} />)}
          </ul>
        )}
      </section>

      {magWijzigen ? <MedewerkerFormulier key={vestiging ?? 'alle'} vestiging={vestiging} vast={isManager ? vestiging ?? undefined : undefined} lagen={isManager ? managerLagen : undefined} /> : (
        <p className="ptd-hint">Iemand toevoegen of wijzigen doen de regiomanager en de clubmanager. <Link href={appPad('team', 'regio', vestiging)}>Bekijk als regiomanager</Link></p>
      )}
    </TestSchil>
  )
}
