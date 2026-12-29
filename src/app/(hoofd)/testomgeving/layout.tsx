import Link from 'next/link'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { FfLogo } from '@/components/lifeos/pt-dashboard/FfLogo'
import { FfMaker } from '@/components/lifeos/pt-dashboard/FfMaker'
import { FIT_FACTORY } from '@/components/marketing/theme'
import { PT_FAVICON } from '@/lib/fit-factory/domein'
import { barlow, inter } from '@/app/fonts/fit-factory'

// fitfactorypt.nl/testomgeving: de personeelsapp van Fit Factory in opbouw
// (opdracht Kane 29-12-2026). Rooster, uren, taken en poetsrooster, Smartcom
// (protocollen), PT en leads voor 8 vestigingen en vier lagen. Tot de livegang
// alleen voor Kane (beheerder-sessie van de PT-app); iedereen anders een 404.

export const metadata: Metadata = {
  title: { default: 'Testomgeving · Fit Factory', template: '%s · Testomgeving' },
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  icons: { icon: PT_FAVICON },
}

export const viewport: Viewport = { themeColor: FIT_FACTORY.zwart }

export default async function TestLayout({ children }: { children: ReactNode }) {
  const t = await eisTestToegang()
  return (
    <main className={`lifeos-root ff ${barlow.variable} ${inter.variable}`}>
      <header className="ff-balk">
        <FfLogo prioriteit />
        <div className="ff-balk-rechts">
          <span className="ff-wie">{t.naam}</span>
          <Link href={`/${t.ptCode}`} prefetch={false} className="ff-lifeos">PT-app</Link>
        </div>
      </header>
      <div className="ptd ff-inhoud">
        {children}
        <footer className="ff-voet">
          <span>Personeelsapp Fit Factory, testomgeving. Alleen zichtbaar voor Kane.</span>
          <FfMaker />
        </footer>
      </div>
    </main>
  )
}
