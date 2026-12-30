import type { Metadata, Viewport } from 'next'
import { notFound, redirect } from 'next/navigation'
import { barlow, inter } from '@/app/fonts/fit-factory'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { FfLogo } from '@/components/lifeos/pt-dashboard/FfLogo'
import { FfMaker } from '@/components/lifeos/pt-dashboard/FfMaker'
import { FIT_FACTORY } from '@/components/marketing/theme'
import { InlogScherm } from '@/components/personeel/inloggen/InlogScherm'
import { PT_FAVICON } from '@/lib/fit-factory/domein'
import { mailKlaar } from '@/lib/personeel/inlog-mail'
import { LIVE, appPad } from '@/lib/personeel/paden'
import { huidigeToegang } from '@/lib/personeel/toegang'

// Inloggen in de personeelsapp: e-mailadres en wachtwoord, of de naam van de
// club op een clubcomputer. Een link uit de mail (#nieuw=...) kiest een nieuw
// wachtwoord. Bestaat pas als de app live staat.

export const metadata: Metadata = {
  title: 'Inloggen · Fit Factory',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  icons: { icon: PT_FAVICON },
}
export const viewport: Viewport = { themeColor: FIT_FACTORY.zwart }

export default async function Inloggen() {
  if (!LIVE) notFound()
  const t = await huidigeToegang()
  // Kane mag het inlogscherm wel zien, om een account van een ander te proberen.
  if (t && !t.kane) redirect(appPad(null, null))
  return (
    <main className={`lifeos-root ff pa-app ${barlow.variable} ${inter.variable}`}>
      <header className="ff-balk"><FfLogo prioriteit /></header>
      <div className="ptd ff-inhoud">
        <FfHero beeld="team" klein boventitel="Meet. Train. Repeat." titel="Personeel">
          <p className="ff-hero-sub">Je rooster, uren, taken en protocollen.</p>
        </FfHero>
        <InlogScherm magMailen={mailKlaar()} naar={appPad(null, null)} />
        <footer className="ff-voet"><span>Personeelsapp Fit Factory</span><FfMaker /></footer>
      </div>
    </main>
  )
}
