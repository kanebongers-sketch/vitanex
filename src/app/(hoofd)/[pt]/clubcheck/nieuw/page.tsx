import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { ClubcheckFormulier } from '@/components/lifeos/pt-clubcheck/ClubcheckFormulier'

// /<beheerder>/clubcheck/nieuw — een club check invullen. Alleen Kane; anderen een 404.

export const metadata: Metadata = { title: 'Nieuwe club check · Fit Factory PT' }

export default async function NieuweClubcheck({ params }: { params: Promise<{ pt: string }> }) {
  const { pt } = await params
  const s = await ptSessie(pt)
  if (!s?.ingelogd) return null
  if (s.link.rol !== 'beheerder') notFound()
  const basis = `/${s.link.code}/clubcheck`

  return (
    <>
      <FfHero beeld="loopband" boventitel="Club check" titel="Nieuw bezoek">
        <p className="ff-hero-sub"><Link className="ptd-link" href={basis}>Terug naar het overzicht</Link></p>
      </FfHero>
      <ClubcheckFormulier basis={basis} vandaag={dagSleutelNl(new Date())} />
    </>
  )
}
