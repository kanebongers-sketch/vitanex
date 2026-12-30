import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { wieBenJij } from '@/lib/personeel/afscherming'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { haalTeam, type Medewerker } from '@/lib/personeel/rooster-opslag'
import { haalAfwezigheid } from '@/lib/personeel/afwezig-opslag'
import { dagenVan, deelIn, standTekst, vanVestiging, type Afwezigheid } from '@/lib/personeel/afwezig'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { dagDatum } from '@/lib/personeel/tijd'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { BelClubmanager } from '@/components/personeel/afwezig/BelClubmanager'
import { AfwezigFormulier } from '@/components/personeel/afwezig/AfwezigFormulier'
import { BesluitKnoppen, BeterKnop, WegKnop } from '@/components/personeel/afwezig/AfwezigActies'
import '@/components/personeel/rooster-uren.css'

// /testomgeving/[club/]afwezig: ziek en verlof. Beslissen over verlof, beter
// melden en een foute melding weghalen doen regiomanager en clubmanager. Een
// trainer ziet alleen zichzelf, vraagt verlof aan en belt als die ziek is.

export const metadata: Metadata = { title: 'Ziek en verlof' }

function periode(a: Afwezigheid, vandaag: string): string {
  if (a.tot === null && a.van > vandaag) return `vanaf ${dagDatum(a.van)}`
  const tot = a.tot === null ? ', nog niet beter gemeld' : a.tot === a.van ? '' : ` tot en met ${dagDatum(a.tot)}`
  const n = dagenVan(a, vandaag)
  return `${dagDatum(a.van)}${tot} · ${n} ${n === 1 ? 'dag' : 'dagen'}`
}

function Rij({ a, wie, vandaag, acties }: { a: Afwezigheid; wie: Medewerker | undefined; vandaag: string; acties?: ReactNode }) {
  return (
    <li className={`pa-mens pa-kleur-${wie?.kleur ?? 'zand'}`}>
      <span className="pa-mens-stip" aria-hidden />
      <div className="pa-mens-tekst">
        <strong>{wie?.naam ?? 'Oud-medewerker'}</strong>
        <span>{a.soort === 'ziek' ? 'Ziek' : 'Verlof'} · {periode(a, vandaag)}</span>
        <small>{[standTekst(a, vandaag), a.opmerking, a.behandeldDoor ? `door ${a.behandeldDoor}` : null].filter(Boolean).join(' · ')}</small>
      </div>
      {acties}
    </li>
  )
}

interface LijstProps {
  titel: string
  uitleg: string
  items: readonly Afwezigheid[]
  leeg: string
  wie: ReadonlyMap<string, Medewerker>
  vandaag: string
  acties?: (a: Afwezigheid) => ReactNode
}

function Lijst({ titel, uitleg, items, leeg, wie, vandaag, acties }: LijstProps) {
  const id = `pa-afw-${titel.toLowerCase().replace(/\s/g, '-')}`
  return (
    <section className="ptd-sectie" aria-labelledby={id}>
      <div className="ptd-sectiekop"><h2 id={id}>{titel}</h2><span>{uitleg}</span></div>
      {items.length === 0 ? <p className="ptd-hint">{leeg}</p> : (
        <ul className="pa-mensen">{items.map((a) => <Rij key={a.id} a={a} wie={wie.get(a.medewerkerId)} vandaag={vandaag} acties={acties?.(a)} />)}</ul>
      )}
    </section>
  )
}

function Lijsten({ d, wie, vandaag, leiding }: { d: ReturnType<typeof deelIn>; wie: ReadonlyMap<string, Medewerker>; vandaag: string; leiding: boolean }) {
  const ziekWeg = (a: Afwezigheid) => (leiding && a.soort === 'ziek' ? <WegKnop id={a.id} actie="ziekWeg" /> : null)
  const deel = { wie, vandaag }
  return (
    <>
      {leiding || d.ziek.length > 0 ? (
        <Lijst {...deel} titel="Nu ziek" uitleg="tot iemand beter is gemeld" items={d.ziek} leeg="Niemand ziek gemeld. Belt er iemand, voer het dan hierboven in."
          acties={(a) => (leiding ? <span className="pa-mens-acties">{a.status === 'gemeld' ? <BeterKnop id={a.id} van={a.van} vandaag={vandaag} /> : null}{ziekWeg(a)}</span> : null)} />
      ) : null}
      <Lijst {...deel} titel="Verlofaanvragen" uitleg={leiding ? 'goedkeuren zet de diensten open' : 'je clubmanager beslist'} items={d.aanvragen}
        leeg={leiding ? 'Geen aanvragen die wachten.' : 'Geen aanvraag die wacht. Verlof vraag je hierboven aan.'}
        acties={(a) => (leiding ? <BesluitKnoppen id={a.id} /> : <WegKnop id={a.id} actie="intrekken" />)} />
      <Lijst {...deel} titel="Gepland" uitleg={leiding ? 'goedgekeurd verlof en ziek vanaf later' : 'goedgekeurd verlof'} items={d.verlof} leeg="Niets gepland."
        acties={(a) => (a.soort === 'ziek' ? ziekWeg(a) : leiding ? <WegKnop id={a.id} actie="annuleer" /> : null)} />
      <Lijst {...deel} titel="Eerder" uitleg="laatste 90 dagen" items={d.eerder.slice(0, 30)} leeg="Nog niets." acties={ziekWeg} />
    </>
  )
}

export default async function TestAfwezig(props: PaginaProps) {
  const { toegang, sessie, laag, club, vestiging, zoek } = await openPagina(props, 'afwezig')
  if (!zietOnderdeel(laag, 'afwezig')) return <GeenToegang toegang={toegang} onderdeel="afwezig" club={club} />
  const vandaag = dagSleutelNl(new Date())
  const admin = createLifeosAdminClient()
  const [team, alles] = await Promise.all([haalTeam(admin, lifeosUserId(), true), haalAfwezigheid(admin, lifeosUserId(), vandaag)])
  if (!team || !alles) {
    return <Schil toegang={toegang} actief="afwezig" club={club}><Foutmelding bericht="Ziek en verlof kon niet geladen worden. Vernieuw de pagina." /></Schil>
  }
  const mensen = team.filter((m) => m.actief && m.laag !== 'eigenaar' && (!vestiging || m.vestigingen.includes(vestiging)))
  const leiding = laag !== 'trainer'
  // Een trainer ziet alleen het eigen verlof en ziek, met de eigen opmerking: dat van een ander is niet voor collega's.
  const jij = leiding ? null : wieBenJij(sessie, mensen.filter((m) => m.laag !== 'clubmanager').map((m) => m.id), zoek.wie)
  const d = deelIn(leiding ? vanVestiging(alles, team, vestiging) : alles.filter((a) => a.medewerkerId === jij), vandaag)
  const kiesbaar = mensen.filter((m) => leiding || m.id === jij).map((m) => ({ id: m.id, naam: m.naam }))

  return (
    <Schil toegang={toegang} actief="afwezig" club={club}>
      <FfHero beeld="team" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={vestiging ? `Ziek en verlof ${VESTIGING_LABEL[vestiging]}` : 'Ziek en verlof'}>
        <p className="ff-hero-sub">{ONDERDEEL.afwezig.perLaag[laag]}</p>
      </FfHero>
      <div className="ptd-tegels">
        {leiding ? <Tegel getal={String(d.ziek.length)} label="Nu ziek" uitleg={vestiging ? VESTIGING_LABEL[vestiging] : 'alle vestigingen'} /> : null}
        <Tegel getal={String(d.aanvragen.length)} label="Wacht op besluit" uitleg="verlofaanvragen" accent={d.aanvragen.length > 0} />
        <Tegel getal={String(d.verlof.length)} label="Verlof gepland" uitleg="loopt of komt nog" />
      </div>

      {laag === 'trainer' && vestiging ? (
        <BelClubmanager vestiging={VESTIGING_LABEL[vestiging]} managers={mensen.filter((m) => m.laag === 'clubmanager').map((m) => ({ id: m.id, naam: m.naam, telefoon: m.telefoon }))} />
      ) : null}
      {kiesbaar.length > 0
        ? <AfwezigFormulier key={`${vestiging ?? 'alle'}-${jij ?? ''}`} mensen={kiesbaar} vandaag={vandaag} alleenVerlof={!leiding} />
        : <p className="ptd-hint">{leiding ? 'Er staat nog niemand in het team van deze club. Voeg eerst medewerkers toe bij Team.' : 'Je staat nog niet in het team van deze club. Vraag je clubmanager je toe te voegen.'}</p>}

      <Lijsten d={d} wie={new Map(team.map((m) => [m.id, m]))} vandaag={vandaag} leiding={leiding} />
    </Schil>
  )
}
