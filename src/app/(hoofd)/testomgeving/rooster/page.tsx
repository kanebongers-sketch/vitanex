import Link from 'next/link'
import type { Metadata } from 'next'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { dagenVanWeek, maandagUitWeekParam, plusDagen, weekParam, isoWeek, isTijd } from '@/lib/personeel/tijd'
import { LAAG_LABEL, ONDERDEEL, leesLaag, type Laag } from '@/lib/personeel/lagen'
import { VESTIGINGEN, VESTIGING_LABEL, leesVestiging, type Vestiging } from '@/lib/personeel/vestigingen'
import { bezetting, perDag, urenPerMedewerker, urenTekst, weekCijfers, zichtbaar, zichtbareNotities } from '@/lib/personeel/rooster'
import { haalRooster } from '@/lib/personeel/rooster-opslag'
import { TestSchil } from '@/components/personeel/TestSchil'
import { WeekRaster } from '@/components/personeel/rooster/WeekRaster'
import { BezettingTabel } from '@/components/personeel/rooster/BezettingTabel'
import { WeekAgenda } from '@/components/personeel/rooster/WeekAgenda'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { DienstFormulier } from '@/components/personeel/rooster/DienstFormulier'
import { NotitieFormulier } from '@/components/personeel/rooster/NotitieFormulier'
import { PlanLijst } from '@/components/personeel/rooster/PlanLijst'
import { KopieerWeekKnop } from '@/components/personeel/rooster/RoosterActies'

// /testomgeving/rooster: het personeelsrooster per laag, uit de eigen
// gegevens van de personeelsapp (pa_*, migratie 518).

export const metadata: Metadata = { title: 'Rooster' }

const TESTLOCATIE: Vestiging = 'someren'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

interface Keuze {
  laag: Laag
  week: string
  vestiging: Vestiging | null
  wie: string | null
}

function pad(k: Keuze): string {
  const q = new URLSearchParams()
  if (k.laag !== 'regio') q.set('als', k.laag)
  q.set('week', k.week)
  if (k.vestiging) q.set('vestiging', k.vestiging)
  if (k.wie) q.set('wie', k.wie)
  return `/testomgeving/rooster?${q.toString()}`
}

export default async function TestRooster({ searchParams }: Props) {
  await eisTestToegang()
  const zoek = await searchParams
  const laag = leesLaag(zoek.als)
  const vandaag = dagSleutelNl(new Date())
  const maandag = maandagUitWeekParam(zoek.week, vandaag)
  const dagen = dagenVanWeek(maandag)
  // Clubmanager en clubcomputer horen altijd bij een vestiging: in de test standaard
  // Someren, de testlocatie (besluit Kane 29-12-2026).
  const vestiging = leesVestiging(zoek.vestiging) ?? (laag === 'clubmanager' || laag === 'clubcomputer' ? TESTLOCATIE : null)

  // De clubcomputer kijkt naar vandaag en morgen, ook als die over het weekeinde heen lopen.
  const van = laag === 'clubcomputer' ? vandaag : maandag
  const tot = laag === 'clubcomputer' ? plusDagen(vandaag, 2) : plusDagen(maandag, 7)
  const gegevens = await haalRooster(createLifeosAdminClient(), lifeosUserId(), van, tot)
  if (!gegevens) {
    return (
      <TestSchil laag={laag} actief="rooster">
        <Foutmelding bericht="Het rooster kon niet geladen worden. Vernieuw de pagina." />
      </TestSchil>
    )
  }

  const medewerkers = new Map(gegevens.medewerkers.map((m) => [m.id, m]))
  // Trainer: in de test kies je wie je bent; standaard de eerste met diensten deze
  // week, bij voorkeur in Someren.
  const inTest = gegevens.medewerkers.filter((m) => gegevens.diensten.some((d) => d.medewerkerId === m.id && d.vestiging === TESTLOCATIE))
  const metDiensten = inTest.length > 0 ? inTest : gegevens.medewerkers.filter((m) => gegevens.diensten.some((d) => d.medewerkerId === m.id))
  const wieRuw = Array.isArray(zoek.wie) ? zoek.wie[0] : zoek.wie
  const wie = laag === 'trainer' ? (medewerkers.has(wieRuw ?? '') ? (wieRuw as string) : (metDiensten[0]?.id ?? null)) : null

  const keuze: Keuze = { laag, week: weekParam(maandag), vestiging, wie }
  const zicht = zichtbaar(gegevens.diensten, { laag, vestiging, medewerkerId: wie, vandaag })
  const notities = zichtbareNotities(gegevens.notities, { laag, vestiging, medewerkerId: wie, vandaag }, gegevens.diensten)
  const cijfers = weekCijfers(zicht)
  const toonDagen = laag === 'clubcomputer' ? [vandaag, plusDagen(vandaag, 1)] : dagen
  const regioAlles = laag === 'regio' && vestiging === null
  const uren = laag === 'regio' || laag === 'clubmanager' ? urenPerMedewerker(zicht) : []
  const { week } = isoWeek(maandag)
  // Plannen: regiomanager (met een gekozen vestiging) en de clubmanager.
  const plant = (laag === 'regio' && vestiging !== null) || laag === 'clubmanager'
  const terug = pad(keuze)
  const plan = typeof zoek.plan === 'string' ? zoek.plan : null
  const planDatum = typeof zoek.datum === 'string' && dagen.includes(zoek.datum) ? zoek.datum : (dagen.includes(vandaag) ? vandaag : maandag)
  const teWijzigen = typeof zoek.dienst === 'string' ? gegevens.diensten.find((d) => d.id === zoek.dienst) : undefined
  const planHref = (extra: Record<string, string>) => `${terug}&${new URLSearchParams(extra).toString()}`
  const kiesbaar = gegevens.medewerkers.filter((m) => m.laag !== 'eigenaar').map((m) => ({ id: m.id, naam: m.naam, vestigingen: m.vestigingen }))

  if (plant && vestiging && (plan === 'dienst' || plan === 'notitie' || teWijzigen)) {
    return (
      <TestSchil laag={laag} actief="rooster">
        <FfHero beeld="binnen" klein boventitel={`Rooster · ${VESTIGING_LABEL[vestiging]}`} titel={plan === 'notitie' ? 'Mededeling' : teWijzigen ? 'Dienst wijzigen' : 'Dienst toevoegen'} />
        {plan === 'notitie' ? <NotitieFormulier vestiging={vestiging} datum={planDatum} terug={terug} /> : (
          <DienstFormulier medewerkers={kiesbaar} terug={terug} vestiging={vestiging} datum={teWijzigen?.datum ?? planDatum} begin={isTijd(zoek.begin) ? zoek.begin : undefined}
            dienst={teWijzigen ? { id: teWijzigen.id, vestiging: teWijzigen.vestiging, datum: teWijzigen.datum, begin: teWijzigen.begin, eind: teWijzigen.eind, medewerkerId: teWijzigen.medewerkerId, notitie: teWijzigen.notitie, vast: false } : undefined} />
        )}
      </TestSchil>
    )
  }

  return (
    <TestSchil laag={laag} actief="rooster">
      <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel="Rooster">
        <p className="ff-hero-sub">{ONDERDEEL.rooster.perLaag[laag]}</p>
      </FfHero>

      <div className="pa-kiezers">
        {laag !== 'clubcomputer' ? (
          <nav className="pa-weeknav" aria-label="Week kiezen">
            <Link className="ptd-knop ptd-knop--klein" href={pad({ ...keuze, week: weekParam(plusDagen(maandag, -7)) })}>Vorige</Link>
            <strong>Week {week}</strong>
            <Link className="ptd-knop ptd-knop--klein" href={pad({ ...keuze, week: weekParam(plusDagen(maandag, 7)) })}>Volgende</Link>
            {weekParam(vandaag) !== keuze.week ? (
              <Link className="ptd-tekstknop" href={pad({ ...keuze, week: weekParam(vandaag) })}>Deze week</Link>
            ) : null}
          </nav>
        ) : null}

        {laag !== 'trainer' ? (
          <nav className="pa-rij" aria-label="Vestiging">
            {laag === 'regio' ? (
              <Link className="ptd-chip" href={pad({ ...keuze, vestiging: null })} aria-current={vestiging === null ? 'true' : undefined}>Alle</Link>
            ) : null}
            {VESTIGINGEN.map((v) => (
              <Link key={v} className="ptd-chip" href={pad({ ...keuze, vestiging: v })} aria-current={v === vestiging ? 'true' : undefined}>{VESTIGING_LABEL[v]}</Link>
            ))}
          </nav>
        ) : (
          <nav className="pa-rij" aria-label="Bekijk als medewerker">
            {gegevens.medewerkers.map((m) => (
              <Link key={m.id} className="ptd-chip" href={pad({ ...keuze, wie: m.id })} aria-current={m.id === wie ? 'true' : undefined}>{m.naam}</Link>
            ))}
          </nav>
        )}
      </div>

      <div className="ptd-tegels">
        <Tegel getal={String(cijfers.diensten - cijfers.open - cijfers.afwezig)} label="Diensten" uitleg={laag === 'trainer' ? 'van jou' : 'ingepland'} />
        <Tegel getal={urenTekst(cijfers.minuten)} label="Uren" uitleg="ingepland" accent />
        <Tegel getal={String(cijfers.open)} label="Open diensten" uitleg={cijfers.open > 0 ? 'nog niemand ingepland' : 'alles bezet'} />
        <Tegel getal={String(cijfers.afwezig)} label="Ziek of verlof" uitleg="deze periode" />
      </div>

      {regioAlles ? (
        <section className="ptd-sectie" aria-labelledby="pa-bez-kop">
          <div className="ptd-sectiekop">
            <h2 id="pa-bez-kop">Bezetting</h2>
            <span>diensten per vestiging en dag, klik voor de week</span>
          </div>
          <BezettingTabel dagen={dagen} rijen={bezetting(zicht, VESTIGINGEN, dagen)} vandaag={vandaag} hrefVestiging={(v) => pad({ ...keuze, vestiging: v })} />
        </section>
      ) : (
        <section className="ptd-sectie" aria-labelledby="pa-week-kop">
          <div className="ptd-sectiekop">
            <h2 id="pa-week-kop">{laag === 'clubcomputer' ? 'Vandaag en morgen' : laag === 'trainer' ? 'Jouw week' : `Week ${week}`}</h2>
            <span>{laag === 'trainer' ? 'plus open diensten in jouw club' : vestiging ? VESTIGING_LABEL[vestiging] : ''}</span>
          </div>
          {zicht.length === 0 && notities.length === 0 && !plant ? (
            <p className="pa-leeg">Nog geen diensten in deze {laag === 'clubcomputer' ? 'periode' : 'week'}{vestiging ? ` voor ${VESTIGING_LABEL[vestiging]}` : ''}.</p>
          ) : (
            <>
              <div className="pa-alleen-pc">
                <WeekAgenda dagen={toonDagen} diensten={zicht} notities={notities} medewerkers={medewerkers} vandaag={vandaag} toonVestiging={laag === 'trainer'} jij={wie}
                  nieuwHref={plant ? (dag) => planHref({ plan: 'dienst', datum: dag }) : undefined}
                  wijzigHref={plant ? (id) => planHref({ dienst: id }) : undefined} />
              </div>
              <div className="pa-alleen-tel">
                <WeekRaster dagen={toonDagen} perDag={perDag(zicht, toonDagen)} notities={notities} medewerkers={medewerkers} vandaag={vandaag} toonVestiging={laag === 'trainer'} jij={wie} />
              </div>
            </>
          )}
        </section>
      )}

      {plant && vestiging ? (
        <section className="ptd-sectie" aria-labelledby="pa-plan-kop">
          <div className="ptd-sectiekop">
            <h2 id="pa-plan-kop">Plannen</h2>
            <span>{VESTIGING_LABEL[vestiging]}, week {week}</span>
          </div>
          <div className="pa-rij">
            <Link className="ptd-knop ptd-knop--primair ptd-knop--klein" href={planHref({ plan: 'dienst', datum: planDatum })}>Dienst toevoegen</Link>
            <Link className="ptd-knop ptd-knop--klein" href={planHref({ plan: 'notitie', datum: planDatum })}>Mededeling</Link>
            <KopieerWeekKnop maandag={maandag} vestiging={vestiging} />
          </div>
          <PlanLijst diensten={zicht.filter((d) => d.vestiging === vestiging)} medewerkers={medewerkers} dagen={dagen}
            wijzigHref={(id) => planHref({ dienst: id })} nieuwHref={(datum) => planHref({ plan: 'dienst', datum })} />
        </section>
      ) : null}

      {laag === 'trainer' && wie && zicht.some((d) => d.medewerkerId === null) ? (
        <section className="ptd-sectie" aria-labelledby="pa-open-kop">
          <div className="ptd-sectiekop"><h2 id="pa-open-kop">Open diensten</h2><span>pak er een op</span></div>
          <PlanLijst diensten={zicht.filter((d) => d.medewerkerId === null)} medewerkers={medewerkers} dagen={dagen.filter((d) => zicht.some((x) => x.datum === d && x.medewerkerId === null))} jij={wie} />
        </section>
      ) : null}

      {uren.length > 0 ? (
        <section className="ptd-sectie" aria-labelledby="pa-uren-kop">
          <div className="ptd-sectiekop">
            <h2 id="pa-uren-kop">Uren ingepland</h2>
            <span>per medewerker, zonder ziek en verlof</span>
          </div>
          <ul className="ptd-lijst">
            {uren.map((u) => (
              <li key={u.medewerkerId} className="ptd-rij pa-urenrij">
                <strong>{medewerkers.get(u.medewerkerId)?.naam ?? 'Onbekend'}</strong>
                <span className="ptd-meta">{u.diensten} {u.diensten === 1 ? 'dienst' : 'diensten'}</span>
                <span className="pa-uren">{urenTekst(u.minuten)} uur</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </TestSchil>
  )
}
