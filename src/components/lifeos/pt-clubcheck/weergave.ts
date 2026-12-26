// Kleine weergaveregels voor de club check (PUUR).

/** 7.5 → "7,5"; leeg → "–". */
export const cijferTekst = (n: number | null | undefined) => (n === null || n === undefined ? '–' : n.toLocaleString('nl-NL', { maximumFractionDigits: 1 }))

/** Band voor de kleur van een cel (de waarde staat er altijd als getal bij). */
export function band(n: number | null | undefined): 'hoog' | 'midden' | 'laag' | undefined {
  if (n === null || n === undefined) return undefined
  return n >= 8 ? 'hoog' : n >= 6 ? 'midden' : 'laag'
}

const DATUM = new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
export const datumTekst = (d: string) => DATUM.format(new Date(`${d}T12:00:00Z`))

export function geledenTekst(dagen: number): string {
  if (dagen <= 0) return 'vandaag'
  if (dagen === 1) return 'gisteren'
  return `${dagen} dagen geleden`
}
