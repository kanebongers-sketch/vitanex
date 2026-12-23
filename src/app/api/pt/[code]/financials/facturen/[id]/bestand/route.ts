// GET /api/pt/[code]/financials/facturen/[id]/bestand — het originele bestand
// bekijken via een tijdelijke link (2 minuten). Alleen Kane en de eigenaren.

import { NextResponse, type NextRequest } from 'next/server'
import { foutAntwoord, isUuid } from '@/lib/lifeos/leads/toegang'
import { bestandLink } from '@/lib/lifeos/pt-financials/factuur-opslag'
import { finApi } from '@/lib/lifeos/pt-financials/toegang'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string; id: string }>
}

export async function GET(req: NextRequest, ctx: Context) {
  const { code, id } = await ctx.params
  const t = await finApi(req, code)
  if (t instanceof NextResponse) return t
  if (!isUuid(id)) return foutAntwoord('Niet gevonden.', 404)
  const url = await bestandLink(t.admin, t.link.userId, id)
  if (!url) return foutAntwoord('Er is geen bestand bij deze factuur.', 404)
  return NextResponse.redirect(url, { status: 303, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
}
