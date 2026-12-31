// ─── Personeelsapp: taken, teksten voor op het scherm (PUUR) ────────────────
// Datums zijn kalenderdagen; formatteren in UTC zodat de dag nooit verschuift.
// Tijden van vinkjes in Nederlandse tijd.

import type { Taak } from './taken'
import { nlDelen, plusDagen } from './tijd'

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

/** Een tijdstip uit de database als "di 29 december 09:05", in Nederlandse tijd; onleesbaar = "". */
export function opMoment(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const { datum } = nlDelen(d)
  return `${dagKort(datum)} ${DAG_MAAND.format(alsDatum(datum))} ${KLOK.format(d)}`
}

const DAG = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'] as const

/** Wanneer een taak moet: "elke dag", "ma, wo, vr", "minimaal 3x per week" of "indien nodig". */
export function wanneerTekst(t: Pick<Taak, 'dagen' | 'minPerWeek' | 'indienNodig'>): string {
  if (t.indienNodig) return 'indien nodig'
  if (t.minPerWeek !== null) return `minimaal ${t.minPerWeek}x per week`
  return t.dagen.length === 7 ? 'elke dag' : t.dagen.map((d) => DAG[d - 1]).join(', ')
}

/** De dagen van de verdeling, kort: "ma, do". */
export function dagenKort(dagen: readonly number[]): string {
  return dagen.map((d) => DAG[d - 1]).join(', ')
}

/** "09:05" uit een tijdstip; onleesbaar = "". */
export function klok(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : KLOK.format(d)
}
