'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookOpen, LayoutDashboard, MessagesSquare, Settings2, Shirt, TrendingUp, UserPlus, Users, Wallet, type LucideIcon } from 'lucide-react'
import type { LinkRol } from '@/lib/lifeos/leads/links'

// De app-navigatie: op de telefoon een tabbalk onderin (duimbereik, zoals een
// echte app), vanaf tablet een rij bovenaan. Actief = aria-current. Een eigenaar
// krijgt dezelfde tabs, maar "Home" heet "Team" (ook actief op /team/<id>); de
// beheerder (Kane) krijgt daarnaast "Beheer". Een clubmanager ziet zijn club:
// geen Coach (coachgesprekken zijn tussen Kane en de PT'er), een PT'er ook niet
// (die ziet niets van de coachgesprekken, besluit Kane 23-11-2026). PT'ers en
// clubmanagers hebben een tab "Groei" (het groeiplan); eigenaren en Kane zitten
// al op zes tabs en komen er via de kaart op hun Team-scherm. PT'ers zien het
// groeiplan sinds 23-12-2026 weer (zie zietGroeiplan).

interface Item {
  pad: string
  label: string
  icoon: LucideIcon
  /** Subpaden die dit item ook actief maken. */
  ook?: string
}

const BASIS: Item[] = [
  { pad: '', label: 'Home', icoon: LayoutDashboard },
  { pad: '/lead', label: 'Leads', icoon: UserPlus },
  { pad: '/klanten', label: 'Klanten', icoon: Users },
  { pad: '/coach', label: 'Coach', icoon: MessagesSquare },
  { pad: '/bibliotheek', label: 'Kennis', icoon: BookOpen },
]
const GROEI: Item = { pad: '/groeiplan', label: 'Groei', icoon: TrendingUp }
// PT'ers zien niets van de coachgesprekken (besluit Kane 23-11-2026): geen tab Coach.
const ITEMS: Item[] = [...BASIS.filter((i) => i.pad !== '/coach').slice(0, 3), GROEI, BASIS[BASIS.length - 1]]

const TEAM_ITEMS: Item[] = BASIS.map((i) => (i.pad === '' ? { ...i, label: 'Team', ook: '/team' } : i))
// Eigenaren: ook Kleding (Kane bereikt die via Beheer; zes tabs is het maximum op een telefoon).
// PT Financials: alleen Kane en de eigenaren (zietFinancials), nooit een PT'er of clubmanager.
const FINANCIALS: Item = { pad: '/financials', label: 'Financials', icoon: Wallet }
const EIGENAAR_ITEMS: Item[] = [...TEAM_ITEMS.slice(0, 4), FINANCIALS, { pad: '/kleding', label: 'Kleding', icoon: Shirt }, ...TEAM_ITEMS.slice(4)]
const BEHEERDER_ITEMS: Item[] = [...TEAM_ITEMS.slice(0, 4), FINANCIALS, { pad: '/beheer', label: 'Beheer', icoon: Settings2, ook: '/kleding' }, ...TEAM_ITEMS.slice(4)]
const CLUBMANAGER_ITEMS: Item[] = [...TEAM_ITEMS.slice(0, 3).map((i) => (i.pad === '' ? { ...i, label: 'Club' } : i)), GROEI, ...TEAM_ITEMS.slice(4)]
const ITEMS_VOOR: Record<LinkRol, Item[]> = { pt: ITEMS, eigenaar: EIGENAAR_ITEMS, beheerder: BEHEERDER_ITEMS, clubmanager: CLUBMANAGER_ITEMS }

export function PtNav({ code, rol = 'pt' }: { code: string; rol?: LinkRol }) {
  const pad = usePathname()
  return (
    <nav className="ff-tabs" aria-label="PT-app">
      {ITEMS_VOOR[rol].map(({ pad: p, label, icoon: Icoon, ook }) => {
        const href = `/${code}${p}`
        const actief =
          (p === '' ? pad === href : pad === href || pad.startsWith(`${href}/`)) || (!!ook && (pad === `/${code}${ook}` || pad.startsWith(`/${code}${ook}/`)))
        return (
          <Link key={href} href={href} aria-current={actief ? 'page' : undefined}>
            <Icoon aria-hidden strokeWidth={2} />
            <span>{label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
