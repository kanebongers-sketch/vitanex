import Link from 'next/link'
import type { Metadata } from 'next'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { LAAG_LABEL, ONDERDEEL, leesLaag, type Laag } from '@/lib/personeel/lagen'
import { VESTIGINGEN, VESTIGING_LABEL, leesVestiging, type Vestiging } from '@/lib/personeel/vestigingen'
import { isDatum, isoWeek, maandagVan, plusDagen } from '@/lib/personeel/tijd'
import { dagLang, weekLabel } from '@/lib/personeel/taken-weergave'
import { TestSchil } from '@/components/personeel/TestSchil'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { VestigingTaken, type Weergave } from '@/components/personeel/taken/VestigingTaken'
import { RegioTaken } from '@/components/personeel/taken/RegioTaken'

// /testomgeving/taken: taken en poetsrooster, overgenomen uit AI Your Gym
// (opdracht Kane 29-12-2026) op de eigen gegevens. Clubcomputer: vandaag
// afvinken met je naam. Trainer: dag en week. Clubmanager en regiomanager ook
// het overzicht; de regiomanager begint bij alle vestigingen.

export const metadata: Metadata = { title: 'Taken' }

const TESTLOCATIE: Vestiging = 'someren'

const WEERGAVEN: Record<Laag, Weergave[]> = {
  regio: ['dag', 'week', 'overzicht'],
  clubmanager: ['dag', 'week', 'overzicht'],
  trainer: ['dag', 'week'],
  clubcomputer: ['dag'],
}
const WEERGAVE_LABEL: Record<Weergave, string> = { dag: 'Dag', week: 'Week', overzicht: 'Overzicht' }

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

interface Keuze {
  laag: Laag
  vestiging: Vestiging | null
  weergave: Weergave
  dag: string
}

const eerste = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

function pad(k: Keuze): string {
  const q = new URLSearchParams()
  if (k.laag !== 'regio') q.set('als', k.laag)
  if (k.vestiging) q.set('vestiging', k.vestiging)
  q.set('weergave', k.weergave)
  q.set('dag', k.dag)
  return `/testomgeving/taken?${q.toString()}`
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

export default async function TestTaken({ searchParams }: Props) {
  await eisTestToegang()
  const zoek = await searchParams
  const laag = leesLaag(zoek.als)
  const vandaag = dagSleutelNl(new Date())
  const vestiging = leesVestiging(zoek.vestiging) ?? (laag === 'regio' ? null : TESTLOCATIE)
  const mag = WEERGAVEN[laag]
  const gevraagd = eerste(zoek.weergave) as Weergave | undefined
  const weergave = gevraagd && mag.includes(gevraagd) ? gevraagd : mag[0]
  const ruweDag = eerste(zoek.dag)
  const dag = laag === 'clubcomputer' || !isDatum(ruweDag) ? vandaag : ruweDag
  const k: Keuze = { laag, vestiging, weergave, dag }
  const admin = createLifeosAdminClient()
  const userId = lifeosUserId()

  return (
    <TestSchil laag={laag} actief="taken">
      <FfHero beeld="team" boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={vestiging ? `Taken ${VESTIGING_LABEL[vestiging]}` : 'Taken'}>
        <p className="ff-hero-sub">{ONDERDEEL.taken.perLaag[laag]}</p>
      </FfHero>

      {laag === 'regio' ? (
        <nav className="pa-rij" aria-label="Vestiging">
          <Link href={pad({ ...k, vestiging: null })} className="ptd-chip" aria-current={vestiging === null ? 'true' : undefined}>Alle</Link>
          {VESTIGINGEN.map((v) => (
            <Link key={v} href={pad({ ...k, vestiging: v })} className="ptd-chip" aria-current={v === vestiging ? 'true' : undefined}>{VESTIGING_LABEL[v]}</Link>
          ))}
        </nav>
      ) : null}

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
                  <Link href={`/testomgeving/inrichten?stap=taken&vestiging=${vestiging}`} className="ptd-chip">Taken instellen</Link>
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
