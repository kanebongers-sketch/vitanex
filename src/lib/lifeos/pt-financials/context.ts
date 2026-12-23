// ─── PT Financials — alles voor een scherm (SERVER-ONLY) ────────────────────
// Toegang, meta, filters en de invoer voor de gekozen periode plus de twaalf
// maanden ervoor (grafieken) en de vorige periode (waarschuwingen), in een keer.

import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { reeksMaanden } from './dashboard'
import { leesFilters, type FinFilters } from './filters'
import { laadInvoer, laadMeta, type FinMeta } from './opslag'
import { vorigePeriode } from './periode'
import type { Invoer } from './resultaat'
import { finPagina, type FinToegang } from './toegang'

export interface FinContext extends FinToegang {
  meta: FinMeta
  filters: FinFilters
  invoer: Invoer
  reeks: string[]
  vandaag: string
}

export type FinContextUitslag = { staat: 'ok'; ctx: FinContext } | { staat: 'uitgelogd' } | { staat: 'fout' }

export async function finContext(code: string, zoek: Record<string, string | string[] | undefined>): Promise<FinContextUitslag> {
  const t = await finPagina(code)
  if (!t) return { staat: 'uitgelogd' }
  const meta = await laadMeta(t.admin, t.link.userId)
  if (!meta) return { staat: 'fout' }
  const vandaag = dagSleutelNl(new Date())
  const filters = leesFilters(zoek, vandaag, {
    vestigingen: meta.vestigingen.map((v) => v.id),
    pts: meta.medewerkers.map((m) => m.id),
    categorieen: meta.categorieen.map((c) => c.id),
  })
  const reeks = reeksMaanden(filters.periode)
  const vorige = vorigePeriode(filters.periode)
  const van = [filters.periode.van, `${reeks[0]}-01`, vorige.van].sort()[0]
  const invoer = await laadInvoer(t.admin, t.link.userId, meta, { van, tot: filters.periode.tot })
  if (!invoer) return { staat: 'fout' }
  return { staat: 'ok', ctx: { ...t, meta, filters, invoer, reeks, vandaag } }
}
