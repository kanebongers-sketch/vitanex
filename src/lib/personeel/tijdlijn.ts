// ─── Personeelsapp: blokken in een dagkolom plaatsen (PUUR) ─────────────────
// Zoals de roosteragenda van Someren (voorbeeld Kane 29-12-2026): elke dienst
// een blok op zijn tijd; blokken die tegelijk lopen staan naast elkaar.

import { tijdNaarMinuten } from '@/lib/club/rooster/tijd'

export interface TijdItem {
  id: string
  begin: string
  eind: string
}

export interface Plek {
  /** Kolom binnen de groep (0 = links). */
  kolom: number
  /** Aantal kolommen in de groep die tegelijk loopt. */
  kolommen: number
}

/**
 * Per item een kolom. Items die (via elkaar) overlappen vormen een groep met
 * hetzelfde aantal kolommen; elk item pakt de eerste vrije kolom.
 */
export function plaats(items: readonly TijdItem[]): Map<string, Plek> {
  const lijst = items
    .map((i) => ({ id: i.id, b: tijdNaarMinuten(i.begin), e: Math.max(tijdNaarMinuten(i.eind), tijdNaarMinuten(i.begin) + 15) }))
    .sort((x, y) => x.b - y.b || y.e - x.e || x.id.localeCompare(y.id))
  const uit = new Map<string, Plek>()
  let groep: { id: string; kolom: number }[] = []
  let eindes: number[] = []
  let groepEind = -1
  const sluit = () => {
    for (const g of groep) uit.set(g.id, { kolom: g.kolom, kolommen: eindes.length })
    groep = []
    eindes = []
  }
  for (const i of lijst) {
    if (i.b >= groepEind) sluit()
    let kolom = eindes.findIndex((e) => e <= i.b)
    if (kolom < 0) {
      kolom = eindes.length
      eindes.push(i.e)
    } else eindes[kolom] = i.e
    groep.push({ id: i.id, kolom })
    groepEind = Math.max(i.b >= groepEind ? i.e : groepEind, i.e)
  }
  sluit()
  return uit
}

/** Het uurbereik van de agenda: minstens 07:00 tot 22:00, ruimer als het rooster dat vraagt. */
export function uurBereik(items: readonly Pick<TijdItem, 'begin' | 'eind'>[]): { van: number; tot: number } {
  let van = 7
  let tot = 22
  for (const i of items) {
    van = Math.min(van, Math.floor(tijdNaarMinuten(i.begin) / 60))
    tot = Math.max(tot, Math.ceil(tijdNaarMinuten(i.eind) / 60))
  }
  return { van, tot: Math.min(24, tot) }
}

/** Positie in procenten van de kolomhoogte. */
export function positie(begin: string, eind: string, bereik: { van: number; tot: number }): { boven: number; hoogte: number } {
  const totaal = (bereik.tot - bereik.van) * 60
  const b = tijdNaarMinuten(begin) - bereik.van * 60
  const e = tijdNaarMinuten(eind) - bereik.van * 60
  const boven = Math.max(0, (b / totaal) * 100)
  return { boven, hoogte: Math.max(1.5, (Math.min(totaal, e) / totaal) * 100 - boven) }
}
