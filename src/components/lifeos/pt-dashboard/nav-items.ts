// De indeling van de PT-app-navigatie per rol (gebruikt door PtNav, bewaakt door
// geen-feedback-voor-pt.test.ts en pt-financials/toegang.test.ts). Vier vaste tabs
// per rol plus Meer; een PT'er nooit Coach of Financials.

import { BookOpen, ClipboardCheck, Clock, LayoutDashboard, MessagesSquare, Settings2, Shirt, TrendingUp, UserPlus, Users, Wallet, type LucideIcon } from 'lucide-react'
import type { LinkRol } from '@/lib/lifeos/leads/links'

export interface NavItem {
  pad: string
  label: string
  icoon: LucideIcon
  /** Subpaden die dit item ook actief maken. */
  ook?: string
}

const HOME: NavItem = { pad: '', label: 'Home', icoon: LayoutDashboard }
const TEAM: NavItem = { pad: '', label: 'Team', icoon: LayoutDashboard, ook: '/team' }
const CLUB: NavItem = { pad: '', label: 'Club', icoon: LayoutDashboard, ook: '/team' }
const LEADS: NavItem = { pad: '/lead', label: 'Leads', icoon: UserPlus }
const KLANTEN: NavItem = { pad: '/klanten', label: 'Klanten', icoon: Users }
const COACH: NavItem = { pad: '/coach', label: 'Coach', icoon: MessagesSquare }
const GROEI: NavItem = { pad: '/groeiplan', label: 'Groei', icoon: TrendingUp }
const KENNIS: NavItem = { pad: '/bibliotheek', label: 'Kennis', icoon: BookOpen }
const FINANCIALS: NavItem = { pad: '/financials', label: 'Financials', icoon: Wallet }
const KLEDING: NavItem = { pad: '/kleding', label: 'Kleding', icoon: Shirt }
const UREN: NavItem = { pad: '/uren', label: 'Uren', icoon: Clock }
const CLUBCHECK: NavItem = { pad: '/clubcheck', label: 'Club check', icoon: ClipboardCheck }
const BEHEER: NavItem = { pad: '/beheer', label: 'Beheer', icoon: Settings2, ook: '/kleding' }

/** Per rol: de vier vaste tabs en wat onder Meer staat. */
export const NAV: Record<LinkRol, { vast: readonly NavItem[]; meer: readonly NavItem[] }> = {
  pt: { vast: [HOME, LEADS, KLANTEN, GROEI], meer: [UREN, KENNIS] },
  clubmanager: { vast: [CLUB, LEADS, KLANTEN, GROEI], meer: [KENNIS] },
  eigenaar: { vast: [TEAM, LEADS, KLANTEN, COACH], meer: [UREN, CLUBCHECK, FINANCIALS, GROEI, KLEDING, KENNIS] },
  beheerder: { vast: [TEAM, LEADS, KLANTEN, COACH], meer: [UREN, CLUBCHECK, FINANCIALS, GROEI, BEHEER, KENNIS] },
}

