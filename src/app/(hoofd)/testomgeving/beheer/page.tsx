import Link from 'next/link'
import type { Metadata } from 'next'
import { Check, Minus } from 'lucide-react'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { LIVE, appPad } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAGEN, LAAG_LABEL, ONDERDEEL, ONDERDELEN, zietOnderdeel } from '@/lib/personeel/lagen'
import { MEDEWERKER_LAGEN, MEDEWERKER_LAAG_LABEL } from '@/lib/personeel/invoer'
import { haalTeam } from '@/lib/personeel/rooster-opslag'
import { haalAccounts } from '@/lib/personeel/accounts'
import { mailKlaar } from '@/lib/personeel/inlog-mail'
import { VESTIGINGEN, VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { AccountKnop } from '@/components/personeel/team/AccountKnop'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'

// /testomgeving/beheer (alleen regiomanager): wie welke laag heeft, wat elke
// laag ziet, wie kan inloggen en de clubcomputers. Uitnodigen kan pas als de app
// live staat; tot dan staat er eerlijk wat er nog ontbreekt.

export const metadata: Metadata = { title: 'Beheer' }

export default async function TestBeheer(props: PaginaProps) {
  const { toegang, laag, club } = await openPagina(props, 'beheer')
  if (!zietOnderdeel(laag, 'beheer')) return <GeenToegang toegang={toegang} onderdeel="beheer" club={club} />
  const admin = createLifeosAdminClient()
  const [team, accounts] = await Promise.all([haalTeam(admin, lifeosUserId()), haalAccounts(admin, lifeosUserId())])
  if (!team || !accounts) return <Schil toegang={toegang} actief="beheer" club={club}><Foutmelding bericht="Beheer kon niet geladen worden. Vernieuw de pagina." /></Schil>
  const zonderMail = team.filter((m) => !m.email)
  const kanIn = new Set(accounts.filter((a) => a.heeftWachtwoord).map((a) => a.medewerkerId ?? a.vestiging))

  return (
    <Schil toegang={toegang} actief="beheer" club={club}>
      <FfHero beeld="binnen" klein boventitel="Personeelsapp · Regiomanager" titel="Beheer">
        <p className="ff-hero-sub">{ONDERDEEL.beheer.perLaag.regio}</p>
      </FfHero>
      <div className="ptd-tegels">
        <Tegel getal={String(team.length)} label="Medewerkers" uitleg="in dienst" />
        <Tegel getal={String(team.length - zonderMail.length)} label="Met e-mailadres" uitleg="nodig om straks in te loggen" accent />
        <Tegel getal={String(team.filter((m) => kanIn.has(m.id)).length)} label="Kan inloggen" uitleg="heeft een wachtwoord gekozen" />
      </div>

      <section className="ptd-sectie" aria-labelledby="pa-rechten-kop">
        <div className="ptd-sectiekop"><h2 id="pa-rechten-kop">Wat elke laag ziet</h2><span>per functie</span></div>
        <div className="pa-tabel-wrap">
          <table className="pa-weektijden pa-rechten">
            <thead>
              <tr><th scope="col">Onderdeel</th>{LAGEN.map((l) => <th key={l} scope="col">{LAAG_LABEL[l]}</th>)}</tr>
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

      {LIVE ? null : <p className="ptd-hint pa-status-open">De app staat nog niet live. Uitnodigen kan zodra NEXT_PUBLIC_PERSONEEL_LIVE op 1 staat.</p>}
      {mailKlaar() ? null : <p className="ptd-hint">Mailen staat nog uit (PT_MAIL_VAN en RESEND_API_KEY). Een uitnodiging geeft dan een link die je zelf doorstuurt.</p>}

      <section className="ptd-sectie" aria-labelledby="pa-pc-kop">
        <div className="ptd-sectiekop"><h2 id="pa-pc-kop">Clubcomputers</h2><span>inloggen met de naam van de club</span></div>
        <ul className="pa-mensen pa-mensen--klein">
          {VESTIGINGEN.map((v) => (
            <li key={v} className="pa-mens">
              <div className="pa-mens-tekst"><strong>{VESTIGING_LABEL[v]}</strong><small>{kanIn.has(v) ? 'Ingesteld' : 'Nog geen wachtwoord'}</small></div>
              {LIVE ? <AccountKnop wie={{ vestiging: v }} naam={`de clubcomputer van ${VESTIGING_LABEL[v]}`} heeftWachtwoord={kanIn.has(v)} /> : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="ptd-sectie" aria-labelledby="pa-acc-kop">
        <div className="ptd-sectiekop"><h2 id="pa-acc-kop">Inloggen</h2><span>met e-mailadres en een eigen wachtwoord</span></div>
        {zonderMail.length > 0 ? (
          <p className="ptd-hint pa-status-open">{zonderMail.length} {zonderMail.length === 1 ? 'medewerker heeft' : 'medewerkers hebben'} nog geen e-mailadres. Vul het in bij <Link href={appPad('team', null)}>Team</Link> (Wijzigen).</p>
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
                    <span className={kanIn.has(m.id) ? 'pa-status-af' : m.email ? 'pa-zacht' : 'pa-status-open'}>{kanIn.has(m.id) ? 'Kan inloggen' : m.email ? 'Nog niet uitgenodigd of gekozen' : 'Mist e-mail'}</span>
                    {LIVE && m.email ? <AccountKnop wie={{ id: m.id }} naam={m.naam} heeftWachtwoord={kanIn.has(m.id)} /> : null}
                    {m.ptApp ? <span className="pa-label">PT-app</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </section>
    </Schil>
  )
}
