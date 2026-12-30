import Link from 'next/link'
import type { Metadata } from 'next'
import { Check, Minus } from 'lucide-react'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAGEN, LAAG_LABEL, ONDERDEEL, ONDERDELEN, zietOnderdeel } from '@/lib/personeel/lagen'
import { MEDEWERKER_LAGEN, MEDEWERKER_LAAG_LABEL } from '@/lib/personeel/invoer'
import { haalTeam } from '@/lib/personeel/rooster-opslag'
import { menuClub, testSessie } from '@/lib/personeel/club-keuze'
import { TestSchil } from '@/components/personeel/TestSchil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'

// /testomgeving/beheer (alleen regiomanager): wie welke laag heeft, wat elke
// laag ziet en wie al klaar is om in te loggen (e-mailadres en PT-app-account).
// Inloggen per medewerker komt pas als de app live gaat; tot dan eerlijk tonen
// wat er ontbreekt, zonder knoppen die nog niets doen.

export const metadata: Metadata = { title: 'Beheer' }

export default async function TestBeheer(props: PaginaProps) {
  const { laag, club } = await openPagina(props, 'beheer')
  if (!zietOnderdeel(laag, 'beheer')) return <GeenToegang laag={laag} onderdeel="beheer" club={club} />
  const team = await haalTeam(createLifeosAdminClient(), lifeosUserId())
  if (!team) return <TestSchil laag={laag} actief="beheer" club={club}><Foutmelding bericht="Beheer kon niet geladen worden. Vernieuw de pagina." /></TestSchil>
  const zonderMail = team.filter((m) => !m.email)
  const metPt = team.filter((m) => m.ptApp)

  return (
    <TestSchil laag={laag} actief="beheer" club={club}>
      <FfHero beeld="binnen" klein boventitel="Personeelsapp · Regiomanager" titel="Beheer">
        <p className="ff-hero-sub">{ONDERDEEL.beheer.perLaag.regio}</p>
      </FfHero>
      <div className="ptd-tegels">
        <Tegel getal={String(team.length)} label="Medewerkers" uitleg="in dienst" />
        <Tegel getal={String(team.length - zonderMail.length)} label="Met e-mailadres" uitleg="nodig om straks in te loggen" accent />
        <Tegel getal={String(metPt.length)} label="Met PT-app" uitleg="loggen nu al in" />
      </div>

      <section className="ptd-sectie" aria-labelledby="pa-rechten-kop">
        <div className="ptd-sectiekop"><h2 id="pa-rechten-kop">Wat elke laag ziet</h2><span>klik een laag om de app zo te bekijken</span></div>
        <div className="pa-tabel-wrap">
          <table className="pa-weektijden pa-rechten">
            <thead>
              <tr><th scope="col">Onderdeel</th>{LAGEN.map((l) => <th key={l} scope="col"><Link href={appPad(null, l, menuClub(testSessie(l), null))}>{LAAG_LABEL[l]}</Link></th>)}</tr>
            </thead>
            <tbody>
              {ONDERDELEN.map((o) => (
                <tr key={o}>
                  <th scope="row">{ONDERDEEL[o].titel}</th>
                  {LAGEN.map((l) => (
                    <td key={l}>{zietOnderdeel(l, o)
                      ? <Check aria-label="Ziet dit" size={16} className="pa-status-af" />
                      : <Minus aria-label="Ziet dit niet" size={16} className="pa-zacht" />}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="ptd-sectie" aria-labelledby="pa-acc-kop">
        <div className="ptd-sectiekop"><h2 id="pa-acc-kop">Klaar om in te loggen</h2><span>een e-mailadres is nodig voor het eerste wachtwoord</span></div>
        {zonderMail.length > 0 ? (
          <p className="ptd-hint pa-status-open">{zonderMail.length} {zonderMail.length === 1 ? 'medewerker heeft' : 'medewerkers hebben'} nog geen e-mailadres. Vul het in bij <Link href={appPad('team', 'regio', null)}>Team</Link> (Wijzigen).</p>
        ) : <p className="ptd-hint pa-status-af">Iedereen heeft een e-mailadres.</p>}
        {MEDEWERKER_LAGEN.map((l) => {
          const hier = team.filter((m) => m.laag === l)
          if (hier.length === 0) return null
          return (
            <div key={l} className="pa-beheer-groep">
              <h3>{MEDEWERKER_LAAG_LABEL[l]} ({hier.length})</h3>
              <ul className="pa-mensen pa-mensen--klein">
                {hier.map((m) => (
                  <li key={m.id} className={`pa-mens pa-kleur-${m.kleur}`}>
                    <span className="pa-mens-stip" aria-hidden />
                    <div className="pa-mens-tekst"><strong>{m.naam}</strong><small>{m.email ?? 'Geen e-mailadres'}</small></div>
                    <span className={m.email ? 'pa-status-af' : 'pa-status-open'}>{m.email ? 'Klaar' : 'Mist e-mail'}</span>
                    {m.ptApp ? <span className="pa-label">PT-app</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </section>
    </TestSchil>
  )
}
