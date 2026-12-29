import Link from 'next/link'
import type { Metadata } from 'next'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { LAAG_LABEL, ONDERDEEL, leesLaag, zietOnderdeel, type Laag } from '@/lib/personeel/lagen'
import { haalDiensten, haalTeam } from '@/lib/personeel/rooster-opslag'
import { urenTekst } from '@/lib/personeel/rooster'
import { isDatum } from '@/lib/personeel/tijd'
import { exportRegels, gewerktMin, naarCsv, periodeEind, periodeLabel, periodeVan, schuif, urenStand, type UrenPeriode } from '@/lib/personeel/uren'
import { VESTIGINGEN, VESTIGING_LABEL, leesVestiging, type Vestiging } from '@/lib/personeel/vestigingen'
import { dagKort } from '@/lib/personeel/taken-weergave'
import { TestSchil } from '@/components/personeel/TestSchil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { ExportKnoppen, GoedkeurKnop, TerugKnop, UrenRegel } from '@/components/personeel/uren/UrenActies'

// /testomgeving/uren: gewerkte uren per periode (21e t/m 20e). Trainer geeft
// per dienst de echte tijden door; clubmanager keurt goed (eigen vestiging);
// regiomanager ziet alles, exporteert voor de administratie en markeert als verwerkt.

export const metadata: Metadata = { title: 'Uren' }

const TESTLOCATIE: Vestiging = 'someren'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

interface Keuze { laag: Laag; periode: UrenPeriode; vestiging: Vestiging | null; wie: string | null }

function pad(k: Keuze): string {
  const q = new URLSearchParams()
  if (k.laag !== 'regio') q.set('als', k.laag)
  q.set('periode', k.periode.van)
  if (k.vestiging) q.set('vestiging', k.vestiging)
  if (k.wie) q.set('wie', k.wie)
  return `/testomgeving/uren?${q.toString()}`
}

const STATUS: Record<string, string> = { gepland: 'Nog doorgeven', doorgegeven: 'Wacht op goedkeuring', goedgekeurd: 'Goedgekeurd', verwerkt: 'Verwerkt' }

export default async function TestUren({ searchParams }: Props) {
  await eisTestToegang()
  const zoek = await searchParams
  const laag = leesLaag(zoek.als)
  if (!zietOnderdeel(laag, 'uren')) return <GeenToegang laag={laag} onderdeel="uren" />
  const vandaag = dagSleutelNl(new Date())
  const periode = periodeVan(isDatum(zoek.periode) ? zoek.periode : vandaag)
  const vestiging = laag === 'regio' ? leesVestiging(zoek.vestiging) : TESTLOCATIE
  const admin = createLifeosAdminClient()
  const [team, alle] = await Promise.all([haalTeam(admin, lifeosUserId()), haalDiensten(admin, lifeosUserId(), periode.van, periodeEind(periode), vestiging)])
  if (!team || !alle) {
    return <TestSchil laag={laag} actief="uren"><Foutmelding bericht="De uren konden niet geladen worden. Vernieuw de pagina." /></TestSchil>
  }
  const naam = new Map(team.map((m) => [m.id, m.naam]))
  const werk = alle.filter((d) => d.medewerkerId && d.uursoort === 'werk')
  const metDiensten = team.filter((m) => werk.some((d) => d.medewerkerId === m.id))
  const wieRuw = typeof zoek.wie === 'string' ? zoek.wie : null
  const wie = laag === 'trainer' ? (metDiensten.find((m) => m.id === wieRuw)?.id ?? metDiensten[0]?.id ?? null) : null
  const k: Keuze = { laag, periode, vestiging, wie }

  const kop = (
    <>
      <FfHero beeld="team" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel="Uren">
        <p className="ff-hero-sub">{ONDERDEEL.uren.perLaag[laag]}</p>
      </FfHero>
      <nav className="pa-weeknav" aria-label="Periode kiezen">
        <Link className="ptd-knop ptd-knop--klein" href={pad({ ...k, periode: schuif(periode, -1) })}>Vorige</Link>
        <strong>{periodeLabel(periode)}</strong>
        <Link className="ptd-knop ptd-knop--klein" href={pad({ ...k, periode: schuif(periode, 1) })}>Volgende</Link>
        {periodeVan(vandaag).van !== periode.van ? <Link className="ptd-tekstknop" href={pad({ ...k, periode: periodeVan(vandaag) })}>Deze periode</Link> : null}
      </nav>
    </>
  )

  if (laag === 'trainer') {
    const mijn = werk.filter((d) => d.medewerkerId === wie)
    const stand = urenStand(mijn, vandaag)[0]
    return (
      <TestSchil laag={laag} actief="uren">
        {kop}
        <nav className="pa-rij" aria-label="Bekijk als medewerker">
          {metDiensten.map((m) => <Link key={m.id} className="ptd-chip" href={pad({ ...k, wie: m.id })} aria-current={m.id === wie ? 'true' : undefined}>{m.naam}</Link>)}
        </nav>
        <div className="ptd-tegels">
          <Tegel getal={String(stand?.teLaat ?? 0)} label="Nog doorgeven" uitleg="diensten die al voorbij zijn" accent={(stand?.teLaat ?? 0) > 0} />
          <Tegel getal={urenTekst(stand?.minuten ?? 0)} label="Doorgegeven" uitleg="uur deze periode" />
          <Tegel getal={String((stand?.goedgekeurd ?? 0) + (stand?.verwerkt ?? 0))} label="Goedgekeurd" uitleg="diensten" />
        </div>
        <section className="ptd-sectie" aria-labelledby="pa-mijn-kop">
          <div className="ptd-sectiekop"><h2 id="pa-mijn-kop">Jouw diensten</h2><span>vul de echte tijden in na je dienst</span></div>
          {mijn.length === 0 ? <p className="ptd-hint">Geen diensten in deze periode{vestiging ? ` in ${VESTIGING_LABEL[vestiging]}` : ''}.</p> : (
            <ul className="pa-mensen">
              {mijn.map((d) => (
                <li key={d.id} className="pa-uren-dienst">
                  <div className="pa-mens-tekst">
                    <strong>{dagKort(d.datum)} · {d.begin}–{d.eind}</strong>
                    <span>{VESTIGING_LABEL[d.vestiging]} · <span className={d.uurStatus === 'gepland' && d.datum < vandaag ? 'pa-status-open' : undefined}>{STATUS[d.uurStatus]}</span></span>
                  </div>
                  {(d.uurStatus === 'gepland' || d.uurStatus === 'doorgegeven') && d.datum <= vandaag ? (
                    <UrenRegel d={{ id: d.id, begin: d.gewerktBegin ?? d.begin, eind: d.gewerktEind ?? d.eind, pauzeMin: d.pauzeMin, opmerking: d.urenOpmerking, doorgegeven: d.uurStatus === 'doorgegeven' }} />
                  ) : d.uurStatus !== 'gepland' ? <small className="pa-zacht">{urenTekst(gewerktMin(d))} uur{d.goedgekeurdDoor ? ` · goedgekeurd door ${d.goedgekeurdDoor}` : ''}</small> : <small className="pa-zacht">Nog niet geweest</small>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </TestSchil>
    )
  }

  const stand = urenStand(werk, vandaag).sort((a, b) => (naam.get(a.medewerkerId) ?? '').localeCompare(naam.get(b.medewerkerId) ?? ''))
  const wachten = werk.filter((d) => d.uurStatus === 'doorgegeven')
  const goed = werk.filter((d) => d.uurStatus === 'goedgekeurd')
  const totaal = stand.reduce((s, x) => s + x.minuten, 0)

  return (
    <TestSchil laag={laag} actief="uren">
      {kop}
      {laag === 'regio' ? (
        <nav className="pa-rij" aria-label="Vestiging">
          <Link className="ptd-chip" href={pad({ ...k, vestiging: null })} aria-current={vestiging === null ? 'true' : undefined}>Alle</Link>
          {VESTIGINGEN.map((v) => <Link key={v} className="ptd-chip" href={pad({ ...k, vestiging: v })} aria-current={v === vestiging ? 'true' : undefined}>{VESTIGING_LABEL[v]}</Link>)}
        </nav>
      ) : null}
      <div className="ptd-tegels">
        <Tegel getal={String(wachten.length)} label="Wacht op goedkeuring" uitleg="diensten" accent={wachten.length > 0} />
        <Tegel getal={String(stand.reduce((s, x) => s + x.teLaat, 0))} label="Nog niet doorgegeven" uitleg="voorbije diensten" />
        <Tegel getal={urenTekst(totaal)} label="Uren" uitleg="doorgegeven deze periode" />
      </div>

      <section className="ptd-sectie" aria-labelledby="pa-wacht-kop">
        <div className="ptd-sectiekop"><h2 id="pa-wacht-kop">Goedkeuren</h2><span>{vestiging ? VESTIGING_LABEL[vestiging] : 'alle vestigingen'}</span></div>
        {wachten.length === 0 ? <p className="ptd-hint">Niets dat op goedkeuring wacht.</p> : (
          <>
            <GoedkeurKnop ids={wachten.map((d) => d.id)} label={`Alles goedkeuren (${wachten.length})`} />
            <ul className="pa-mensen pa-mensen--klein">
              {wachten.map((d) => (
                <li key={d.id} className="pa-mens">
                  <div className="pa-mens-tekst">
                    <strong>{naam.get(d.medewerkerId as string) ?? 'Onbekend'} · {dagKort(d.datum)}</strong>
                    <span>{d.gewerktBegin}–{d.gewerktEind}{d.pauzeMin ? `, ${d.pauzeMin} min pauze` : ''} · {urenTekst(gewerktMin(d))} uur (gepland {d.begin}–{d.eind})</span>
                    {d.urenOpmerking ? <small>{d.urenOpmerking}</small> : null}
                  </div>
                  <GoedkeurKnop ids={[d.id]} label="Goedkeuren" />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="ptd-sectie" aria-labelledby="pa-stand-kop">
        <div className="ptd-sectiekop"><h2 id="pa-stand-kop">Per medewerker</h2><span>{periodeLabel(periode)}</span></div>
        {stand.length === 0 ? <p className="ptd-hint">Nog geen ingeplande diensten in deze periode. Uren komen uit het rooster.</p> : (
          <div className="pa-tabel-wrap">
            <table className="pa-weektijden">
              <thead><tr><th scope="col">Medewerker</th><th scope="col">Uren</th><th scope="col">Nog doorgeven</th><th scope="col">Wacht</th><th scope="col">Goedgekeurd</th><th scope="col">Verwerkt</th></tr></thead>
              <tbody>
                {stand.map((s) => (
                  <tr key={s.medewerkerId}>
                    <th scope="row">{naam.get(s.medewerkerId) ?? 'Onbekend'}</th>
                    <td>{urenTekst(s.minuten)}</td>
                    <td className={s.teLaat > 0 ? 'pa-status-open' : undefined}>{s.gepland}{s.teLaat > 0 ? ` (${s.teLaat} te laat)` : ''}</td>
                    <td>{s.doorgegeven}</td><td>{s.goedgekeurd}</td><td>{s.verwerkt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {goed.length > 0 ? (
        <section className="ptd-sectie" aria-labelledby="pa-goed-kop">
          <div className="ptd-sectiekop"><h2 id="pa-goed-kop">Goedgekeurd</h2><span>{goed.length} diensten</span></div>
          {laag === 'regio' ? (
            <ExportKnoppen csv={naarCsv(exportRegels(alle, (id) => naam.get(id) ?? 'Onbekend'))} bestand={`uren-${periode.van}${vestiging ? `-${vestiging}` : ''}.csv`} ids={goed.map((d) => d.id)} />
          ) : null}
          <ul className="pa-mensen pa-mensen--klein">
            {goed.slice(0, 40).map((d) => (
              <li key={d.id} className="pa-mens">
                <div className="pa-mens-tekst"><strong>{naam.get(d.medewerkerId as string) ?? 'Onbekend'} · {dagKort(d.datum)}</strong><span>{urenTekst(gewerktMin(d))} uur · door {d.goedgekeurdDoor ?? 'onbekend'}</span></div>
                <TerugKnop id={d.id} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </TestSchil>
  )
}
