import Link from 'next/link'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { eisToegang } from '@/lib/personeel/toegang'
import { LIVE } from '@/lib/personeel/paden'
import { Uitloggen } from '@/components/personeel/inloggen/Uitloggen'
import { FfLogo } from '@/components/lifeos/pt-dashboard/FfLogo'
import { FfMaker } from '@/components/lifeos/pt-dashboard/FfMaker'
import { FIT_FACTORY } from '@/components/marketing/theme'
import { PT_FAVICON } from '@/lib/fit-factory/domein'
import { barlow, inter } from '@/app/fonts/fit-factory'

// De personeelsapp van Fit Factory (adressen: src/lib/personeel/paden.ts)
// (opdracht Kane 29-12-2026). Rooster, uren, taken en poetsrooster, Smartcom
// (protocollen), PT en leads voor 8 vestigingen en vier lagen. Wie
// erin mag staat in src/lib/personeel/toegang.ts.

export const metadata: Metadata = {
  title: { default: 'Fit Factory', template: '%s · Fit Factory' },
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  icons: { icon: PT_FAVICON },
}

export const viewport: Viewport = { themeColor: FIT_FACTORY.zwart }

export default async function TestLayout({ children }: { children: ReactNode }) {
  const t = await eisToegang()
  return (
    <main className={`lifeos-root ff ${barlow.variable} ${inter.variable}`}>
      <header className="ff-balk">
        <FfLogo prioriteit />
        <div className="ff-balk-rechts">
          <span className="ff-wie">{t.naam}</span>
          {t.ptCode ? <Link href={`/${t.ptCode}`} prefetch={false} className="ff-lifeos">PT-app</Link> : null}
          {t.kane ? null : <Uitloggen />}
        </div>
      </header>
      <div className="ptd ff-inhoud">
        {children}
        <footer className="ff-voet">
          <span>Personeelsapp Fit Factory{LIVE ? '' : ', testomgeving. Alleen zichtbaar voor Kane.'}</span>
          <FfMaker />
        </footer>
      </div>
    </main>
  )
}
