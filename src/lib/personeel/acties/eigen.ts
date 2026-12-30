// ─── Personeelsapp, wijzigen: namens wie (SERVER-ONLY) ──────────────────────
// Wie met een eigen login werkt doet alles onder de eigen naam, wat er ook in
// het verzoek staat. Op een clubcomputer (en in "Bekijk als") kiest iemand zijn
// naam uit de lijst; de poort heeft dan al gekeken of die bij de club hoort.

import type { Sessie } from '../afscherming'
import { isId } from '../invoer'
import { medewerkerBestaat, type Context } from './kern'

/** De medewerker van een echte eigen login, anders null. */
export function eigenMedewerker(s: Sessie): string | null {
  return s.test !== true && s.laag !== 'clubcomputer' && s.id ? s.id : null
}

export async function namens(c: Context, b: Record<string, unknown>): Promise<{ door: string | null; medewerkerId: string | null }> {
  const eigen = eigenMedewerker(c.sessie)
  if (eigen) return { door: c.door, medewerkerId: eigen }
  const medewerkerId = isId(b.medewerkerId) && (await medewerkerBestaat(c, b.medewerkerId)) ? b.medewerkerId : null
  return { door: typeof b.naam === 'string' && b.naam.trim() ? b.naam.trim().slice(0, 60) : null, medewerkerId }
}
