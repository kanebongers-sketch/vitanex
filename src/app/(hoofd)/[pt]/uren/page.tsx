import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft, Send } from 'lucide-react'
import { zietUren } from '@/lib/lifeos/leads/links'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { dagKort } from '@/lib/lifeos/pt-dashboard/datum'
import { eigenaarGegevens, ptGegevens, ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'
import { haalTrainers } from '@/lib/lifeos/pt-dashboard/team-opslag'
import { haalBevestigingen, type Bevestiging } from '@/lib/lifeos/pt-uren/bevestigingen-opslag'
import { haalDeadline } from '@/lib/lifeos/pt-uren/deadline-opslag'
import { laadUren, type UrenUitkomst } from '@/lib/lifeos/pt-uren/laden'
import { doorgeefStand, leesPeriode, nietInApp, periodeVan, periodeVerschuif, urenTekst, type Periode } from '@/lib/lifeos/pt-uren/uren'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { param } from '@/components/lifeos/pt-eigenaar/FilterRij'
import { TeVerbeteren, UrenVanPt } from '@/components/lifeos/pt-uren/UrenVanPt'
import { UrenTeam } from '@/components/lifeos/pt-uren/UrenTeam'
import { DeadlineKiezer } from '@/components/lifeos/pt-uren/DeadlineKiezer'
import { plusDagen } from '@/lib/lifeos/pt-dashboard/abonnementen'

// /<naam>/uren — de PT-uren per periode (21e t/m 20e) uit de Google-agenda
// "Fit Factory Personal Training" (besluit Kane 26-12-2026). Een PT'er ziet en
// bevestigt alleen de eigen uren; Kane en de eigenaren zien iedereen. Een
// clubmanager krijgt een 404. Geen bedragen.

export const metadata: Metadata = { title: 'Uren · Fit Factory PT' }

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function periodeTekst(p: Periode): string {
  return `${dagKort(p.van)} t/m ${dagKort(p.tot)}`
}

function PeriodeNav({ periode, vandaag, href }: { periode: Periode; vandaag: string; href: (p: Periode) => string }) {
  const volgende = periodeVerschuif(periode, 1)
  return (
    <nav className="ccx-maandnav" aria-label="Periode kiezen">
      <Link className="ptd-knop ptd-knop--klein" href={href(periodeVerschuif(periode, -1))}>Vorige</Link>
      <strong>{periodeTekst(periode)}</strong>
      {volgende.van <= periodeVan(vandaag).van ? <Link className="ptd-knop ptd-knop--klein" href={href(volgende)}>Volgende</Link> : <span />}
    </nav>
  )
}

function AgendaMelding({ uren, beheerder }: { uren: Exclude<UrenUitkomst, { staat: 'ok' }>; beheerder: boolean }) {
  if (uren.staat === 'geen_agenda') {
    return <Foutmelding bericht={beheerder ? 'De agenda "Fit Factory Personal Training" staat niet in het Google-account dat aan LifeOS gekoppeld is.' : 'De PT-agenda is nu niet te lezen. Probeer het later opnieuw.'} />
  }
  if (uren.staat === 'niet_gekoppeld') {
    return <Foutmelding bericht={beheerder ? 'LifeOS is niet (meer) aan Google gekoppeld. Koppel de agenda opnieuw in LifeOS.' : 'De PT-agenda is nu niet te lezen. Probeer het later opnieuw.'} />
  }
  return <Foutmelding bericht="De agenda kon niet gelezen worden. Vernieuw de pagina." />
}

/** Bovenaan Mijn uren: de deadline, hoe het doorgeven ervoor staat en de knop ernaartoe. */
function DoorgevenBlok({ code, periode, vandaag, deadline, bevestiging, ptMinuten }: { code: string; periode: Periode; vandaag: string; deadline: string; bevestiging: Bevestiging | null; ptMinuten: number }) {
  const veranderd = bevestiging !== null && bevestiging.ptMinuten !== ptMinuten
  const stand = doorgeefStand(deadline, vandaag, bevestiging?.bevestigdOp.slice(0, 10) ?? null)
  const opDeadline = dagKort(deadline)
  const tekst = bevestiging
    ? `Doorgegeven op ${dagKort(bevestiging.bevestigdOp.slice(0, 10))}: ${urenTekst(bevestiging.ptMinuten)}.${veranderd ? ` De agenda is daarna veranderd (nu ${urenTekst(ptMinuten)}). Geef je uren opnieuw door.` : ''}`
    : stand === 'te_laat'
      ? `De deadline was ${opDeadline}. Geef je uren zo snel mogelijk door.`
      : stand === 'vandaag'
        ? 'Vandaag is de deadline. Geef je uren vandaag door.'
        : stand === 'binnenkort'
          ? `Geef je uren door voor ${opDeadline}.`
          : `Deadline: ${opDeadline}. Vanaf een week ervoor kun je doorgeven; binnen of buiten dienst kiezen kan nu al.`
  const dringend = !bevestiging ? stand === 'te_laat' || stand === 'vandaag' : veranderd
  return (
    <section className="ptd-sectie uren-bevestig" aria-label="Uren doorgeven">
      <p className={dringend ? 'ptd-tekst uren-dringend' : bevestiging ? 'ptd-tekst ptd-zacht' : 'ptd-tekst'}>{tekst}</p>
      <Link className={bevestiging && !veranderd ? 'ptd-knop' : 'ptd-knop ptd-knop--primair'} href={`/${code}/uren/doorgeven?periode=${periode.van}`}>
        <Send size={16} aria-hidden /> {bevestiging ? 'Bekijk of geef opnieuw door' : 'Uren doorgeven'}
      </Link>
    </section>
  )
}

export default async function UrenPagina({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const s = await ptSessie(pt)
  if (!s?.ingelogd) return null
  if (!zietUren(s.link.rol)) notFound()

  const vandaag = dagSleutelNl(new Date())
  const periode = leesPeriode(param(zoek, 'periode'), vandaag)
  const basis = `/${s.link.code}/uren`
  const href = (p: Periode) => `${basis}?periode=${p.van}`
  const kop = (
    <FfHero beeld="stretch" boventitel="Fit Factory PT · uren" titel={s.link.rol === 'pt' ? 'Mijn uren' : 'PT-uren'}>
      <p className="ff-hero-sub">Uit de agenda Fit Factory Personal Training, per periode van de 21e tot en met de 20e. Alleen PT-sessies tellen; intake, checks en metingen niet. Een titel die erop lijkt telt ook mee.</p>
    </FfHero>
  )

  if (s.link.rol === 'pt') {
    const [g, trainers, bevestigingen, deadline] = await Promise.all([ptGegevens(pt), haalTrainers(s.admin, s.link.userId), haalBevestigingen(s.admin, s.link.userId, periode.van), haalDeadline(s.admin, s.link.userId, periode)])
    if (!g?.klanten || !trainers) return <>{kop}<Foutmelding bericht="Je uren konden niet geladen worden. Vernieuw de pagina." /></>
    const uren = await laadUren(s.admin, s.link.userId, trainers, periode)
    if (uren.staat !== 'ok') return <>{kop}<PeriodeNav periode={periode} vandaag={vandaag} href={href} /><AgendaMelding uren={uren} beheerder={false} /></>
    const eigen = uren.overzicht.perPt.find((p) => p.ptId === s.link.persoonId)
    if (!eigen) return <>{kop}<Foutmelding bericht="Je staat (nog) niet in het PT-team." /></>
    const bevestiging = bevestigingen?.get(s.link.persoonId) ?? null
    return (
      <>
        {kop}
        <PeriodeNav periode={periode} vandaag={vandaag} href={href} />
        <DoorgevenBlok code={s.link.code} periode={periode} vandaag={vandaag} deadline={deadline.datum} bevestiging={bevestiging} ptMinuten={eigen.ptMinuten} />
        <UrenVanPt uren={eigen} nieuweKlanten={nietInApp(eigen, g.klanten.map((k) => k.naam))} toevoegenVia={`/${s.link.code}/klanten`} eigen />
      </>
    )
  }

  const [eg, bevestigingen, deadline] = await Promise.all([eigenaarGegevens(pt), haalBevestigingen(s.admin, s.link.userId, periode.van), haalDeadline(s.admin, s.link.userId, periode)])
  if (!eg?.team) return <>{kop}<Foutmelding bericht="Het team kon niet geladen worden. Vernieuw de pagina." /></>
  const team = eg.team
  const uren = await laadUren(s.admin, s.link.userId, team.team, periode)
  if (uren.staat !== 'ok') return <>{kop}<PeriodeNav periode={periode} vandaag={vandaag} href={href} /><AgendaMelding uren={uren} beheerder={s.link.rol === 'beheerder'} /></>
  const namenVan = (id: string) => (team.klanten.get(id) ?? []).map((k) => k.naam)
  const gekozen = param(zoek, 'pt')
  const detail = gekozen ? uren.overzicht.perPt.find((p) => p.ptId === gekozen) : undefined

  if (detail) {
    return (
      <>
        {kop}
        <Link href={href(periode)} className="ptd-link ffdos-terug"><ChevronLeft size={16} aria-hidden /> Hele team</Link>
        <h2 className="ptd-titel">{detail.naam}</h2>
        <PeriodeNav periode={periode} vandaag={vandaag} href={(p) => `${href(p)}&pt=${detail.ptId}`} />
        <UrenVanPt uren={detail} nieuweKlanten={nietInApp(detail, namenVan(detail.ptId))} eigen={false} />
      </>
    )
  }

  const rijen = uren.overzicht.perPt.map((u) => ({ uren: u, nietInApp: nietInApp(u, namenVan(u.ptId)).length, bevestiging: bevestigingen?.get(u.ptId) ?? null }))
  return (
    <>
      {kop}
      <PeriodeNav periode={periode} vandaag={vandaag} href={href} />
      {s.link.rol === 'beheerder' ? (
        <DeadlineKiezer code={s.link.code} periode={periode.van} deadline={deadline.datum} min={periode.van} max={plusDagen(periode.tot, 31)} />
      ) : (
        <p className="ptd-tekst ptd-zacht">Deadline doorgeven: {dagKort(deadline.datum)}.</p>
      )}
      <section className="ptd-sectie" aria-labelledby="uren-team-kop">
        <div className="ptd-sectiekop">
          <h2 id="uren-team-kop">Per PT&apos;er</h2>
          <span>klik een naam voor de afspraken</span>
        </div>
        <UrenTeam rijen={rijen} basis={`${href(periode)}`} deadline={deadline.datum} vandaag={vandaag} />
      </section>
      {uren.overzicht.onbekend.length > 0 ? <TeVerbeteren lijst={uren.overzicht.onbekend} eigen={false} titel="Bij geen PT'er te plaatsen" /> : null}
    </>
  )
}
