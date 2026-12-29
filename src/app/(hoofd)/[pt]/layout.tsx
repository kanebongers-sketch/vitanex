import Link from 'next/link'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { headers } from 'next/headers'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'
import { PtNav } from '@/components/lifeos/pt-dashboard/PtNav'
import { PinPoort } from '@/components/lifeos/pt-dashboard/PinPoort'
import { EmailPoort } from '@/components/lifeos/pt-dashboard/EmailPoort'
import { HoofdaccountLogin } from '@/components/lifeos/pt-dashboard/HoofdaccountLogin'
import type { LinkRol } from '@/lib/lifeos/leads/links'
import { clubsLabel } from '@/lib/lifeos/pt-dashboard/clubs'
import { FfLogo } from '@/components/lifeos/pt-dashboard/FfLogo'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { FIT_FACTORY } from '@/components/marketing/theme'
import { manifestPad } from '@/lib/lifeos/pt-dashboard/manifest'
import { barlow, inter } from '@/app/fonts/fit-factory'
import { PAD_HEADER, PT_FAVICON, ptDoorsturen, ptUrl } from '@/lib/fit-factory/domein'
import { FfMaker } from '@/components/lifeos/pt-dashboard/FfMaker'

// fitfactorypt.nl/<naam> — de app van één Fit Factory PT'er (bv. /joey): overzicht,
// leads, klanten, coachgesprek en de kennisbank met de Fit Factory PT-documenten.
// Een eigenaar (rol `eigenaar`, bv. /ruben) krijgt dezelfde app over het hele team,
// alleen lezen — de pagina's kiezen zelf welke weergave. De beheerder (Kane) ziet
// dat ook, plus Beheer, en logt in via zijn hoofdaccount in plaats van een wachtwoord.
// In de huisstijl van Fit Factory Personal Training (zie FIT_FACTORY in theme.ts).
// Vaste pagina's (/login, /lead, …) winnen altijd van dit dynamische segment; een
// onbekende naam geeft een 404. Alles achter het wachtwoord dat de PT'er zelf kiest
// via een maillink (kiezen en vergeten).

interface Props {
  children: ReactNode
  params: Promise<{ pt: string }>
}

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const s = await ptSessie((await params).pt)
  return {
    title: s ? `${s.link.naam} · Fit Factory PT` : 'Fit Factory PT',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
    icons: { icon: PT_FAVICON, apple: '/icons/apple-touch-icon.png' },
    // Op het beginscherm zetten: eigen manifest per PT'er (start op /<naam>).
    ...(s
      ? {
          manifest: manifestPad(s.link.code),
          appleWebApp: { capable: true, title: 'Fit Factory PT', statusBarStyle: 'black' as const },
          other: { 'apple-mobile-web-app-capable': 'yes' },
        }
      : {}),
  }
}

const ROL_LABEL: Record<LinkRol, string> = { pt: 'jouw app', eigenaar: 'eigenaar', beheerder: 'beheerder', clubmanager: 'clubmanager' }

export const viewport: Viewport = { themeColor: FIT_FACTORY.zwart }

export default async function PtLayout({ children, params }: Props) {
  const { pt } = await params
  // /fitfactorypt, /FITFACTORYPT, … → de echte ingang (pagina-routes zijn wél hoofdlettergevoelig).
  if (pt.toLowerCase() === 'fitfactorypt') redirect('/FitFactoryPT')
  const s = await ptSessie(pt)
  if (!s) notFound()

  // Oude link (mentaforce.nl/<naam>/…)? Met de schakelaar aan door naar het eigen
  // domein, met pad en query — de proxy gaf het volledige pad mee in een header.
  const h = await headers()
  if (ptDoorsturen(h.get('x-forwarded-host') ?? h.get('host'), process.env.FIT_FACTORY_DOMEIN_ACTIEF === '1')) {
    permanentRedirect(ptUrl(h.get(PAD_HEADER) ?? `/${pt}`))
  }

  return (
    <main className={`lifeos-root ff ${barlow.variable} ${inter.variable}`}>
      <header className="ff-balk">
        <FfLogo prioriteit />
        <div className="ff-balk-rechts">
          <span className="ff-wie">{s.link.naam}</span>
          {/* Alleen voor Kane (beheerder, ingelogd): de verborgen ingangen naar de clubsoftware en LifeOS. */}
          {s.ingelogd && s.link.rol === 'beheerder' ? (
            <>
              <Link href="/clubkane" prefetch={false} className="ff-lifeos">Club</Link>
              <Link href="/lifeoskane" prefetch={false} className="ff-lifeos">LifeOS</Link>
            </>
          ) : null}
        </div>
      </header>
      {s.ingelogd ? <PtNav code={s.link.code} rol={s.link.rol} /> : null}
      <div className="ptd ff-inhoud">
        {s.ingelogd && s.link.rol !== 'beheerder' && !s.link.email ? (
          // Eerst het eigen e-mailadres (eenmalig), voor wachtwoord vergeten.
          <EmailPoort code={s.link.code} />
        ) : s.ingelogd ? (
          children
        ) : (
          <>
            <FfHero
              beeld="binnen"
              boventitel={`Personal Training · ${ROL_LABEL[s.link.rol]}${s.link.clubs.length > 0 ? ` · ${clubsLabel(s.link.clubs)}` : ''}`}
              titel={`Hoi ${s.link.naam}`}
            />
            {s.link.rol === 'beheerder' ? <HoofdaccountLogin /> : <PinPoort code={s.link.code} pinStatus={s.link.pinStatus} heeftEmail={s.link.email !== null} heeftWachtwoord={s.link.wachtwoord} />}
          </>
        )}
        <footer className="ff-voet">
          <span>Fit Factory Personal Training</span>
          <FfMaker />
        </footer>
      </div>
    </main>
  )
}
