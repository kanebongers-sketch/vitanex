import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { LAAG_LABEL, ONDERDEEL, type Laag } from '@/lib/personeel/lagen'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { isDatum, isoWeek, maandagVan, plusDagen } from '@/lib/personeel/tijd'
import { dagLang, weekLabel } from '@/lib/personeel/taken-weergave'
import { TestSchil } from '@/components/personeel/TestSchil'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { VestigingTaken, type Weergave } from '@/components/personeel/taken/VestigingTaken'
import { RegioTaken } from '@/components/personeel/taken/RegioTaken'

// /testomgeving/[club/]taken: taken en poetsrooster, overgenomen uit AI Your Gym
// (opdracht Kane 29-12-2026) op de eigen gegevens. Clubcomputer: vandaag
// afvinken met je naam. Trainer: dag en week. Clubmanager en regiomanager ook
// het overzicht; de regiomanager begint bij alle vestigingen.

export const metadata: Metadata = { title: 'Taken' }

const WEERGAVEN: Record<Laag, Weergave[]> = {
  regio: ['dag', 'week', 'overzicht'],
  clubmanager: ['dag', 'week', 'overzicht'],
  trainer: ['dag', 'week'],
  clubcomputer: ['dag'],
}
const WEERGAVE_LABEL: Record<Weergave, string> = { dag: 'Dag', week: 'Week', overzicht: 'Overzicht' }

interface Keuze {
  laag: Laag
  vestiging: Vestiging | null
  weergave: Weergave
  dag: string
}

const eerste = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

function pad(k: Keuze): string {
  return appPad('taken', k.laag, k.vestiging, { weergave: k.weergave, dag: k.dag })
}

function Bladeren({ k, vandaag }: { k: Keuze; vandaag: string }) {
  const stap = k.weergave === 'dag' ? 1 : 7
  const label = k.weergave === 'dag' ? dagLang(k.dag) : `Week ${isoWeek(k.dag).week} · ${weekLabel(maandagVan(k.dag))}`
  const volgende = plusDagen(k.dag, stap)
  return (
    <div className="pa-weeknav">
      <Link className="ptd-knop ptd-knop--klein" href={pad({ ...k, dag: plusDagen(k.dag, -stap) })}>Vorige</Link>
      <strong>{label}</strong>
      {volgende <= plusDagen(vandaag, 6) ? <Link className="ptd-knop ptd-knop--klein" href={pad({ ...k, dag: volgende })}>Volgende</Link> : null}
      {k.dag !== vandaag ? <Link className="ptd-knop ptd-knop--klein" href={pad({ ...k, dag: vandaag })}>Vandaag</Link> : null}
    </div>
  )
}

export default async function TestTaken(props: PaginaProps) {
  const { laag, club, vestiging, zoek } = await openPagina(props, 'taken')
  const vandaag = dagSleutelNl(new Date())
  const mag = WEERGAVEN[laag]
  const gevraagd = eerste(zoek.weergave) as Weergave | undefined
  const weergave = gevraagd && mag.includes(gevraagd) ? gevraagd : mag[0]
  const ruweDag = eerste(zoek.dag)
  const dag = laag === 'clubcomputer' || !isDatum(ruweDag) ? vandaag : ruweDag
  const k: Keuze = { laag, vestiging, weergave, dag }
  const admin = createLifeosAdminClient()
  const userId = lifeosUserId()

  return (
    <TestSchil laag={laag} actief="taken" club={club} clubHref={(v) => pad({ ...k, vestiging: v })}>
      <FfHero beeld="team" boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={vestiging ? `Taken ${VESTIGING_LABEL[vestiging]}` : 'Taken'}>
        <p className="ff-hero-sub">{ONDERDEEL.taken.perLaag[laag]}</p>
      </FfHero>

      {vestiging === null ? (
        <section className="ptd-sectie" aria-labelledby="pa-regio-kop">
          <div className="ptd-sectiekop"><h2 id="pa-regio-kop">Alle vestigingen</h2><span>deze week, tot en met gisteren</span></div>
          <RegioTaken admin={admin} userId={userId} vandaag={vandaag} href={(v) => pad({ ...k, vestiging: v, weergave: 'overzicht' })} />
        </section>
      ) : (
        <>
          <div className="pa-kiezers">
            {mag.length > 1 ? (
              <nav className="pa-rij" aria-label="Weergave">
                {mag.map((w) => (
                  <Link key={w} href={pad({ ...k, weergave: w })} className="ptd-chip" aria-current={w === weergave ? 'true' : undefined}>{WEERGAVE_LABEL[w]}</Link>
                ))}
                {laag === 'regio' || laag === 'clubmanager' ? (
                  <Link href={appPad('inrichten', 'regio', vestiging, { stap: 'taken' })} className="ptd-chip">Taken instellen</Link>
                ) : null}
              </nav>
            ) : null}
            {laag !== 'clubcomputer' ? <Bladeren k={k} vandaag={vandaag} /> : <p className="ptd-label">{dagLang(vandaag)}</p>}
          </div>
          <VestigingTaken admin={admin} userId={userId} vestiging={vestiging} weergave={weergave} dag={dag} vandaag={vandaag} magInstellen={laag === 'regio' || laag === 'clubmanager'} />
        </>
      )}
    </TestSchil>
  )
}
