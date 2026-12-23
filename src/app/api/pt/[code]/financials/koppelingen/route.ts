// POST /api/pt/[code]/financials/koppelingen — een klant aan een PT'er koppelen
// (of de koppeling corrigeren) vanaf een datum. De oude koppeling blijft in de
// historie. Body: { klantSleutel, persoonId (null = loskoppelen), vanaf }.

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid } from '@/lib/lifeos/leads/toegang'
import { koppel } from '@/lib/lifeos/pt-financials/import-opslag'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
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
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const sleutel = typeof body?.klantSleutel === 'string' && /^(naam|nr):.{1,200}$/.test(body.klantSleutel) ? body.klantSleutel : null
  const persoon = body?.persoonId === null ? null : typeof body?.persoonId === 'string' && isUuid(body.persoonId) ? body.persoonId : undefined
  const vanaf = typeof body?.vanaf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.vanaf) ? body.vanaf : null
  if (!sleutel || persoon === undefined || !vanaf) return foutAntwoord('Kies de klant, de PT\'er en vanaf welke datum.', 400)
  if (persoon) {
    const meta = await laadMeta(t.admin, t.link.userId)
    if (!meta?.medewerkers.some((m) => m.id === persoon)) return foutAntwoord('Deze PT\'er hoort niet bij het team.', 400)
  }
  const uit = await koppel(t.admin, t.link, sleutel, persoon, vanaf)
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return new NextResponse(null, { status: 204, headers: GEEN_CACHE })
}
