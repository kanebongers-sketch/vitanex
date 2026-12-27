import type { KennisCategorie } from './kennis'

// Welke foto bij welk document hoort: dezelfde in de app (DocBeeld) en op de
// omslag van de pdf. Beelden uit de eigen fotoshoot (10-11-2026), in
// public/fitfactory; coaching niet, daar valt in de brede uitsnede een hoofd weg.

export type KennisBeeld = 'stretch' | 'ingang' | 'binnen' | 'highfive' | 'touwen' | 'loopband'

const PER_SLUG: Record<string, KennisBeeld> = {
  'pt-protocol': 'ingang',
  intake: 'stretch',
  'abonnementen-intern': 'binnen',
  'handleiding-personal-trainers': 'loopband',
  'pt-academy-dag-1': 'highfive',
  'pt-academy-dag-2': 'touwen',
  'pt-academy-dag-3': 'loopband',
  'abonnementen-klant': 'highfive',
  'fit-guide': 'touwen',
  'fit-guide-en': 'touwen',
}

const PER_CATEGORIE: Record<KennisCategorie, KennisBeeld> = {
  protocollen: 'ingang',
  klant: 'touwen',
  academy: 'highfive',
  handleiding: 'loopband',
  overig: 'binnen',
}

export function beeldVan(slug: string, categorie: KennisCategorie): KennisBeeld {
  return PER_SLUG[slug] ?? PER_CATEGORIE[categorie]
}
