import Link from 'next/link'
import type { Metadata } from 'next'
import { MapPin, Phone, Mail, Users, ListChecks } from 'lucide-react'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { staatUit } from '@/lib/personeel/instellingen'
import { haalInrichting } from '@/lib/personeel/inricht-opslag'
import { MEDEWERKER_LAAG_LABEL } from '@/lib/personeel/invoer'
import { nlDelen } from '@/lib/personeel/tijd'
import { VESTIGINGEN, VESTIGING_LABEL, isPremium, type Vestiging } from '@/lib/personeel/vestigingen'
import '@/components/personeel/taken-clubzaken.css'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { VestigingFormulier } from '@/components/personeel/inrichten/VestigingFormulier'
import { WeekTijden } from '@/components/personeel/vestigingen/WeekTijden'

// /testomgeving/[club/]vestigingen: de 8 clubs met adres, contact, openingstijden en
// bemande uren, plus wie er werkt en hoeveel taken er zijn. Eersel is premium
// (horeca, eigen tijden). Regiomanager ziet en wijzigt alles; de clubmanager
// ziet de eigen vestiging.

export const metadata: Metadata = { title: 'Vestigingen' }

export default async function TestVestigingen(props: PaginaProps) {
  const { toegang, laag, club, vestiging: gekozen, zoek } = await openPagina(props, 'vestigingen')
  if (!zietOnderdeel(laag, 'vestigingen')) return <GeenToegang toegang={toegang} onderdeel="vestigingen" club={club} />
  const data = await haalInrichting(createLifeosAdminClient(), lifeosUserId())
  if (!data) {
    return <Schil toegang={toegang} actief="vestigingen" club={club}><Foutmelding bericht="De vestigingen konden niet geladen worden. Vernieuw de pagina." /></Schil>
  }
  const gegevens = (v: Vestiging) => data.vestigingen.find((x) => x.vestiging === v)
    ?? { vestiging: v, adres: null, telefoon: null, email: null, openingstijden: {}, bemand: {}, gecontroleerdOp: null }
  const team = (v: Vestiging) => data.team.filter((m) => m.laag !== 'eigenaar' && m.vestigingen.includes(v))
  const weekdag = nlDelen(new Date()).weekdag
  const taken = (v: Vestiging) => data.taken.filter((t) => t.vestiging === v).length

  if (gekozen) {
    const g = gegevens(gekozen)
    const mensen = team(gekozen)
    const managers = mensen.filter((m) => m.laag === 'clubmanager')
    const wijzig = laag === 'regio' && zoek.wijzig === '1'
    return (
      <Schil toegang={toegang} actief="vestigingen" club={club}>
        <FfHero beeld="binnen" klein boventitel={isPremium(gekozen) ? 'Premium vestiging · met horeca' : 'Vestiging'} titel={VESTIGING_LABEL[gekozen]}>
          <p className="ff-hero-sub">{g.adres ?? 'Nog geen adres'}</p>
        </FfHero>
        <nav className="pa-rij" aria-label="Acties">
          {laag === 'regio' && !wijzig ? <Link href={appPad('vestigingen', gekozen, { wijzig: '1' })} className="ptd-chip">Gegevens wijzigen</Link> : null}
          {staatUit(toegang.uit, gekozen, 'taken') ? null : <Link href={appPad('taken', gekozen)} className="ptd-chip">Taken van vandaag</Link>}
        </nav>

        {wijzig ? <VestigingFormulier key={gekozen} gegevens={g} /> : (
          <div className="pa-vest-detail">
            <section className="pa-paneel" aria-labelledby="pa-contact-kop">
              <h2 id="pa-contact-kop">Contact</h2>
              <ul className="pa-feiten">
                <li><MapPin aria-hidden size={16} /> {g.adres ?? <span className="pa-status-open">Geen adres</span>}</li>
                <li><Phone aria-hidden size={16} /> {g.telefoon ? <a href={`tel:${g.telefoon.replace(/\s/g, '')}`}>{g.telefoon}</a> : <span className="pa-zacht">Geen telefoon</span>}</li>
                <li><Mail aria-hidden size={16} /> {g.email ? <a href={`mailto:${g.email}`}>{g.email}</a> : <span className="pa-zacht">Geen e-mail</span>}</li>
              </ul>
              <h2>Leiding</h2>
              <p>{managers.length > 0 ? managers.map((m) => m.naam).join(', ') : <span className="pa-status-open">Nog geen clubmanager</span>}</p>
            </section>
            <section className="pa-paneel" aria-labelledby="pa-tijden-kop">
              <h2 id="pa-tijden-kop">Openingstijden</h2>
              <WeekTijden open={g.openingstijden} bemand={g.bemand} />
            </section>
          </div>
        )}

        <section className="ptd-sectie" aria-labelledby="pa-vteam-kop">
          <div className="ptd-sectiekop"><h2 id="pa-vteam-kop">Team</h2><span>{mensen.length} {mensen.length === 1 ? 'medewerker' : 'medewerkers'}</span></div>
          {mensen.length === 0 ? <p className="ptd-hint">Hier werkt nog niemand. Toevoegen kan bij Team.</p> : (
            <ul className="pa-mensen">
              {mensen.map((m) => (
                <li key={m.id} className={`pa-mens pa-kleur-${m.kleur}`}>
                  <span className="pa-mens-stip" aria-hidden />
                  <div className="pa-mens-tekst"><strong>{m.naam}</strong><span>{MEDEWERKER_LAAG_LABEL[m.laag]}</span></div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Schil>
    )
  }

  return (
    <Schil toegang={toegang} actief="vestigingen" club={club}>
      <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel="Vestigingen">
        <p className="ff-hero-sub">{ONDERDEEL.vestigingen.perLaag[laag]} Zeven basic, Eersel premium met horeca.</p>
      </FfHero>
      <ul className="pa-vest-kaarten">
        {VESTIGINGEN.map((v) => {
          const g = gegevens(v)
          const mensen = team(v)
          const manager = mensen.find((m) => m.laag === 'clubmanager')
          const vandaag = g.openingstijden[weekdag]
          return (
            <li key={v}>
              <Link href={appPad('vestigingen', v)} className={`pa-vest-kaart${isPremium(v) ? ' is-premium' : ''}`}>
                <span className="pa-vest-soort">{isPremium(v) ? 'Premium' : 'Basic'}</span>
                <strong>{VESTIGING_LABEL[v]}</strong>
                <small>{g.adres ?? 'Nog geen adres'}</small>
                <span className="pa-vest-vandaag">{vandaag ? `Vandaag open ${vandaag[0]} tot ${vandaag[1]}` : 'Vandaag dicht'}</span>
                <span className="pa-vest-cijfers">
                  <span><Users aria-hidden size={14} /> {mensen.length}</span>
                  <span><ListChecks aria-hidden size={14} /> {taken(v)} taken</span>
                </span>
                <span className={manager ? 'pa-zacht' : 'pa-status-open'}>{manager ? `Clubmanager: ${manager.naam}` : 'Nog geen clubmanager'}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </Schil>
  )
}
