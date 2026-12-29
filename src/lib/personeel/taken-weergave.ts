// ─── Personeelsapp: taken, teksten voor op het scherm (PUUR) ────────────────
// Datums zijn kalenderdagen; formatteren in UTC zodat de dag nooit verschuift.
// Tijden van vinkjes in Nederlandse tijd.

import { plusDagen } from './tijd'

const KORT = new Intl.DateTimeFormat('nl-NL', { weekday: 'short', timeZone: 'UTC' })
const LANG = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const DAG_MAAND = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const KLOK = new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' })

const alsDatum = (d: string) => new Date(`${d}T12:00:00Z`)

/** "ma", "di", ... */
export function dagKort(datum: string): string {
  return KORT.format(alsDatum(datum)).replace('.', '')
}

/** "dinsdag 29 december". */
export function dagLang(datum: string): string {
  return LANG.format(alsDatum(datum))
}

/** "28 december tot en met 3 januari". */
export function weekLabel(maandag: string): string {
  return `${DAG_MAAND.format(alsDatum(maandag))} tot en met ${DAG_MAAND.format(alsDatum(plusDagen(maandag, 6)))}`
}

/** "09:05" uit een tijdstip; onleesbaar = "". */
export function klok(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : KLOK.format(d)
}
