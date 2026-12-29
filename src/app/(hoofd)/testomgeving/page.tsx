import Link from 'next/link'
import type { Metadata } from 'next'
import { ArrowRight } from 'lucide-react'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { LAAG_LABEL, LAAG_UITLEG, ONDERDEEL, leesLaag, onderdelenVan, testPad, type Laag } from '@/lib/personeel/lagen'
import { VESTIGINGEN, VESTIGING_LABEL, isPremium, type Vestiging } from '@/lib/personeel/vestigingen'
import { haalRooster, type Medewerker } from '@/lib/personeel/rooster-opslag'
import { isOpen, type WeekDienst } from '@/lib/personeel/rooster'
import { afsluitStand, moetVandaag, takenVanVandaag, type Afvinking, type Taak } from '@/lib/personeel/taken'
import { haalAfvinkingen, haalTaken } from '@/lib/personeel/taken-opslag'
import { haalAfwezigheid } from '@/lib/personeel/afwezig-opslag'
import { deelIn, vanVestiging } from '@/lib/personeel/afwezig'
import { dagenVanWeek, maandagVan, plusDagen } from '@/lib/personeel/tijd'
import { dagLang } from '@/lib/personeel/taken-weergave'
import { feestdagOp, komendeFeestdagen } from '@/lib/personeel/feestdagen'
import { BelClubmanager } from '@/components/personeel/afwezig/BelClubmanager'
import { TestSchil } from '@/components/personeel/TestSchil'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'

// /testomgeving: Vandaag. De stand van nu uit de eigen gegevens: wie werkt er,
// open diensten, taken die vandaag nog moeten, ziek en verlof. Regiomanager
// over alle vestigingen, de andere lagen voor Someren (de testlocatie).

export const metadata: Metadata = { title: 'Vandaag' }

const TESTLOCATIE: Vestiging = 'someren'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

interface Stand { werk: WeekDienst[]; open: number; nog: number; af: number; totaal: number; afsluit: { klaar: number; totaal: number } }

function standVan(v: Vestiging | null, diensten: readonly WeekDienst[], taken: readonly Taak[], vinkjes: readonly Afvinking[], week: readonly string[], vandaag: string): Stand {
  const hier = diensten.filter((d) => d.datum === vandaag && (!v || d.vestiging === v) && d.uursoort === 'werk')
  const t = takenVanVandaag(taken.filter((x) => !v || x.vestiging === v), vinkjes, week, vandaag)
  const verplicht = t.filter((i) => i.soort === 'verplicht')
  return {
    werk: hier.filter((d) => !isOpen(d)).sort((a, b) => a.begin.localeCompare(b.begin)),
    open: hier.filter(isOpen).length,
    nog: moetVandaag(t),
    af: verplicht.filter((i) => i.afgevinkt).length,
    totaal: verplicht.length,
    afsluit: afsluitStand(t),
  }
}

function Voortgang({ af, totaal }: { af: number; totaal: number }) {
  const pct = totaal === 0 ? 0 : Math.round((af / totaal) * 100)
  return (
    <div className="pa-voortgang" role="img" aria-label={`${af} van ${totaal} taken af`}>
      <span style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  )
}

export default async function TestVandaag({ searchParams }: Props) {
  await eisTestToegang()
  const laag: Laag = leesLaag((await searchParams).als)
  const onderdelen = onderdelenVan(laag)
  const vandaag = dagSleutelNl(new Date())
  const week = dagenVanWeek(maandagVan(vandaag))
  const vestiging = laag === 'regio' ? null : TESTLOCATIE
  const admin = createLifeosAdminClient()
  const uid = lifeosUserId()
  const [rooster, taken, afw] = await Promise.all([
    haalRooster(admin, uid, vandaag, plusDagen(vandaag, 1)), haalTaken(admin, uid, vestiging), haalAfwezigheid(admin, uid, vandaag),
  ])
  const vinkjes = taken ? await haalAfvinkingen(admin, uid, taken, week[0], week[6]) : null
  if (!rooster || !taken || !vinkjes || !afw) {
    return <TestSchil laag={laag} actief={null}><Foutmelding bericht="Vandaag kon niet geladen worden. Vernieuw de pagina." /></TestSchil>
  }
  const mensen = new Map<string, Medewerker>(rooster.medewerkers.map((m) => [m.id, m]))
  const totaal = standVan(vestiging, rooster.diensten, taken, vinkjes, week, vandaag)
  const indeling = deelIn(vanVestiging(afw, rooster.medewerkers, vestiging), vandaag)
  const mededelingen = rooster.notities.filter((n) => n.datum === vandaag && n.soort === 'mededeling' && (!vestiging || n.vestiging === vestiging))
  const takenPad = (v: Vestiging | null) => `${testPad('taken', laag)}${v && laag === 'regio' ? `?vestiging=${v}` : ''}`

  return (
    <TestSchil laag={laag} actief={null}>
      <FfHero beeld="team" boventitel={`${dagLang(vandaag)}${feestdagOp(vandaag) ? ` · ${feestdagOp(vandaag)}` : ''} · ${vestiging ? VESTIGING_LABEL[vestiging] : 'Alle vestigingen'}`} titel="Vandaag">
        <p className="ff-hero-sub">{LAAG_UITLEG[laag]}</p>
      </FfHero>

      {vestiging && (laag === 'trainer' || laag === 'clubcomputer') ? (
        <BelClubmanager vestiging={VESTIGING_LABEL[vestiging]}
          managers={rooster.medewerkers.filter((m) => m.actief && m.laag === 'clubmanager' && m.vestigingen.includes(vestiging)).map((m) => ({ id: m.id, naam: m.naam, telefoon: m.telefoon }))} />
      ) : null}

      <div className="ptd-tegels">
        <Tegel getal={String(totaal.werk.length)} label="Werken vandaag" uitleg="ingeplande diensten" />
        <Tegel getal={String(totaal.open)} label="Open diensten" uitleg={totaal.open > 0 ? 'nog niemand ingepland' : 'alles bezet'} accent={totaal.open > 0} />
        <Tegel getal={String(totaal.nog)} label="Taken nog vandaag" uitleg={`${totaal.af} van ${totaal.totaal} af`} accent={totaal.nog > 0} />
        <Tegel getal={String(indeling.ziek.length)} label="Ziek" uitleg={indeling.aanvragen.length > 0 ? `${indeling.aanvragen.length} verlof wacht op besluit` : 'nu gemeld'} />
      </div>

      {mededelingen.length > 0 ? (
        <section className="pa-mededelingen" aria-label="Mededelingen van vandaag">
          {mededelingen.map((n) => <p key={n.id}><strong>{laag === 'regio' ? `${VESTIGING_LABEL[n.vestiging]}: ` : ''}</strong>{n.van ? `${n.van} ` : ''}{n.tekst}</p>)}
        </section>
      ) : null}

      {laag === 'regio' ? (
        <section className="ptd-sectie" aria-labelledby="pa-vandaag-vest">
          <div className="ptd-sectiekop"><h2 id="pa-vandaag-vest">Per vestiging</h2><span>klik voor de taken van vandaag</span></div>
          <ul className="pa-vest-kaarten">
            {VESTIGINGEN.map((v) => {
              const s = standVan(v, rooster.diensten, taken, vinkjes, week, vandaag)
              const ziek = vanVestiging(indeling.ziek, rooster.medewerkers, v).length
              return (
                <li key={v}>
                  <Link href={takenPad(v)} className={`pa-vest-kaart${isPremium(v) ? ' is-premium' : ''}`}>
                    <span className="pa-vest-soort">{isPremium(v) ? 'Premium' : 'Basic'}</span>
                    <strong>{VESTIGING_LABEL[v]}</strong>
                    <Voortgang af={s.af} totaal={s.totaal} />
                    <span className="pa-vest-vandaag">{s.totaal === 0 ? 'Geen taken vandaag' : `${s.af} van ${s.totaal} taken af · nog ${s.nog}`}</span>
                    <span className="pa-vest-cijfers">
                      <span>{s.werk.length} aan het werk</span>
                      {s.open > 0 ? <span className="pa-status-open">{s.open} open</span> : null}
                      {ziek > 0 ? <span className="pa-status-open">{ziek} ziek</span> : null}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ) : (
        <div className="pa-vandaag-twee">
          <section className="pa-paneel" aria-labelledby="pa-vandaag-taken">
            <h2 id="pa-vandaag-taken">Taken</h2>
            <Voortgang af={totaal.af} totaal={totaal.totaal} />
            <p className="pa-groot">{totaal.af} <small>van {totaal.totaal} af</small></p>
            <p className="ptd-meta">{totaal.nog === 0 ? 'Alles wat vandaag moet is gedaan.' : `Nog ${totaal.nog} ${totaal.nog === 1 ? 'taak' : 'taken'} die vandaag moeten.`}{totaal.afsluit.totaal > 0 ? ` Afsluitronde ${totaal.afsluit.klaar} van ${totaal.afsluit.totaal}.` : ''}</p>
            <Link className="ptd-knop ptd-knop--primair" href={takenPad(null)}>Naar de takenlijst <ArrowRight aria-hidden size={16} /></Link>
          </section>
          <section className="pa-paneel" aria-labelledby="pa-vandaag-wie">
            <h2 id="pa-vandaag-wie">Wie werkt er</h2>
            {totaal.werk.length === 0 ? <p className="ptd-hint">Nog niemand ingepland vandaag.</p> : (
              <ul className="pa-mensen pa-mensen--klein">
                {totaal.werk.map((d) => {
                  const m = d.medewerkerId ? mensen.get(d.medewerkerId) : undefined
                  return (
                    <li key={d.id} className={`pa-mens pa-kleur-${m?.kleur ?? 'zand'}`}>
                      <span className="pa-mens-stip" aria-hidden />
                      <div className="pa-mens-tekst"><strong>{m?.naam ?? 'Onbekend'}</strong><span>{d.begin} – {d.eind}</span></div>
                    </li>
                  )
                })}
              </ul>
            )}
            {totaal.open > 0 ? <p className="pa-status-open">{totaal.open} open {totaal.open === 1 ? 'dienst' : 'diensten'} vandaag</p> : null}
            <Link className="ptd-knop" href={testPad('rooster', laag)}>Naar het rooster</Link>
          </section>
        </div>
      )}

      <section className="ptd-sectie" aria-labelledby="pa-feest-kop">
        <div className="ptd-sectiekop"><h2 id="pa-feest-kop">Komende feestdagen</h2><span>openingstijden kunnen afwijken</span></div>
        <ul className="pa-feestlijst">
          {komendeFeestdagen(vandaag, 4).map((f) => (
            <li key={f.datum}><strong>{f.naam}</strong><span>{dagLang(f.datum)}</span></li>
          ))}
        </ul>
      </section>

      <section className="ptd-sectie" aria-labelledby="pa-onderdelen-kop">
        <div className="ptd-sectiekop"><h2 id="pa-onderdelen-kop">Snel naar</h2><span>{LAAG_LABEL[laag]}</span></div>
        <ul className="pa-kaarten pa-kaarten--klein">
          {onderdelen.map((o) => (
            <li key={o}>
              <Link href={testPad(o, laag)} className="pa-kaart">
                <strong>{ONDERDEEL[o].titel}</strong>
                <small>{ONDERDEEL[o].kort}</small>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </TestSchil>
  )
}
