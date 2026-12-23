// POST /api/pt/[code]/financials/instellingen — de grenzen van de waarschuwingen.
// Body: { margeMinBp, personeelMaxBp, omzetDalingBp, kostenStijgingBp } (basispunten).

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord } from '@/lib/lifeos/leads/toegang'
import { leesWaarschuwingRegels } from '@/lib/lifeos/pt-financials/dashboard'
import { slaWaarschuwingenOp } from '@/lib/lifeos/pt-financials/instellingen-opslag'
import { finApi } from '@/lib/lifeos/pt-financials/toegang'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code } = await ctx.params
  const t = await finApi(req, code)
  if (t instanceof NextResponse) return t
  const uit = await slaWaarschuwingenOp(t.admin, t.link, leesWaarschuwingRegels(await req.json().catch(() => null)))
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return new NextResponse(null, { status: 204, headers: GEEN_CACHE })
}
