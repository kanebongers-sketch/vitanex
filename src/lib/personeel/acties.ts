// ─── Personeelsapp: alle wijzigingen (SERVER-ONLY) ──────────────────────────
// Een plek voor elke schrijfactie van de personeelsapp (eigen tabellen pa_*,
// migratie 518, los van AI Your Gym). De route /api/personeel/[onderdeel]
// controleert eerst wie het is, `poort.ts` wat die mag; elk onderdeel in de map
// `acties/` heeft de invoer, regels en opslag. Elke query filtert op user_id
// (de eigenaar, LIFEOS_USER_ID).

import { afwezig } from './acties/afwezig'
import { beheer } from './acties/beheer'
import { clubzaken } from './acties/clubzaken'
import { inrichten } from './acties/inrichten'
import type { Antwoord, Context, Handler } from './acties/kern'
import { instellingen } from './acties/instellingen'
import { notities } from './acties/notities'
import { rooster } from './acties/rooster'
import { smartcom } from './acties/smartcom'
import { taken } from './acties/taken'
import { team } from './acties/team'
import { uren } from './acties/uren'
import { alsObject } from './invoer'
import { schrijfLogboek } from './logboek'
import { magActie } from './poort'

export type { Antwoord, Context } from './acties/kern'

export const ACTIES: Record<string, Record<string, Handler>> = { rooster, uren, afwezig, team, taken, smartcom, inrichten, notities, clubzaken, beheer, instellingen }

/** Voer een actie uit; onbekend onderdeel of onbekende actie = null (de route geeft dan een 404). */
export async function voerUit(c: Context, onderdeel: string, body: unknown): Promise<Antwoord | null> {
  const b = alsObject(body)
  const groep = Object.hasOwn(ACTIES, onderdeel) ? ACTIES[onderdeel] : undefined
  const naam = typeof b?.actie === 'string' ? b.actie : ''
  const handler = groep && Object.hasOwn(groep, naam) ? groep[naam] : undefined
  if (!b || !handler) return null
  // Niet toegestaan ziet er hetzelfde uit als niet bestaand.
  if (!(await magActie(c, onderdeel, naam, b))) return null
  const uit = await handler(c, b)
  if (uit.ok) await schrijfLogboek(c, onderdeel, naam, b)
  return uit
}
