import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { LIVE } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { inlogVast, MEDEWERKER_LAGEN, MEDEWERKER_LAAG_LABEL, type MedewerkerLaag } from '@/lib/personeel/invoer'
import { magBeheren } from '@/lib/personeel/afscherming'
import { haalAccounts } from '@/lib/personeel/accounts'
import { haalTeam, type Medewerker } from '@/lib/personeel/rooster-opslag'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { zonderClubmanager, vestigingenLijst } from '@/lib/personeel/inrichten'
import '@/components/personeel/taken-clubzaken.css'
import { Schil } from '@/components/personeel/Schil'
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
  const { toegang, sessie, laag, club, vestiging } = await openPagina(props, 'team')
  if (!zietOnderdeel(laag, 'team')) return <GeenToegang toegang={toegang} onderdeel="team" club={club} />
  const admin = createLifeosAdminClient()
  const [team, accounts] = await Promise.all([haalTeam(admin, lifeosUserId()), haalAccounts(admin, lifeosUserId())])
  if (!team || !accounts) {
    return <Schil toegang={toegang} actief="team" club={club}><Foutmelding bericht="Het team kon niet geladen worden. Vernieuw de pagina." /></Schil>
  }
  const metAccount = new Set(accounts.map((a) => a.medewerkerId))
  const kanIn = new Set(accounts.filter((a) => a.heeftWachtwoord).map((a) => a.medewerkerId))
  // In een club alleen wie daar werkt; contactgegevens van eigenaren blijven bij de regiomanager.
  const hier = vestiging ? team.filter((m) => m.vestigingen.includes(vestiging) && (laag === 'regio' || m.laag !== 'eigenaar')) : team
  const geenManager = zonderClubmanager(team)
  // Regiomanager wijzigt iedereen; de clubmanager voegt trainers en PT'ers toe
  // aan de eigen vestiging en wijzigt alleen die (opdracht Kane 29-12-2026).
  const isManager = laag === 'clubmanager'
  const managerLagen: MedewerkerLaag[] = ['trainer', 'pt']
  const magWijzigen = laag === 'regio' || isManager
  // Wie ook in een andere club werkt wijzigt alleen de regiomanager (zie poort.ts).
  const magRij = (m: Medewerker) => laag === 'regio' || (isManager && managerLagen.includes(m.laag) && m.vestigingen.every((v) => magBeheren(sessie, v)))

  return (
    <Schil toegang={toegang} actief="team" club={club}>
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
          <p className="ptd-hint">Hier werkt nog niemand. {magWijzigen ? 'Voeg hieronder de eerste medewerker toe.' : ''}</p>
        ) : (
          <ul className="pa-mensen">
            {MEDEWERKER_LAGEN.flatMap((l) => hier.filter((m) => m.laag === l)).map((m) => <TeamRij key={m.id} m={m} magWijzigen={magRij(m)} inlogVast={isManager && inlogVast(m, metAccount.has(m.id))} account={LIVE && (m.laag !== 'pt' || !isManager) ? { heeftWachtwoord: kanIn.has(m.id) } : undefined} vast={isManager ? vestiging ?? undefined : undefined} lagen={isManager ? managerLagen : undefined} />)}
          </ul>
        )}
      </section>

      {magWijzigen ? <MedewerkerFormulier key={vestiging ?? 'alle'} vestiging={vestiging} vast={isManager ? vestiging ?? undefined : undefined} lagen={isManager ? managerLagen : undefined} /> : (
        <p className="ptd-hint">Iemand toevoegen of wijzigen doen de regiomanager en de clubmanager.</p>
      )}
    </Schil>
  )
}
