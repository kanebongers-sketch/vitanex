'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { takenDag } from '@/lib/personeel/taken'
import { nlDelen } from '@/lib/personeel/tijd'

// Houdt een pagina bij die de hele dag openstaat (de clubcomputer): opnieuw
// laden zodra iemand terugkomt, elke 5 minuten zolang de pagina in beeld is, en
// meteen als er een nieuwe dag begint. Nooit terwijl iemand in een veld typt.
// Tekst die al in een formulier staat blijft bij het verversen gewoon staan.

const TIK_MS = 20_000
export const VERVERS_MS = 5 * 60_000
/** Terugkomen geeft vaak twee signalen tegelijk (focus en zichtbaar): een keer laden is genoeg. */
export const RUST_MS = 5_000
/** Zo lang na de laatste toets telt een veld nog als "iemand typt". */
export const TYPT_MS = 60_000

/** Beide dagen: de kalenderdag (Vandaag) en de dag van de takenlijst (tot 04:00 de vorige). */
export function dagSleutel(nu: Date): string {
  return `${nlDelen(nu).datum}|${takenDag(nu)}`
}

export interface Stand {
  zichtbaar: boolean
  typt: boolean
  /** Hoe lang geleden de pagina voor het laatst geladen is. */
  sindsMs: number
  nieuweDag: boolean
  /** Komt iemand net terug bij de pagina? */
  terug: boolean
}

export function moetVerversen(s: Stand): boolean {
  if (!s.zichtbaar || s.typt || s.sindsMs < RUST_MS) return false
  return s.terug || s.nieuweDag || s.sindsMs >= VERVERS_MS
}

function inVeld(): boolean {
  const el = document.activeElement
  return el instanceof HTMLElement && (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement)
}

export function Verversen() {
  const router = useRouter()
  useEffect(() => {
    let laatst = Date.now()
    let dag = dagSleutel(new Date())
    let getypt = 0
    const kijk = (terug: boolean) => {
      const nu = new Date()
      const typt = inVeld() && nu.getTime() - getypt < TYPT_MS
      if (!moetVerversen({ zichtbaar: document.visibilityState === 'visible', typt, sindsMs: nu.getTime() - laatst, nieuweDag: dagSleutel(nu) !== dag, terug })) return
      laatst = nu.getTime()
      dag = dagSleutel(nu)
      router.refresh()
    }
    const terug = () => kijk(true)
    const toets = () => { getypt = Date.now() }
    const klok = window.setInterval(() => kijk(false), TIK_MS)
    window.addEventListener('focus', terug)
    document.addEventListener('visibilitychange', terug)
    document.addEventListener('input', toets)
    return () => {
      window.clearInterval(klok)
      window.removeEventListener('focus', terug)
      document.removeEventListener('visibilitychange', terug)
      document.removeEventListener('input', toets)
    }
  }, [router])
  return null
}
