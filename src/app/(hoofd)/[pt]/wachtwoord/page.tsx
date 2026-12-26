import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { WachtwoordWijzigen } from '@/components/lifeos/pt-dashboard/WachtwoordWijzigen'

// /<naam>/wachtwoord — je eigen wachtwoord wijzigen (oude plus nieuwe). Kane
// (beheerder) logt in met zijn hoofdaccount en heeft hier niets: 404.
// Vergeten? Dan reset Kane het in de app. De layout regelt het inloggen.

export const metadata: Metadata = { title: 'Wachtwoord · Fit Factory PT' }

export default async function WachtwoordPagina({ params }: { params: Promise<{ pt: string }> }) {
  const { pt } = await params
  const s = await ptSessie(pt)
  if (!s?.ingelogd) return null
  if (s.link.rol === 'beheerder') notFound()
  return (
    <>
      <FfHero beeld="binnen" boventitel="Account" titel="Wachtwoord" />
      <WachtwoordWijzigen code={s.link.code} />
    </>
  )
}
