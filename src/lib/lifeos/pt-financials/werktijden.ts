// ─── PT Financials — vaste werktijden (PUUR) ────────────────────────────────
// Binnen vaste werktijden kost een PT-uur alleen de bonus (het uurloon is er
// toch al). Daarbuiten tellen uurloon en bonus mee. Standaard maandag tot en
// met vrijdag 08:00 tot 17:00; avond en weekend vallen erbuiten. Afwijkende
// tijden per vestiging of per medewerker gaan voor (medewerker het eerst).

/** 0 = maandag ... 6 = zondag. */
export type Weekdag = 0 | 1 | 2 | 3 | 4 | 5 | 6

export interface Blok {
  weekdag: Weekdag
  /** "HH:MM" */
  van: string
  tot: string
}

export interface WerktijdRegels {
  standaard: readonly Blok[]
  perVestiging: Readonly<Record<string, readonly Blok[]>>
  perMedewerker: Readonly<Record<string, readonly Blok[]>>
}

export const STANDAARD_WERKTIJDEN: readonly Blok[] = ([0, 1, 2, 3, 4] as Weekdag[]).map((weekdag) => ({ weekdag, van: '08:00', tot: '17:00' }))

export const LEGE_REGELS: WerktijdRegels = { standaard: STANDAARD_WERKTIJDEN, perVestiging: {}, perMedewerker: {} }

const TIJD = /^([01]\d|2[0-3]):[0-5]\d$/

export function weekdagVan(dag: string): Weekdag {
  return ((new Date(`${dag}T12:00:00Z`).getUTCDay() + 6) % 7) as Weekdag
}

/** De blokken die gelden: medewerker, anders vestiging, anders standaard. */
export function geldendeBlokken(r: WerktijdRegels, persoonId: string | null, vestiging: string | null): readonly Blok[] {
  if (persoonId && r.perMedewerker[persoonId]) return r.perMedewerker[persoonId]
  if (vestiging && r.perVestiging[vestiging]) return r.perVestiging[vestiging]
  return r.standaard
}

function minuten(t: string): number {
  const [u, m] = t.split(':').map(Number)
  return u * 60 + m
}

/**
 * Hoeveel minuten van een sessie (start "HH:MM", duur in minuten) binnen de
 * vaste werktijden vallen. Een sessie die over de grens loopt, telt naar rato.
 */
export function minutenBinnen(blokken: readonly Blok[], dag: string, start: string, duur: number): number {
  if (!TIJD.test(start) || duur <= 0) return 0
  const wd = weekdagVan(dag)
  const s = minuten(start)
  const e = s + duur
  let binnen = 0
  for (const b of blokken) {
    if (b.weekdag !== wd) continue
    const bv = minuten(b.van)
    const bt = minuten(b.tot)
    binnen += Math.max(0, Math.min(e, bt) - Math.max(s, bv))
  }
  return Math.min(binnen, duur)
}

export function leesBlokken(ruw: unknown): Blok[] | null {
  if (!Array.isArray(ruw)) return null
  const uit: Blok[] = []
  for (const x of ruw) {
    if (typeof x !== 'object' || x === null) return null
    const o = x as Record<string, unknown>
    const wd = Number(o.weekdag)
    if (!Number.isInteger(wd) || wd < 0 || wd > 6) return null
    if (typeof o.van !== 'string' || typeof o.tot !== 'string' || !TIJD.test(o.van) || !TIJD.test(o.tot) || o.van >= o.tot) return null
    uit.push({ weekdag: wd as Weekdag, van: o.van, tot: o.tot })
  }
  return uit
}
