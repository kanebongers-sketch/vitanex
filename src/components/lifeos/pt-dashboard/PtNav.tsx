'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { KeyRound, LogOut, Menu } from 'lucide-react'
import type { LinkRol } from '@/lib/lifeos/leads/links'
import { NAV, type NavItem as Item } from './nav-items'
import { UitlogKnop } from './UitlogKnop'

// De app-navigatie (besluit Kane 26-12-2026: "zo makkelijk en duidelijk
// mogelijk"). Op de telefoon onderin, in duimbereik: altijd vier vaste tabs plus
// Meer. Vanaf tablet een rij bovenaan met alles naast elkaar en rechts Account.
// Meer/Account heeft de overige onderdelen plus Wachtwoord wijzigen en Uitloggen.
// Rechten: een PT'er ziet nooit Coach (besluit Kane 23-11-2026) en nooit
// Financials; Financials alleen voor Kane en de eigenaren (zietFinancials), Beheer
// alleen voor Kane. De pagina's zelf controleren dat ook op de server.

function isActief(huidig: string, code: string, { pad, ook }: Item): boolean {
  const href = `/${code}${pad}`
  const op = (h: string) => huidig === h || huidig.startsWith(`${h}/`)
  return (pad === '' ? huidig === href : op(href)) || (!!ook && op(`/${code}${ook}`))
}

function Tab({ code, item, actief, className }: { code: string; item: Item; actief: boolean; className?: string }) {
  const Icoon = item.icoon
  return (
    <Link href={`/${code}${item.pad}`} aria-current={actief ? 'page' : undefined} className={className}>
      <Icoon aria-hidden strokeWidth={2} />
      <span>{item.label}</span>
    </Link>
  )
}

export function PtNav({ code, rol = 'pt' }: { code: string; rol?: LinkRol }) {
  const pad = usePathname()
  const meerRef = useRef<HTMLDetailsElement>(null)
  const { vast, meer } = NAV[rol]
  const wachtwoordHref = `/${code}/wachtwoord`
  const inMeer = meer.some((i) => isActief(pad, code, i)) || pad === wachtwoordHref

  // Na een klik naar een andere pagina gaat Meer vanzelf dicht; Escape of ernaast tikken sluit hem ook.
  useEffect(() => {
    if (meerRef.current) meerRef.current.open = false
  }, [pad])
  useEffect(() => {
    const sluit = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && meerRef.current?.open) meerRef.current.open = false
    }
    const buiten = (e: PointerEvent) => {
      const d = meerRef.current
      if (d?.open && e.target instanceof Node && !d.contains(e.target)) d.open = false
    }
    window.addEventListener('keydown', sluit)
    document.addEventListener('pointerdown', buiten)
    return () => {
      window.removeEventListener('keydown', sluit)
      document.removeEventListener('pointerdown', buiten)
    }
  }, [])

  return (
    <nav className="ff-tabs" aria-label="PT-app">
      {vast.map((i) => <Tab key={i.label} code={code} item={i} actief={isActief(pad, code, i)} />)}
      {meer.map((i) => <Tab key={i.label} code={code} item={i} actief={isActief(pad, code, i)} className="ff-tab-breed" />)}
      <details ref={meerRef} className="ff-meer">
        <summary aria-current={inMeer ? 'true' : undefined}>
          <Menu aria-hidden strokeWidth={2} />
          <span className="ff-meer-smal">Meer</span>
          <span className="ff-meer-breed">Account</span>
        </summary>
        <div className="ff-meer-paneel">
          {meer.map((i) => <Tab key={i.label} code={code} item={i} actief={isActief(pad, code, i)} className="ff-tab-smal" />)}
          {/* Kane logt in met zijn hoofdaccount: geen eigen wachtwoord in de PT-app. */}
          {rol !== 'beheerder' ? (
            <Link href={wachtwoordHref} aria-current={pad === wachtwoordHref ? 'page' : undefined}>
              <KeyRound aria-hidden strokeWidth={2} />
              <span>Wachtwoord wijzigen</span>
            </Link>
          ) : null}
          <UitlogKnop code={code} icoon={<LogOut aria-hidden strokeWidth={2} />} />
        </div>
      </details>
    </nav>
  )
}
