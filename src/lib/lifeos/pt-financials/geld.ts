// ─── PT Financials — geld en btw (PUUR) ─────────────────────────────────────
// Alle bedragen zijn hele centen (integers). Nooit floats optellen: afronden
// gebeurt op een plek, per regel, met "half naar boven" (de gewone kassaregel).
// Btw is nooit omzet of winst: een bedrag inclusief btw splitsen we in een
// deel exclusief btw en het btw-deel; die twee tellen altijd op tot het geheel.

export type Cent = number

/** Btw-percentages in basispunten: 21% = 2100. Zo blijft ook 9% of 0% exact. */
export type BtwBp = number

export const BTW_HOOG: BtwBp = 2100
export const BTW_LAAG: BtwBp = 900
export const BTW_NUL: BtwBp = 0
export const BTW_KEUZES: readonly BtwBp[] = [BTW_HOOG, BTW_LAAG, BTW_NUL]

function rond(n: number): number {
  return Math.sign(n) * Math.round(Math.abs(n))
}

/** Splits een bedrag inclusief btw. excl + btw === incl, altijd. */
export function splitsIncl(incl: Cent, btw: BtwBp): { excl: Cent; btw: Cent; incl: Cent } {
  const excl = rond((incl * 10000) / (10000 + btw))
  return { excl, btw: incl - excl, incl }
}

/** Van exclusief naar inclusief. */
export function maakIncl(excl: Cent, btw: BtwBp): { excl: Cent; btw: Cent; incl: Cent } {
  const b = rond((excl * btw) / 10000)
  return { excl, btw: b, incl: excl + b }
}

export function som(bedragen: readonly Cent[]): Cent {
  let t = 0
  for (const b of bedragen) t += b
  return t
}

/** Marge in basispunten van de omzet (2500 = 25%); null als er geen omzet is. */
export function marge(winst: Cent, omzet: Cent): number | null {
  if (omzet <= 0) return null
  return rond((winst * 10000) / omzet)
}

const EURO = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })
const EURO_HEEL = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

export function euro(c: Cent, { heel = false } = {}): string {
  return (heel ? EURO_HEEL : EURO).format(c / 100)
}

export function procent(bp: number | null): string {
  if (bp === null) return '–'
  return `${(bp / 100).toLocaleString('nl-NL', { maximumFractionDigits: 1 })}%`
}

/**
 * Een bedrag zoals het in een Excel of op een factuur staat, naar centen.
 * Begrijpt "1.234,56", "1234.56", "€ 299,00", "-12,50" en getallen uit Excel.
 * Null als het geen bedrag is.
 */
export function leesBedrag(v: unknown): Cent | null {
  if (typeof v === 'number') return Number.isFinite(v) ? rond(v * 100) : null
  if (typeof v !== 'string') return null
  let t = v.replace(/[€\s\u00a0]/g, '').replace(/eur/i, '')
  if (t === '' || !/^-?[\d.,]+$/.test(t)) return null
  const neg = t.startsWith('-')
  if (neg) t = t.slice(1)
  const laatsteKomma = t.lastIndexOf(',')
  const laatstePunt = t.lastIndexOf('.')
  // Het laatste scheidingsteken met 1 of 2 cijfers erna is de decimaal.
  const dec = Math.max(laatsteKomma, laatstePunt)
  let heel = t
  let frac = ''
  if (dec >= 0 && t.length - dec - 1 <= 2 && t.length - dec - 1 >= 1) {
    heel = t.slice(0, dec)
    frac = t.slice(dec + 1)
  }
  heel = heel.replace(/[.,]/g, '')
  if (heel === '' && frac === '') return null
  const cent = Number(heel || '0') * 100 + Number(frac.padEnd(2, '0'))
  if (!Number.isFinite(cent)) return null
  return neg ? -cent : cent
}

/** "21", "21%", 21, 0.21 → basispunten; null als het geen geldig percentage is. */
export function leesBtw(v: unknown): BtwBp | null {
  let n: number
  if (typeof v === 'number') n = v
  else if (typeof v === 'string') n = Number(v.replace('%', '').replace(',', '.').trim())
  else return null
  if (!Number.isFinite(n) || n < 0) return null
  if (n > 0 && n < 1) n = n * 100
  if (n > 100) return null
  return Math.round(n * 100)
}
