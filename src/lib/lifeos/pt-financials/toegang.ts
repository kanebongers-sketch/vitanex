// ─── PT Financials — wie mag erbij (SERVER-ONLY) ────────────────────────────
// Alleen Kane (beheerder) en de eigenaren (`zietFinancials`). Een PT'er of
// clubmanager krijgt overal een 404: hij hoeft niet eens te weten dat de module
// bestaat. Elke pagina gebruikt `finPagina`, elke API-route `finApi`; de
// bewaker `toegang.test.ts` faalt als een bestand dat vergeet.

import { notFound } from 'next/navigation'
import { NextResponse, type NextRequest } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { zietFinancials, type LeadLink } from '@/lib/lifeos/leads/links'
import { foutAntwoord, ingelogdeLink } from '@/lib/lifeos/leads/toegang'
import { ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'

export interface FinToegang {
  admin: SupabaseClient
  link: LeadLink
}

const NIET_GEVONDEN = 'Niet gevonden.'

/** Voor pagina's onder /[pt]/financials. Niet ingelogd: null (de layout toont het inloggen). */
export async function finPagina(code: string): Promise<FinToegang | null> {
  const s = await ptSessie(code)
  if (!s?.ingelogd) return null
  if (!zietFinancials(s.link.rol)) notFound()
  return { admin: s.admin, link: s.link }
}

/** Voor API-routes onder /api/pt/[code]/financials. */
export async function finApi(req: NextRequest, code: string): Promise<FinToegang | NextResponse> {
  const r = await ingelogdeLink(req, code, { eigenaarMag: true })
  if (r instanceof NextResponse) return r
  if (!zietFinancials(r.link.rol)) return foutAntwoord(NIET_GEVONDEN, 404)
  return { admin: r.admin, link: r.link }
}
