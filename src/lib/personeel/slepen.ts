// ─── Personeelsapp: slepen in de weekagenda (PUUR) ──────────────────────────
// Zoals in Google Agenda (opdracht Kane 31-12-2026): een dienst verplaatsen,
// langer of korter trekken, of in een lege plek een nieuwe dienst trekken.
// Alles in minuten vanaf middernacht, per kwartier.

export const KWARTIER = 15
/** Een dienst duurt hooguit 14 uur (zelfde grens als `leesDienst`). */
const MAX_DUUR = 14 * 60
/** 24:00 bestaat niet als tijd; later dan 23:45 trekken kan dus niet. */
const LAATST = 23 * 60 + 45

export interface Vak { dag: string; begin: number; eind: number }
export type SleepSoort = 'verplaats' | 'rek' | 'nieuw'

export interface Greep {
  soort: SleepSoort
  /** Hoe het was; bij een nieuwe dienst alleen de dag. */
  van: Vak
  /** Waar de muis begon, in minuten. */
  start: number
}

const klem = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
const rond = (n: number) => Math.round(n / KWARTIER) * KWARTIER

/** Het vak bij de plek van de muis; `bereik` zijn de uren die op het scherm staan. */
export function sleepNaar(g: Greep, muis: { dag: string; minuut: number }, bereik: { van: number; tot: number }): Vak {
  const vroegst = bereik.van * 60
  const laatst = Math.min(bereik.tot * 60, LAATST)
  if (g.soort === 'verplaats') {
    const duur = g.van.eind - g.van.begin
    // De verschuiving gaat per kwartier: alleen van dag wisselen verandert de tijd niet.
    const begin = klem(g.van.begin + rond(muis.minuut - g.start), vroegst, Math.max(vroegst, laatst - duur))
    return { dag: muis.dag, begin, eind: begin + duur }
  }
  if (g.soort === 'rek') {
    const { dag, begin } = g.van
    return { dag, begin, eind: klem(rond(muis.minuut), begin + KWARTIER, Math.min(laatst, begin + MAX_DUUR)) }
  }
  // Nieuw: omhoog trekken kan ook.
  const vast = klem(Math.floor(g.start / KWARTIER) * KWARTIER, vroegst, laatst - KWARTIER)
  const muisOp = klem(rond(muis.minuut), vroegst, laatst)
  return muisOp > vast
    ? { dag: g.van.dag, begin: vast, eind: Math.min(muisOp, vast + MAX_DUUR) }
    : { dag: g.van.dag, begin: Math.max(muisOp, vast + KWARTIER - MAX_DUUR), eind: vast + KWARTIER }
}

export function zelfdeVak(a: Vak, b: Vak): boolean {
  return a.dag === b.dag && a.begin === b.begin && a.eind === b.eind
}
