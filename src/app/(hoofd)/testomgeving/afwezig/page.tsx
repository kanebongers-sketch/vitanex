import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, leesLaag, zietOnderdeel } from '@/lib/personeel/lagen'
import { haalTeam, type Medewerker } from '@/lib/personeel/rooster-opslag'
import { haalAfwezigheid } from '@/lib/personeel/afwezig-opslag'
import { STATUS_LABEL, dagenVan, deelIn, vanVestiging, type Afwezigheid } from '@/lib/personeel/afwezig'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { dagKort } from '@/lib/personeel/taken-weergave'
import { TestSchil } from '@/components/personeel/TestSchil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { BelClubmanager } from '@/components/personeel/afwezig/BelClubmanager'
import { AfwezigFormulier } from '@/components/personeel/afwezig/AfwezigFormulier'
import { BesluitKnoppen, BeterKnop } from '@/components/personeel/afwezig/AfwezigActies'

// /testomgeving/afwezig: ziek en verlof. Regiomanager: alle vestigingen.
// Clubmanager en trainer: Someren (de testlocatie). Beslissen over verlof en
// beter melden doen regiomanager en clubmanager; een trainer meldt alleen.

export const metadata: Metadata = { title: 'Ziek en verlof' }

const TESTLOCATIE: Vestiging = 'someren'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function periode(a: Afwezigheid, vandaag: string): string {
  const tot = a.tot ? (a.tot === a.van ? '' : ` t/m ${dagKort(a.tot)}`) : ' tot beter'
  const n = dagenVan(a, vandaag)
  return `${dagKort(a.van)}${tot} · ${n} ${n === 1 ? 'dag' : 'dagen'}`
}

function Rij({ a, wie, vandaag, acties }: { a: Afwezigheid; wie: Medewerker | undefined; vandaag: string; acties?: ReactNode }) {
  return (
    <li className={`pa-mens pa-kleur-${wie?.kleur ?? 'zand'}`}>
      <span className="pa-mens-stip" aria-hidden />
      <div className="pa-mens-tekst">
        <strong>{wie?.naam ?? 'Oud-medewerker'}</strong>
        <span>{a.soort === 'ziek' ? 'Ziek' : 'Verlof'} · {periode(a, vandaag)}</span>
        <small>{[STATUS_LABEL[a.status], a.opmerking, a.behandeldDoor ? `door ${a.behandeldDoor}` : null].filter(Boolean).join(' · ')}</small>
      </div>
      {acties}
    </li>
  )
}

function Lijst({ titel, uitleg, items, leeg, render }: { titel: string; uitleg: string; items: Afwezigheid[]; leeg: string; render: (a: Afwezigheid) => ReactNode }) {
  const id = `pa-afw-${titel.toLowerCase().replace(/\s/g, '-')}`
  return (
    <section className="ptd-sectie" aria-labelledby={id}>
      <div className="ptd-sectiekop"><h2 id={id}>{titel}</h2><span>{uitleg}</span></div>
      {items.length === 0 ? <p className="ptd-hint">{leeg}</p> : <ul className="pa-mensen">{items.map(render)}</ul>}
    </section>
  )
}

export default async function TestAfwezig({ searchParams }: Props) {
  await eisTestToegang()
  const laag = leesLaag((await searchParams).als)
  if (!zietOnderdeel(laag, 'afwezig')) return <GeenToegang laag={laag} onderdeel="afwezig" />
  const vestiging = laag === 'regio' ? null : TESTLOCATIE
  const vandaag = dagSleutelNl(new Date())
  const admin = createLifeosAdminClient()
  const [team, alles] = await Promise.all([haalTeam(admin, lifeosUserId(), true), haalAfwezigheid(admin, lifeosUserId(), vandaag)])
  if (!team || !alles) {
    return <TestSchil laag={laag} actief="afwezig"><Foutmelding bericht="Ziek en verlof kon niet geladen worden. Vernieuw de pagina." /></TestSchil>
  }
  const wie = new Map(team.map((m) => [m.id, m]))
  const d = deelIn(vanVestiging(alles, team, vestiging), vandaag)
  const magBeslissen = laag !== 'trainer'
  const mensen = team.filter((m) => m.actief && m.laag !== 'eigenaar' && (!vestiging || m.vestigingen.includes(vestiging)))

  return (
    <TestSchil laag={laag} actief="afwezig">
      <FfHero beeld="team" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={vestiging ? `Ziek en verlof ${VESTIGING_LABEL[vestiging]}` : 'Ziek en verlof'}>
        <p className="ff-hero-sub">{ONDERDEEL.afwezig.perLaag[laag]}</p>
      </FfHero>
      <div className="ptd-tegels">
        <Tegel getal={String(d.ziek.length)} label="Nu ziek" uitleg={vestiging ? VESTIGING_LABEL[vestiging] : 'alle vestigingen'} />
        <Tegel getal={String(d.aanvragen.length)} label="Wacht op besluit" uitleg="verlofaanvragen" accent={d.aanvragen.length > 0} />
        <Tegel getal={String(d.verlof.length)} label="Verlof gepland" uitleg="loopt of komt nog" />
      </div>

      {laag === 'trainer' && vestiging ? (
        <BelClubmanager vestiging={VESTIGING_LABEL[vestiging]} managers={mensen.filter((m) => m.laag === 'clubmanager').map((m) => ({ id: m.id, naam: m.naam, telefoon: m.telefoon }))} />
      ) : null}
      <AfwezigFormulier mensen={mensen.map((m) => ({ id: m.id, naam: m.naam }))} vandaag={vandaag} alleenVerlof={laag === 'trainer'} />

      <Lijst titel="Nu ziek" uitleg="tot iemand beter is gemeld" items={d.ziek} leeg="Niemand ziek gemeld."
        render={(a) => <Rij key={a.id} a={a} wie={wie.get(a.medewerkerId)} vandaag={vandaag} acties={magBeslissen ? <BeterKnop id={a.id} vandaag={vandaag} /> : undefined} />} />
      <Lijst titel="Verlofaanvragen" uitleg="goedkeuren zet de diensten open" items={d.aanvragen} leeg="Geen aanvragen die wachten."
        render={(a) => <Rij key={a.id} a={a} wie={wie.get(a.medewerkerId)} vandaag={vandaag} acties={magBeslissen ? <BesluitKnoppen id={a.id} /> : undefined} />} />
      <Lijst titel="Gepland" uitleg="goedgekeurd verlof en ziek vanaf later" items={d.verlof} leeg="Niets gepland."
        render={(a) => <Rij key={a.id} a={a} wie={wie.get(a.medewerkerId)} vandaag={vandaag} />} />
      <Lijst titel="Eerder" uitleg="laatste 90 dagen" items={d.eerder.slice(0, 30)} leeg="Nog niets."
        render={(a) => <Rij key={a.id} a={a} wie={wie.get(a.medewerkerId)} vandaag={vandaag} />} />
    </TestSchil>
  )
}
