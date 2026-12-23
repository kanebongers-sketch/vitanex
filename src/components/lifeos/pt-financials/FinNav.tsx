'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

// Het submenu van PT Financials. Alleen zichtbaar voor Kane en de eigenaren:
// de layout van /financials laat niemand anders binnen (finPagina).

const ONDERDELEN: { pad: string; label: string }[] = [
  { pad: '/kwartaal', label: 'Kwartaal invoeren' },
  { pad: '', label: 'Dashboard' },
  { pad: '/vestigingen', label: 'Vestigingen' },
  { pad: '/medewerkers', label: "PT-medewerkers" },
  { pad: '/import', label: 'Sportivity-import' },
  { pad: '/facturen', label: 'Facturen' },
  { pad: '/kosten', label: 'Kostenoverzicht' },
  { pad: '/rapportages', label: 'Rapportages' },
  { pad: '/instellingen', label: 'Instellingen' },
  { pad: '/audit', label: 'Auditlog' },
]

export function FinNav({ code }: { code: string }) {
  const pad = usePathname()
  const basis = `/${code}/financials`
  return (
    <nav className="finx-nav" aria-label="PT Financials">
      {ONDERDELEN.map((o) => {
        const href = `${basis}${o.pad}`
        const actief = o.pad === '' ? pad === basis : pad === href || pad.startsWith(`${href}/`)
        return (
          <Link key={o.pad} href={href} aria-current={actief ? 'page' : undefined}>
            {o.label}
          </Link>
        )
      })}
    </nav>
  )
}
