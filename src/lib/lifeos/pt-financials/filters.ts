// ─── PT Financials — filters uit de adresbalk (PUUR) ────────────────────────
// Elk scherm en elke export leest dezelfde filters, zodat een export altijd
// precies laat zien wat op het scherm staat. Onbekende waarden vallen terug
// op "alles" (nooit een fout of een lege pagina door een oude link).

import { leesPeriode, type Periode } from './periode'

export type BtwWeergave = 'excl' | 'incl'
export type WinstWeergave = 'bruto' | 'operationeel' | 'netto'

export interface FinFilters {
  periode: Periode
  vestiging: string | null
  pt: string | null
  categorie: string | null
  btw: BtwWeergave
  winst: WinstWeergave
}

type Zoek = Record<string, string | string[] | undefined>

function een(z: Zoek, k: string): string | undefined {
  const v = z[k]
  return typeof v === 'string' ? v : Array.isArray(v) ? v[0] : undefined
}

export function leesFilters(z: Zoek, vandaag: string, geldig: { vestigingen: readonly string[]; pts: readonly string[]; categorieen: readonly string[] }): FinFilters {
  const periode = leesPeriode(
    { periode: een(z, 'periode'), jaar: een(z, 'jaar'), maand: een(z, 'maand'), kwartaal: een(z, 'kwartaal'), van: een(z, 'van'), tot: een(z, 'tot') },
    vandaag,
  )
  const kies = (k: string, lijst: readonly string[]) => {
    const v = een(z, k)
    return v && lijst.includes(v) ? v : null
  }
  const winst = een(z, 'winst')
  return {
    periode,
    vestiging: kies('vestiging', geldig.vestigingen),
    pt: kies('pt', geldig.pts),
    categorie: kies('categorie', geldig.categorieen),
    btw: een(z, 'btw') === 'incl' ? 'incl' : 'excl',
    winst: winst === 'bruto' || winst === 'operationeel' ? winst : 'netto',
  }
}

/** Dezelfde filters als zoekstring, voor links tussen schermen en naar de export. */
export function filterZoek(f: FinFilters): string {
  const q = new URLSearchParams()
  const [j, m] = f.periode.van.split('-')
  q.set('periode', f.periode.soort)
  if (f.periode.soort === 'eigen') {
    q.set('van', f.periode.van)
    q.set('tot', f.periode.tot)
  } else {
    q.set('jaar', j)
    if (f.periode.soort === 'maand') q.set('maand', String(Number(m)))
    if (f.periode.soort === 'kwartaal') q.set('kwartaal', String(Math.floor((Number(m) - 1) / 3) + 1))
  }
  if (f.vestiging) q.set('vestiging', f.vestiging)
  if (f.pt) q.set('pt', f.pt)
  if (f.categorie) q.set('categorie', f.categorie)
  if (f.btw === 'incl') q.set('btw', 'incl')
  if (f.winst !== 'netto') q.set('winst', f.winst)
  return q.toString()
}
