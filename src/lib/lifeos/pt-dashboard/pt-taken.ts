// ─── Fit Factory PT — wat er openstaat voor een PT'er (PUUR) ────────────────
// Eén plek die bepaalt wat een PT'er vandaag moet doen. Gebruikt door de lijst
// "Te doen" op Home en door de dagelijkse pushmelding (besluit Kane 23-12-2026:
// "tegen de vergadering moet er een top app staan").
//
//  - leads: te laat of vandaag opvolgen (de regels uit `ptOverzicht`);
//  - dossiers: intake of startmeting ontbreekt (de regels uit `dossierTaken`);
//  - verlenggesprek: de vaste periode van 3 maanden loopt binnen 14 dagen af
//    (eindmeting en gesprek over doorgaan);
//  - referral: lopende klant vanaf week 6, nog nooit om een referral gevraagd.

import type { Lead } from '@/lib/lifeos/leads/leads'
import { eindeVastePeriode, isLopend, plusDagen, type PtKlant } from './abonnementen'
import { isBevrorenOp } from './bevriezen'
import { dossierTaken } from './dossier-agenda'
import type { DossierStand } from './dossier-opslag'
import { ptOverzicht } from './overzicht'
import { trajectWeek } from './traject'

/** Vanaf deze trajectweek stelt de app voor om naar een referral te vragen. */
export const REFERRAL_VANAF_WEEK = 6
/** Zoveel dagen voor het einde van de vaste periode komt het verlenggesprek in beeld. */
export const VERLENG_DAGEN_VOORAF = 14

export interface PtTaken {
  leadsTeLaat: Lead[]
  leadsVandaag: Lead[]
  intake: PtKlant[]
  startmeting: PtKlant[]
  verlenggesprek: { klant: PtKlant; einde: string }[]
  referral: PtKlant[]
}

function opNaam(a: PtKlant, b: PtKlant): number {
  return a.naam.localeCompare(b.naam, 'nl')
}

export function ptTaken(
  leads: readonly Lead[],
  klanten: readonly PtKlant[],
  stand: ReadonlyMap<string, DossierStand>,
  vandaag: string,
): PtTaken {
  const o = ptOverzicht(leads, klanten, vandaag)
  const dossiers = dossierTaken(klanten, stand, vandaag)
  const actief = klanten.filter((k) => isLopend(k, vandaag) && !isBevrorenOp(k, vandaag))
  const grens = plusDagen(vandaag, VERLENG_DAGEN_VOORAF)
  return {
    leadsTeLaat: o.teLaat,
    leadsVandaag: o.vandaag,
    intake: dossiers.filter((t) => t.signalen.includes('intake_ontbreekt')).map((t) => t.klant),
    startmeting: dossiers.filter((t) => t.signalen.includes('nulmeting_ontbreekt')).map((t) => t.klant),
    verlenggesprek: actief
      .filter((k) => k.status === 'actief')
      .map((klant) => ({ klant, einde: eindeVastePeriode(klant.startdatum) }))
      .filter((v) => v.einde >= vandaag && v.einde <= grens)
      .sort((a, b) => a.einde.localeCompare(b.einde) || opNaam(a.klant, b.klant)),
    referral: actief
      .filter((k) => k.referralGevraagdOp === null && trajectWeek(k.startdatum, vandaag) >= REFERRAL_VANAF_WEEK)
      .sort(opNaam),
  }
}

/** Hoeveel er in totaal openstaat. */
export function aantalTaken(t: PtTaken): number {
  return t.leadsTeLaat.length + t.leadsVandaag.length + t.intake.length + t.startmeting.length + t.verlenggesprek.length + t.referral.length
}

function stuk(n: number, een: string, meer: string): string | null {
  return n === 0 ? null : `${n} ${n === 1 ? een : meer}`
}

/**
 * De dagelijkse pushmelding, of null als er niets dringends is. Bewust zonder
 * namen van leads of klanten: een melding staat op het vergrendelscherm.
 * Alleen een referral telt niet als reden om te melden (dat is geen haast).
 */
export function pushMelding(t: PtTaken): { titel: string; tekst: string } | null {
  const leads = t.leadsTeLaat.length + t.leadsVandaag.length
  const delen = [
    stuk(leads, 'lead opvolgen', 'leads opvolgen'),
    stuk(t.startmeting.length, 'startmeting', 'startmetingen'),
    stuk(t.intake.length, 'intake invullen', 'intakes invullen'),
    stuk(t.verlenggesprek.length, 'verlenggesprek', 'verlenggesprekken'),
  ].filter((d): d is string => d !== null)
  if (delen.length === 0) return null
  const referral = t.referral.length > 0 ? ` En ${t.referral.length === 1 ? '1 klant' : `${t.referral.length} klanten`} om een referral vragen.` : ''
  const titel = t.leadsTeLaat.length > 0 ? 'Er staat iets te laat' : 'Je lijst voor vandaag'
  return { titel, tekst: `${delen.join(' · ')}.${referral}` }
}
