// ─── PT Financials — kostenposten (PUUR) ────────────────────────────────────
// Goedgekeurde facturen en terugkerende kosten worden kostenposten voor
// `bereken`. Terugkerende kosten staan maar een keer in de database en worden
// per maand (of per jaar) uitgerold; een maand waarin al een goedgekeurde
// factuur aan die post hangt, telt de factuur en niet nog eens de post. Zo
// wordt niets dubbel verwerkt.

import type { Cent } from './geld'
import { maandenIn } from './periode'
import type { KostenSoort, Kostenpost, TeltIn } from './resultaat'

export interface CategorieRij {
  id: string
  naam: string
  teltIn: TeltIn
  standaard: boolean
  actief: boolean
}

export const STANDAARD_CATEGORIEEN: readonly { naam: string; teltIn: TeltIn }[] = [
  { naam: 'Marketing', teltIn: 'operationeel' },
  { naam: 'Software', teltIn: 'netto' },
  { naam: 'Abonnementen', teltIn: 'netto' },
  { naam: 'Apparatuur', teltIn: 'operationeel' },
  { naam: 'Materialen', teltIn: 'operationeel' },
  { naam: 'Opleidingen', teltIn: 'operationeel' },
  { naam: 'Externe inhuur', teltIn: 'operationeel' },
  { naam: 'Administratie', teltIn: 'netto' },
  { naam: 'Personeelskosten', teltIn: 'operationeel' },
  { naam: 'Evenementen', teltIn: 'netto' },
  { naam: 'Algemene bedrijfskosten', teltIn: 'netto' },
  { naam: 'Overige kosten', teltIn: 'netto' },
]

export const TELT_IN_LABEL: Record<TeltIn, string> = {
  operationeel: 'Operationeel resultaat',
  netto: 'Alleen nettowinst',
  uitsluiten: 'Niet meetellen',
}

export const SOORT_LABEL: Record<KostenSoort, string> = {
  algemeen: 'Algemene kosten',
  vestiging: 'Vestigingsgebonden',
  personeel: 'Personeelskosten',
}

export interface FactuurPost {
  id: string
  factuurdatum: string
  excl: Cent
  btw: Cent
  btwAftrekbaar: boolean
  soort: KostenSoort
  vestiging: string | null
  categorieId: string | null
  terugkerendId: string | null
}

export interface TerugkerendPost {
  id: string
  excl: Cent
  btw: Cent
  btwAftrekbaar: boolean
  soort: KostenSoort
  vestiging: string | null
  categorieId: string | null
  frequentie: 'maand' | 'jaar'
  start: string
  eind: string | null
  actief: boolean
}

function teltIn(categorieen: ReadonlyMap<string, CategorieRij>, id: string | null): TeltIn {
  return (id && categorieen.get(id)?.teltIn) || 'netto'
}

export function factuurPosten(facturen: readonly FactuurPost[], categorieen: ReadonlyMap<string, CategorieRij>): Kostenpost[] {
  return facturen.map((f) => ({
    id: `f-${f.id}`, datum: f.factuurdatum, excl: f.excl, btw: f.btw, btwAftrekbaar: f.btwAftrekbaar,
    soort: f.soort, vestiging: f.vestiging, categorieId: f.categorieId, teltIn: teltIn(categorieen, f.categorieId),
  }))
}

/** De terugkerende posten in een periode, behalve de maanden waarin er al een gekoppelde factuur is. */
export function terugkerendePosten(
  posten: readonly TerugkerendPost[],
  facturen: readonly Pick<FactuurPost, 'terugkerendId' | 'factuurdatum'>[],
  categorieen: ReadonlyMap<string, CategorieRij>,
  periode: { van: string; tot: string },
): Kostenpost[] {
  const metFactuur = new Set(facturen.filter((f) => f.terugkerendId).map((f) => `${f.terugkerendId}|${f.factuurdatum.slice(0, 7)}`))
  const uit: Kostenpost[] = []
  for (const p of posten) {
    if (!p.actief) continue
    for (const maand of maandenIn(periode)) {
      const datum = `${maand}-01`
      if (`${maand}-31` < p.start || (p.eind && datum > p.eind)) continue
      if (p.frequentie === 'jaar' && maand.slice(5) !== p.start.slice(5, 7)) continue
      if (metFactuur.has(`${p.id}|${maand}`)) continue
      // Valt de eerste dag buiten de periode (eigen periode midden in de maand)? Dan telt hij in de maand van de periode.
      const dag = datum < periode.van ? periode.van : datum
      if (dag > periode.tot) continue
      uit.push({
        id: `t-${p.id}-${maand}`, datum: dag, excl: p.excl, btw: p.btw, btwAftrekbaar: p.btwAftrekbaar,
        soort: p.soort, vestiging: p.vestiging, categorieId: p.categorieId, teltIn: teltIn(categorieen, p.categorieId),
      })
    }
  }
  return uit
}
