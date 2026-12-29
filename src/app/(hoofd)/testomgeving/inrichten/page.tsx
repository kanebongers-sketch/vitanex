import Link from 'next/link'
import type { Metadata } from 'next'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { STAPPEN, STAP_INFO, inrichtStand, leesStap, vestigingenLijst, zonderClubmanager, type Stap } from '@/lib/personeel/inrichten'
import { haalInrichting } from '@/lib/personeel/inricht-opslag'
import { VESTIGINGEN, VESTIGING_LABEL, leesVestiging, type Vestiging } from '@/lib/personeel/vestigingen'
import { TestSchil } from '@/components/personeel/TestSchil'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { VestigingFormulier } from '@/components/personeel/inrichten/VestigingFormulier'
import { MedewerkerFormulier } from '@/components/personeel/inrichten/MedewerkerFormulier'
import { TaakFormulier } from '@/components/personeel/inrichten/TaakFormulier'
import { TakenKopieren } from '@/components/personeel/inrichten/TakenKopieren'
import { TakenLijst, TeamLijst, VestigingKeuze } from '@/components/personeel/inrichten/StapLijsten'

// /testomgeving/inrichten: de eigen intake van de personeelsapp (opdracht Kane
// 29-12-2026), in plaats van de startwizard van AI Your Gym. Drie stappen:
// vestigingen nalopen en bevestigen, het team per vestiging en de taken per
// vestiging. Alleen Kane (de testtoegang); de rest krijgt een 404.

export const metadata: Metadata = { title: 'Inrichten' }

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function pad(stap: Stap, vestiging: Vestiging): string {
  return `/testomgeving/inrichten?stap=${stap}&vestiging=${vestiging}`
}

export default async function Inrichten({ searchParams }: Props) {
  await eisTestToegang()
  const zoek = await searchParams
  const stap = leesStap(zoek.stap)
  const data = await haalInrichting(createLifeosAdminClient(), lifeosUserId())
  if (!data) {
    return (
      <TestSchil laag="regio" actief={null}>
        <Foutmelding bericht="De gegevens konden niet geladen worden. Vernieuw de pagina." />
      </TestSchil>
    )
  }

  const takenPer: Partial<Record<Vestiging, number>> = {}
  for (const t of data.taken) takenPer[t.vestiging] = (takenPer[t.vestiging] ?? 0) + 1
  const stand = inrichtStand(data.vestigingen, data.team, takenPer)
  // Zonder keuze: de eerste vestiging waar in deze stap nog iets open staat.
  const vestiging = leesVestiging(zoek.vestiging) ?? VESTIGINGEN.find((v) => stand[stap].open[v]) ?? VESTIGINGEN[0]
  const gegevens = data.vestigingen.find((v) => v.vestiging === vestiging)
    ?? { vestiging, adres: null, telefoon: null, email: null, openingstijden: {}, bemand: {}, gecontroleerdOp: null }
  const geenManager = zonderClubmanager(data.team)
  const bronTaken = takenPer[vestiging] ?? 0
  const leeg = VESTIGINGEN.filter((v) => !takenPer[v])
  const klaar = STAPPEN.every((s) => stand[s].af)

  return (
    <TestSchil laag="regio" actief={null}>
      <FfHero beeld="team" boventitel="Personeelsapp · Inrichten" titel="Fit Factory inrichten">
        <p className="ff-hero-sub">
          {klaar ? 'Alles staat erin. Je kunt altijd terugkomen om iets aan te passen.' : 'Loop de drie stappen door. Wat al in de database stond, staat al ingevuld.'}
        </p>
      </FfHero>

      <nav aria-label="Stappen">
        <ol className="pa-stappen">
          {STAPPEN.map((s) => (
            <li key={s}>
              <Link href={pad(s, vestiging)} className={`pa-stap${stand[s].af ? ' pa-stap--af' : ''}`} aria-current={s === stap ? 'step' : undefined}>
                <strong>{STAP_INFO[s].titel}</strong>
                <span>{stand[s].af ? 'Klaar · ' : ''}{stand[s].stand}</span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <section className="ptd-sectie" aria-labelledby="pa-stap-kop">
        <div className="ptd-sectiekop">
          <h2 id="pa-stap-kop">{STAP_INFO[stap].titel}</h2>
          <span>{STAP_INFO[stap].uitleg}</span>
        </div>
        <VestigingKeuze
          stand={stand[stap]}
          gekozen={vestiging}
          href={(v) => pad(stap, v)}
          telling={stap === 'taken' ? (v) => (takenPer[v] ? `${takenPer[v]} taken` : '') : undefined}
        />
      </section>

      {stap === 'vestigingen' ? <VestigingFormulier key={vestiging} gegevens={gegevens} /> : null}

      {stap === 'team' ? (
        <>
          {geenManager.length > 0 ? (
            <p className="ptd-hint pa-status-open">Nog geen clubmanager in {vestigingenLijst(geenManager)}. Taken toevoegen kan dan alleen jij.</p>
          ) : null}
          <section className="ptd-sectie" aria-label={`Team ${VESTIGING_LABEL[vestiging]}`}>
            <div className="ptd-sectiekop"><h3>Team {VESTIGING_LABEL[vestiging]}</h3></div>
            <TeamLijst team={data.team} vestiging={vestiging} />
          </section>
          <MedewerkerFormulier key={vestiging} vestiging={vestiging} />
        </>
      ) : null}

      {stap === 'taken' ? (
        <>
          {bronTaken > 0 ? <TakenKopieren key={`k-${vestiging}`} van={vestiging} aantal={bronTaken} leeg={leeg} /> : null}
          <TakenLijst taken={data.taken} vestiging={vestiging} />
          <TaakFormulier key={vestiging} vestiging={vestiging} />
        </>
      ) : null}
    </TestSchil>
  )
}
