// ─── Personeelsapp: de beheerder-sessie vernieuwen op de 404 (puur) ─────────

import { appPad } from './paden'

const BASIS = appPad(null, null)
const WACHT_MS = 60_000

/** Alleen op de personeelsapp, en hooguit een keer per minuut (tegen eindeloos herladen). */
export function magOpnieuw(pad: string | null, laatst: string | null, nu: number): boolean {
  if (pad !== BASIS && !pad?.startsWith(`${BASIS}/`)) return false
  const t = Number(laatst)
  return !laatst || !Number.isFinite(t) || nu - t > WACHT_MS
}
