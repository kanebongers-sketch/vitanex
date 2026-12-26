// ─── Fit Factory PT — de lijst "Te doen" op Home (PUUR) ─────────────────────
// Besluit Kane 26-12-2026 ("zo simpel mogelijk voor PT'ers"): alles wat vandaag
// aandacht vraagt in een lijst, elk ding op een plek. Volgorde: leads te laat,
// leads vandaag, klanten die minder komen (stopsignaal), dossiers deze week, verlenggesprekken, referrals en tot slot
// open leads zonder volgende stap. Een klant met een verlenggesprek staat niet
// ook nog als eindevaluatie bij de dossiers (dat is hetzelfde moment).

import type { Lead } from '@/lib/lifeos/leads/leads'
import type { PtKlant } from './abonnementen'
import type { DossierTaak } from './dossier-agenda'
import type { PtTaken } from './pt-taken'
import type { StopSignaal } from './stopsignaal'

/** Hoeveel leads zonder volgende stap er hooguit onderaan staan. */
export const MAX_ZONDER_PLAN = 5

export type TeDoen =
  | { soort: 'lead'; lead: Lead; wanneer: 'te_laat' | 'vandaag' | 'zonder_plan' }
  | { soort: 'stil'; signaal: StopSignaal }
  | { soort: 'dossier'; taak: DossierTaak }
  | { soort: 'verleng'; klant: PtKlant; einde: string }
  | { soort: 'referral'; klant: PtKlant }

export function teDoen(
  taken: Pick<PtTaken, 'leadsTeLaat' | 'leadsVandaag' | 'verlenggesprek' | 'referral'>,
  dossiers: readonly DossierTaak[],
  zonderPlan: readonly Lead[],
  stil: readonly StopSignaal[] = [],
): TeDoen[] {
  const metVerleng = new Set(taken.verlenggesprek.map((v) => v.klant.id))
  return [
    ...taken.leadsTeLaat.map((lead): TeDoen => ({ soort: 'lead', lead, wanneer: 'te_laat' })),
    ...taken.leadsVandaag.map((lead): TeDoen => ({ soort: 'lead', lead, wanneer: 'vandaag' })),
    ...stil.map((signaal): TeDoen => ({ soort: 'stil', signaal })),
    ...dossiers
      .filter((t) => !(metVerleng.has(t.klant.id) && t.moment?.soort === 'eind' && t.signalen.length === 0))
      .map((taak): TeDoen => ({ soort: 'dossier', taak })),
    ...taken.verlenggesprek.map(({ klant, einde }): TeDoen => ({ soort: 'verleng', klant, einde })),
    ...taken.referral.map((klant): TeDoen => ({ soort: 'referral', klant })),
    ...zonderPlan.slice(0, MAX_ZONDER_PLAN).map((lead): TeDoen => ({ soort: 'lead', lead, wanneer: 'zonder_plan' })),
  ]
}

export function teDoenSleutel(t: TeDoen): string {
  if (t.soort === 'lead') return `lead-${t.lead.id}`
  if (t.soort === 'dossier') return `dossier-${t.taak.klant.id}`
  if (t.soort === 'stil') return `stil-${t.signaal.klant.id}`
  return `${t.soort}-${t.klant.id}`
}
