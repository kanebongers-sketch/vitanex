import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Plus } from 'lucide-react'
import { ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'
import { zietClubcheck } from '@/lib/lifeos/leads/links'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { haalClubchecks } from '@/lib/lifeos/pt-dashboard/clubcheck-opslag'
import { PUNT_LABEL, clubcheckStats, leesMaand, maandLabel, maandVan, plusMaanden } from '@/lib/lifeos/pt-dashboard/clubcheck'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { ClubOverzicht } from '@/components/lifeos/pt-clubcheck/ClubOverzicht'
import { PuntenTabel } from '@/components/lifeos/pt-clubcheck/PuntenTabel'
import { CheckLijst } from '@/components/lifeos/pt-clubcheck/CheckLijst'
import { cijferTekst } from '@/components/lifeos/pt-clubcheck/weergave'

// /<eigenaar|beheerder>/clubcheck — de club checks van de regiomanager (Kane)
// per kalendermaand: cijfer per club, verloop, de 8 punten per club en de
// bezoeken. Kane vult in, eigenaren kijken mee; iedereen anders krijgt een 404.

export const metadata: Metadata = { title: 'Club check · Fit Factory PT' }

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function ClubcheckPagina({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const s = await ptSessie(pt)
  if (!s?.ingelogd) return null
  if (!zietClubcheck(s.link.rol)) notFound()

  const checks = await haalClubchecks(s.admin, s.link.userId)
  if (!checks) return <Foutmelding bericht="De club checks konden niet geladen worden. Vernieuw de pagina." />
  const vandaag = dagSleutelNl(new Date())
  const maand = leesMaand(zoek.maand, vandaag)
  const stats = clubcheckStats(checks, maand, vandaag)
  const basis = `/${s.link.code}/clubcheck`
  const beheerder = s.link.rol === 'beheerder'
  const nietBezocht = stats.clubs.filter((c) => c.bezoekenMaand === 0).length
  const volgende = plusMaanden(maand, 1)
  const inMaand = checks.filter((c) => maandVan(c.datum) === maand)

  return (
    <>
      <FfHero beeld="loopband" boventitel="Fit Factory · regiomanager" titel="Club check">
        <p className="ff-hero-sub">
          Elk bezoek een cijfer van 1 tot 10 op 8 punten, per kalendermaand.{beheerder ? '' : ' Kane vult dit in; jij kijkt mee.'}
        </p>
      </FfHero>

      <nav className="ccx-maandnav" aria-label="Maand kiezen">
        <Link className="ptd-knop ptd-knop--klein" href={`${basis}?maand=${plusMaanden(maand, -1)}`}>Vorige</Link>
        <strong>{maandLabel(maand)}</strong>
        {volgende <= maandVan(vandaag) ? <Link className="ptd-knop ptd-knop--klein" href={`${basis}?maand=${volgende}`}>Volgende</Link> : <span />}
        {beheerder ? (
          <Link className="ptd-knop ptd-knop--primair ptd-rechts" href={`${basis}/nieuw`}><Plus size={15} aria-hidden /> Nieuwe club check</Link>
        ) : null}
      </nav>

      <div className="ptd-tegels">
        <Tegel getal={String(stats.bezoeken)} label="Bezoeken" uitleg={maandLabel(maand)} />
        <Tegel getal={cijferTekst(stats.cijfer)} label="Gemiddeld cijfer" uitleg="alle clubs" accent />
        <Tegel getal={stats.zwakste ? cijferTekst(stats.zwakste.gemiddelde) : '–'} label="Zwakste punt" uitleg={stats.zwakste ? PUNT_LABEL[stats.zwakste.punt] : 'nog geen scores'} />
        <Tegel getal={String(nietBezocht)} label="Nog niet bezocht" uitleg={`van ${stats.clubs.length} clubs deze maand`} />
      </div>

      <section className="ptd-sectie" aria-labelledby="ccx-clubs-kop">
        <div className="ptd-sectiekop">
          <h2 id="ccx-clubs-kop">Per club</h2>
          <span>cijfer van de maand, onder de 6 in koraal</span>
        </div>
        <ClubOverzicht clubs={stats.clubs} trendMaanden={stats.trendMaanden} />
      </section>

      {stats.bezoeken > 0 ? (
        <section className="ptd-sectie" aria-labelledby="ccx-punten-kop">
          <div className="ptd-sectiekop">
            <h2 id="ccx-punten-kop">De 8 punten</h2>
            <span>gemiddelde per club in {maandLabel(maand)}</span>
          </div>
          <PuntenTabel clubs={stats.clubs} totaal={stats.punten} />
        </section>
      ) : null}

      <section className="ptd-sectie" aria-labelledby="ccx-bezoeken-kop">
        <div className="ptd-sectiekop">
          <h2 id="ccx-bezoeken-kop">Bezoeken</h2>
          <span>{maandLabel(maand)}</span>
        </div>
        {inMaand.length === 0 ? (
          <p className="ptd-leeg">{beheerder ? 'Nog geen club check deze maand. Begin met Nieuwe club check.' : 'Nog geen club check deze maand.'}</p>
        ) : (
          <CheckLijst checks={inMaand} basis={basis} />
        )}
      </section>
    </>
  )
}
