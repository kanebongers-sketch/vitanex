// ─── Fit Factory PT — urenoverzicht laden (SERVER-ONLY) ──────────────────────
// Agenda lezen en tellen in een stap, voor de pagina en de bevestig-API.

import type { SupabaseClient } from '@supabase/supabase-js'
import { haalPtAgenda } from './agenda-ophalen'
import { urenOverzicht, type Periode, type Trainer, type UrenOverzicht } from './uren'

export type UrenUitkomst =
  | { staat: 'ok'; overzicht: UrenOverzicht }
  | { staat: 'niet_gekoppeld' | 'geen_agenda' | 'fout' }

export async function laadUren(admin: SupabaseClient, userId: string, trainers: readonly Trainer[], periode: Periode): Promise<UrenUitkomst> {
  const agenda = await haalPtAgenda(admin, userId, periode)
  if (agenda.staat !== 'ok') return { staat: agenda.staat }
  return { staat: 'ok', overzicht: urenOverzicht(agenda.regels, trainers, periode) }
}
