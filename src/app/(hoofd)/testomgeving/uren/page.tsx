import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { wieBenJij } from '@/lib/personeel/afscherming'
import { appPad } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { haalDiensten, haalDienstenVan, haalTeam, type UrenDienst } from '@/lib/personeel/rooster-opslag'
import { urenTekst } from '@/lib/personeel/rooster'
import { dagDatum, isDatum } from '@/lib/personeel/tijd'
import { deadlineVan, exportRegels, magDoorgeven, naarCsv, periodeEind, periodeLabel, periodeVan, schuif, urenStand, type UrenPeriode } from '@/lib/personeel/uren'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { ExportKnoppen } from '@/components/personeel/uren/UrenActies'
import { DoorgegevenUren, NogDoorgeven, StandTabel } from '@/components/personeel/uren/UrenLeiding'
import { UrenTrainer } from '@/components/personeel/uren/UrenTrainer'
import '@/components/personeel/rooster-uren.css'

// /testomgeving/[club/]uren: gewerkte uren per periode (21e tot en met de 20e). Trainer geeft
// per dienst de echte tijden door, uiterlijk de 16e. Niemand keurt goed (besluit Kane
// 31-12-2026); de clubmanager ziet wie nog moet, de regiomanager exporteert voor de administratie en markeert als verwerkt.

export const metadata: Metadata = { title: 'Uren' }

interface Keuze { periode: UrenPeriode; vestiging: Vestiging | null; wie: string | null }

function pad(k: Keuze): string {
  return appPad('uren', k.vestiging, { periode: k.periode.van, ...(k.wie ? { wie: k.wie } : {}) })
}

const isWerk = (d: UrenDienst) => d.medewerkerId !== null && d.uursoort === 'werk'

function PeriodeKeuze({ k, vandaag }: { k: Keuze; vandaag: string }) {
  const nu = periodeVan(vandaag)
  return (
    <nav className="pa-weeknav" aria-label="Periode kiezen">
      <Link className="ptd-knop ptd-knop--klein" href={pad({ ...k, periode: schuif(k.periode, -1) })}>Vorige</Link>
      <strong>{periodeLabel(k.periode)}</strong>
      <Link className="ptd-knop ptd-knop--klein" href={pad({ ...k, periode: schuif(k.periode, 1) })}>Volgende</Link>
      {nu.van !== k.periode.van ? <Link className="ptd-tekstknop" href={pad({ ...k, periode: nu })}>Deze periode</Link> : null}
    </nav>
  )
}

interface LeidingProps { diensten: readonly UrenDienst[]; naam: (id: string | null) => string; periode: UrenPeriode; vestiging: Vestiging | null; nu: Date; teLaat: boolean; regio: boolean }

function Leiding({ diensten, naam, periode, vestiging, nu, teLaat, regio }: LeidingProps) {
  const stand = urenStand(diensten).sort((a, b) => naam(a.medewerkerId).localeCompare(naam(b.medewerkerId)))
  const met = (s: UrenDienst['uurStatus']) => diensten.filter((d) => d.uurStatus === s)
  const door = met('doorgegeven')
  const open = met('gepland').filter((d) => magDoorgeven(d, nu))
  const compleet = stand.filter((s) => s.gepland === 0).length
  return (
    <>
      <div className="ptd-tegels">
        <Tegel getal={`${compleet}/${stand.length}`} label="Compleet" uitleg="medewerkers met alles doorgegeven" accent />
        <Tegel getal={String(open.length)} label="Nog niet doorgegeven" uitleg={`diensten, uiterlijk ${dagDatum(deadlineVan(periode))}`} />
        <Tegel getal={urenTekst(stand.reduce((s, x) => s + x.minuten, 0))} label="Uren" uitleg="doorgegeven deze periode" />
      </div>
      <StandTabel stand={stand} naam={naam} periode={periodeLabel(periode)} teLaat={teLaat} />
      <NogDoorgeven diensten={open} naam={naam} perClub={vestiging !== null} />
      <DoorgegevenUren door={door} verwerkt={met('verwerkt')} naam={naam} perClub={vestiging !== null} magTerug={regio}>
        {regio ? <ExportKnoppen csv={naarCsv(exportRegels(diensten, naam))} bestand={`uren-${periode.van}${vestiging ? `-${vestiging}` : ''}.csv`} ids={door.map((d) => d.id)} gezienOp={nu.toISOString()} /> : null}
      </DoorgegevenUren>
    </>
  )
}

export default async function TestUren(props: PaginaProps) {
  const { toegang, sessie, laag, club, vestiging, zoek } = await openPagina(props, 'uren')
  if (!zietOnderdeel(laag, 'uren')) return <GeenToegang toegang={toegang} onderdeel="uren" club={club} />
  const nu = new Date()
  const vandaag = dagSleutelNl(nu)
  const periode = periodeVan(isDatum(zoek.periode) ? zoek.periode : vandaag)
  const [admin, uid, eind] = [createLifeosAdminClient(), lifeosUserId(), periodeEind(periode)]
  // Ook wie uit dienst is: de naam hoort bij de uren te blijven staan.
  const [team, alle] = await Promise.all([haalTeam(admin, uid, true), haalDiensten(admin, uid, periode.van, eind, vestiging)])
  const metDiensten = team && alle ? team.filter((m) => alle.some((d) => d.medewerkerId === m.id && isWerk(d))) : []
  const wie = laag === 'trainer' ? wieBenJij(sessie, metDiensten.map((m) => m.id), zoek.wie) : null
  // Een trainer geeft ook uren door van een dienst waarin die in een andere club inviel.
  const mijn = laag !== 'trainer' || !wie ? [] : await haalDienstenVan(admin, uid, wie, periode.van, eind)
  if (!team || !alle || !mijn) {
    return <Schil toegang={toegang} actief="uren" club={club}><Foutmelding bericht="De uren konden niet geladen worden. Vernieuw de pagina." /></Schil>
  }
  const namen = new Map(team.map((m) => [m.id, m.naam]))
  const naam = (id: string | null) => (id ? namen.get(id) : undefined) ?? 'Onbekend'
  const k: Keuze = { periode, vestiging, wie: sessie.test ? wie : null }
  const stand = urenStand(mijn)[0]
  const deadline = deadlineVan(periode)
  const teLaat = vandaag > deadline

  return (
    <Schil toegang={toegang} actief="uren" club={club} clubHref={laag === 'trainer' ? undefined : (v) => pad({ ...k, vestiging: v })}>
      <FfHero beeld="team" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={vestiging ? `Uren ${VESTIGING_LABEL[vestiging]}` : 'Uren'}>
        <p className="ff-hero-sub">{ONDERDEEL.uren.perLaag[laag]}</p>
      </FfHero>
      <PeriodeKeuze k={k} vandaag={vandaag} />
      {laag !== 'trainer' ? <Leiding diensten={alle.filter(isWerk)} naam={naam} periode={periode} vestiging={vestiging} nu={nu} teLaat={teLaat} regio={laag === 'regio'} /> : (
        <>
          {sessie.test && metDiensten.length > 1 ? (
            <nav className="pa-rij" aria-label="Bekijk als medewerker">
              {metDiensten.map((m) => <Link key={m.id} className="ptd-chip" href={pad({ ...k, wie: m.id })} aria-current={m.id === wie ? 'true' : undefined}>{m.naam}</Link>)}
            </nav>
          ) : null}
          <div className="ptd-tegels">
            <Tegel getal={String(stand?.gepland ?? 0)} label="Nog doorgeven" uitleg={teLaat && stand?.gepland ? `te laat, was ${dagDatum(deadline)}` : `diensten, uiterlijk ${dagDatum(deadline)}`} accent={(stand?.gepland ?? 0) > 0} />
            <Tegel getal={urenTekst(stand?.minuten ?? 0)} label="Doorgegeven" uitleg="uur deze periode" />
          </div>
          <UrenTrainer diensten={mijn.filter(isWerk)} nu={nu} deadline={dagDatum(deadline)} teLaat={teLaat} />
        </>
      )}
    </Schil>
  )
}
