// ─── Fit Factory PT — urenoverzicht laden (SERVER-ONLY) ──────────────────────
// Agenda lezen en tellen in een stap, voor de pagina en de bevestig-API.

import type { SupabaseClient } from '@supabase/supabase-js'
import { haalPtAgenda } from './agenda-ophalen'
import { isClub } from '@/lib/lifeos/pt-dashboard/clubs'
import { haalTrainers } from '@/lib/lifeos/pt-dashboard/team-opslag'
import { urenOverzicht, type AppKlant, type Periode, type Trainer, type UrenOverzicht, type UrenVanPt } from './uren'

export type UrenUitkomst =
  | { staat: 'ok'; overzicht: UrenOverzicht }
  | { staat: 'niet_gekoppeld' | 'geen_agenda' | 'fout' }

/**
 * Alle klanten (naam, club, PT'er) om titels zonder PT'er of locatie te plaatsen.
 * Alleen om te tellen; de namen gaan niet naar de pagina. Lukt het lezen niet, dan
 * telt de app zonder deze hulp (strenger, nooit fout).
 */
async function haalAppKlanten(admin: SupabaseClient, userId: string): Promise<AppKlant[]> {
  const { data, error } = await admin.from('pt_klanten').select('naam, locatie, persoon_id').eq('user_id', userId)
  if (error || !data) return []
  return data
    .filter((k): k is { naam: string; locatie: string | null; persoon_id: string } => typeof k.naam === 'string' && typeof k.persoon_id === 'string')
    .map((k) => ({ naam: k.naam, club: isClub(k.locatie) ? k.locatie : null, ptId: k.persoon_id }))
}

export async function laadUren(admin: SupabaseClient, userId: string, trainers: readonly Trainer[], periode: Periode): Promise<UrenUitkomst> {
  const [agenda, klanten] = await Promise.all([haalPtAgenda(admin, userId, periode), haalAppKlanten(admin, userId)])
  if (agenda.staat !== 'ok') return { staat: agenda.staat }
  return { staat: 'ok', overzicht: urenOverzicht(agenda.regels, trainers, periode, klanten) }
}

export type EigenUren =
  | { staat: 'ok'; uren: UrenVanPt }
  | { staat: 'niet_in_team' | 'niet_gekoppeld' | 'geen_agenda' | 'fout' }

/** De uren van een PT'er zelf, geteld zoals het hele team (zelfde regels, zelfde klanten). */
export async function laadEigenUren(admin: SupabaseClient, userId: string, persoonId: string, periode: Periode): Promise<EigenUren> {
  const trainers = await haalTrainers(admin, userId)
  if (!trainers) return { staat: 'fout' }
  const u = await laadUren(admin, userId, trainers, periode)
  if (u.staat !== 'ok') return { staat: u.staat }
  const eigen = u.overzicht.perPt.find((p) => p.ptId === persoonId)
  return eigen ? { staat: 'ok', uren: eigen } : { staat: 'niet_in_team' }
}
