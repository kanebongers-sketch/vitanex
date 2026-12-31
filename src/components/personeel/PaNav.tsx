'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import {
  BookOpen, CalendarDays, CalendarHeart, CalendarOff, ClipboardList, Clock, Dumbbell, House, ListChecks, MapPin, Menu, NotebookPen, Settings, SlidersHorizontal, Users, type LucideIcon,
} from 'lucide-react'
import type { UitPerClub } from '@/lib/personeel/instellingen'
import type { Laag, Onderdeel } from '@/lib/personeel/lagen'
import { menuLabel, menuTitel, menuVan, type MenuPunt } from '@/lib/personeel/menu'
import { appPad } from '@/lib/personeel/paden'
import type { Vestiging } from '@/lib/personeel/vestigingen'
import { Uitloggen } from './inloggen/Uitloggen'

// De navigatie: op de telefoon onderin, in duimbereik, met de vaste tabs plus
// Meer. Vanaf tablet een rij bovenaan die blijft staan; op een breed scherm
// staat alles naast elkaar en houdt Meer alleen het account over.

const ICOON: Record<Onderdeel, LucideIcon> = {
  rooster: CalendarDays, uren: Clock, taken: ListChecks, lessen: CalendarHeart, notities: NotebookPen, smartcom: BookOpen, pt: Dumbbell,
  afwezig: CalendarOff, clubzaken: ClipboardList, team: Users, vestigingen: MapPin, instellingen: SlidersHorizontal, beheer: Settings,
}

interface Props {
  laag: Laag
  actief: Onderdeel | null
  /** De club voor de links; null = het overzicht. */
  club: Vestiging | null
  /** Met een eigen account ingelogd: dan staat hier ook Uitloggen. */
  account: boolean
  /** Wat de clubs hebben uitgezet. */
  uit?: UitPerClub
}

export function PaNav({ laag, actief, club, account, uit }: Props) {
  const ref = useRef<HTMLDetailsElement>(null)
  const { vast, meer } = menuVan(laag, club, uit)
  const inMeer = meer.some((p) => p === actief)

  const sluit = () => { if (ref.current) ref.current.open = false }

  useEffect(sluit, [actief, club])
  useEffect(() => {
    function toets(e: KeyboardEvent) {
      const d = ref.current
      if (e.key !== 'Escape' || !d?.open) return
      d.open = false
      d.querySelector('summary')?.focus()
    }
    function buiten(e: PointerEvent) {
      const d = ref.current
      if (d?.open && e.target instanceof Node && !d.contains(e.target)) d.open = false
    }
    window.addEventListener('keydown', toets)
    document.addEventListener('pointerdown', buiten)
    return () => {
      window.removeEventListener('keydown', toets)
      document.removeEventListener('pointerdown', buiten)
    }
  }, [])

  function tab(p: MenuPunt, plek: 'vast' | 'breed' | 'paneel') {
    const Icoon = p === null ? House : ICOON[p]
    return (
      <Link key={`${plek}-${p}`} href={appPad(p, club)} className={plek === 'vast' ? undefined : `pa-tab-${plek}`} aria-current={p === actief ? 'page' : undefined} onClick={sluit}>
        <Icoon aria-hidden strokeWidth={2} />
        <span>{plek === 'paneel' ? menuTitel(p) : menuLabel(p)}</span>
      </Link>
    )
  }

  return (
    <nav className="pa-tabs" aria-label="Personeelsapp">
      {vast.map((p) => tab(p, 'vast'))}
      {meer.map((p) => tab(p, 'breed'))}
      {meer.length > 0 || account ? (
        <details ref={ref} className={account ? 'pa-meer' : 'pa-meer pa-meer--smal'}>
          <summary data-actief={inMeer ? '' : undefined}>
            <Menu aria-hidden strokeWidth={2} />
            <span className={meer.length > 0 ? 'pa-meer-kort' : 'pa-meer-weg'}>Meer</span>
            <span className={meer.length > 0 ? 'pa-meer-lang' : undefined}>Account</span>
          </summary>
          <div className="pa-meer-paneel">
            {meer.map((p) => tab(p, 'paneel'))}
            {account ? <Uitloggen /> : null}
          </div>
        </details>
      ) : null}
    </nav>
  )
}
