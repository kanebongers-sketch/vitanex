import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { geeftUrenDoor } from '@/lib/lifeos/leads/links'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { dagKort } from '@/lib/lifeos/pt-dashboard/datum'
import { ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'
import { haalBevestigingen } from '@/lib/lifeos/pt-uren/bevestigingen-opslag'
import { haalDeadline } from '@/lib/lifeos/pt-uren/deadline-opslag'
import { haalDienst } from '@/lib/lifeos/pt-uren/dienst-opslag'
import { laadEigenUren } from '@/lib/lifeos/pt-uren/laden'
import { doorTeGeven, leesPeriode, magDoorgeven, urenTekst } from '@/lib/lifeos/pt-uren/uren'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { param } from '@/components/lifeos/pt-eigenaar/FilterRij'
import { UrenDoorgeven } from '@/components/lifeos/pt-uren/UrenDoorgeven'

// /<naam>/uren/doorgeven — de PT'er geeft de uren van een periode door: per
// PT-afspraak uit de agenda binnen of buiten dienst, met de totalen, zoals het
// urenoverzicht uit de mail van Kane (opdracht 26-12-2026). Alleen de PT'er zelf;
// iedereen anders krijgt een 404. Geen bedragen.

export const metadata: Metadata = { title: 'Uren doorgeven · Fit Factory PT' }

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function UrenDoorgevenPagina({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const s = await ptSessie(pt)
  if (!s?.ingelogd) return null
  if (!geeftUrenDoor(s.link.rol)) notFound()

  const vandaag = dagSleutelNl(new Date())
  const periode = leesPeriode(param(zoek, 'periode'), vandaag)
  const terug = `/${s.link.code}/uren?periode=${periode.van}`
  const kop = (
    <>
      <Link href={terug} className="ptd-link ffdos-terug"><ChevronLeft size={16} aria-hidden /> Mijn uren</Link>
      <FfHero beeld="stretch" boventitel="Fit Factory PT · uren" titel="Uren doorgeven">
        <p className="ff-hero-sub">{dagKort(periode.van)} t/m {dagKort(periode.tot)}. Kies per afspraak binnen of buiten dienst en geef je uren door. Je hoeft geen urenoverzicht meer te mailen.</p>
      </FfHero>
    </>
  )

  const [eigen, keuzes, bevestigingen, deadline] = await Promise.all([
    laadEigenUren(s.admin, s.link.userId, s.link.persoonId, periode),
    haalDienst(s.admin, s.link.userId, s.link.persoonId, periode.van),
    haalBevestigingen(s.admin, s.link.userId, periode.van),
    haalDeadline(s.admin, s.link.userId, periode),
  ])
  if (eigen.staat === 'niet_in_team') return <>{kop}<Foutmelding bericht="Je staat (nog) niet in het PT-team." /></>
  if (eigen.staat !== 'ok' || !keuzes) return <>{kop}<Foutmelding bericht="De PT-agenda is nu niet te lezen. Probeer het later opnieuw." /></>

  const afspraken = doorTeGeven(eigen.uren)
  const bevestiging = bevestigingen?.get(s.link.persoonId) ?? null
  const tellenNiet = eigen.uren.teVerbeteren.length
  return (
    <>
      {kop}
      {bevestiging ? (
        <p className="ptd-tekst">
          Doorgegeven op {dagKort(bevestiging.bevestigdOp.slice(0, 10))}: {urenTekst(bevestiging.ptMinuten)}
          {bevestiging.binnenMinuten !== null && bevestiging.buitenMinuten !== null ? ` (binnen ${urenTekst(bevestiging.binnenMinuten)}, buiten ${urenTekst(bevestiging.buitenMinuten)})` : ''}.
        </p>
      ) : null}
      {tellenNiet > 0 ? (
        <p className="ptd-tekst ptd-zacht">
          {tellenNiet} {tellenNiet === 1 ? 'afspraak telt' : 'afspraken tellen'} nog niet mee. <Link className="ptd-link" href={terug}>Bekijk wat er aan de titel moet veranderen</Link>.
        </p>
      ) : null}
      <UrenDoorgeven
        code={s.link.code}
        periode={periode.van}
        afspraken={afspraken}
        ptMinuten={eigen.uren.ptMinuten}
        beginKeuzes={Object.fromEntries(keuzes)}
        magDoorgeven={magDoorgeven(deadline.datum, vandaag)}
        deadlineTekst={dagKort(deadline.datum)}
        teLaat={vandaag > deadline.datum}
        alDoorgegeven={bevestiging !== null}
      />
    </>
  )
}
