// ─── Fit Factory PT — de lijst "Te doen" op Home (PUUR) ─────────────────────
// Besluit Kane 26-12-2026 ("zo simpel mogelijk voor PT'ers"): alles wat vandaag
// aandacht vraagt in een lijst, elk ding op een plek. Volgorde: kennismakingen
// (vandaag, of geweest en nog niet afgevinkt), leads te laat, leads vandaag, klanten die minder komen (stopsignaal), dossiers deze week, verlenggesprekken, referrals en tot slot
// open leads zonder volgende stap. Klanten die een vriend aanbrachten die klant
// werd, staan erbij om te bedanken (referral, besluit Kane 26-12-2026). Een klant met een verlenggesprek staat niet
// ook nog als eindevaluatie bij de dossiers (dat is hetzelfde moment).

import { OPEN_STATUSSEN, type Lead } from '@/lib/lifeos/leads/leads'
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
  | { soort: 'kennismaking'; lead: Lead; wanneer: 'vandaag' | 'geweest' }
  | { soort: 'bedank'; lead: Lead; klant: PtKlant }

/** Kennismakingen die vandaag zijn, of al geweest zijn en nog niet afgevinkt. Vroegste eerst. */
export function openKennismakingen(leads: readonly Lead[], vandaag: string): Extract<TeDoen, { soort: 'kennismaking' }>[] {
  return leads
    .filter((l) => OPEN_STATUSSEN.includes(l.status) && l.kennismakingOp && l.kennismakingOp <= vandaag && !l.kennismakingUitkomst)
    .sort((a, b) => `${a.kennismakingOp}${a.kennismakingTijd ?? ''}`.localeCompare(`${b.kennismakingOp}${b.kennismakingTijd ?? ''}`))
    .map((lead) => ({ soort: 'kennismaking', lead, wanneer: lead.kennismakingOp === vandaag ? 'vandaag' : 'geweest' }))
}

/** Aanbrengers om te bedanken: hun vriend werd klant en er is nog niet bedankt. */
export function teBedanken(leads: readonly Lead[], klanten: readonly PtKlant[]): Extract<TeDoen, { soort: 'bedank' }>[] {
  const opId = new Map(klanten.map((k) => [k.id, k]))
  return leads.flatMap((lead) => {
    const klant = lead.verwezenDoor ? opId.get(lead.verwezenDoor) : undefined
    return klant && lead.status === 'klant' && !lead.referralBedanktOp ? [{ soort: 'bedank' as const, lead, klant }] : []
  })
}

export function teDoen(
  taken: Pick<PtTaken, 'leadsTeLaat' | 'leadsVandaag' | 'verlenggesprek' | 'referral'>,
  dossiers: readonly DossierTaak[],
  zonderPlan: readonly Lead[],
  stil: readonly StopSignaal[] = [],
  leads: { kennismaking: readonly Extract<TeDoen, { soort: 'kennismaking' }>[]; bedank: readonly Extract<TeDoen, { soort: 'bedank' }>[] } = { kennismaking: [], bedank: [] },
): TeDoen[] {
  const metVerleng = new Set(taken.verlenggesprek.map((v) => v.klant.id))
  // Een lead met een kennismaking staat een keer in de lijst: bij de kennismaking.
  const bijKennismaking = new Set(leads.kennismaking.map((k) => k.lead.id))
  const los = (l: Lead) => !bijKennismaking.has(l.id)
  // Wie minder komt, vraag je eerst hoe het gaat, niet om een vriend mee te nemen.
  const komtMinder = new Set(stil.map((s) => s.klant.id))
  return [
    ...leads.kennismaking,
    ...taken.leadsTeLaat.filter(los).map((lead): TeDoen => ({ soort: 'lead', lead, wanneer: 'te_laat' })),
    ...taken.leadsVandaag.filter(los).map((lead): TeDoen => ({ soort: 'lead', lead, wanneer: 'vandaag' })),
    ...stil.map((signaal): TeDoen => ({ soort: 'stil', signaal })),
    ...dossiers
      .filter((t) => !(metVerleng.has(t.klant.id) && t.moment?.soort === 'eind' && t.signalen.length === 0))
      .map((taak): TeDoen => ({ soort: 'dossier', taak })),
    ...taken.verlenggesprek.map(({ klant, einde }): TeDoen => ({ soort: 'verleng', klant, einde })),
    ...leads.bedank,
    ...taken.referral.filter((k) => !komtMinder.has(k.id)).map((klant): TeDoen => ({ soort: 'referral', klant })),
    ...zonderPlan.filter(los).slice(0, MAX_ZONDER_PLAN).map((lead): TeDoen => ({ soort: 'lead', lead, wanneer: 'zonder_plan' })),
  ]
}

export function teDoenSleutel(t: TeDoen): string {
  if (t.soort === 'lead') return `lead-${t.lead.id}`
  if (t.soort === 'kennismaking') return `kennismaking-${t.lead.id}`
  if (t.soort === 'bedank') return `bedank-${t.lead.id}`
  if (t.soort === 'dossier') return `dossier-${t.taak.klant.id}`
  if (t.soort === 'stil') return `stil-${t.signaal.klant.id}`
  return `${t.soort}-${t.klant.id}`
}
