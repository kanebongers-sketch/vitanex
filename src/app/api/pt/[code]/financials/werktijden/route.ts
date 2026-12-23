// POST /api/pt/[code]/financials/werktijden — vaste werktijden instellen.
// Body: { scope: 'standaard' | 'vestiging' | 'medewerker', sleutel, blokken: Blok[] | null }
// null = de afwijkende tijden weghalen (dan geldt weer de standaard of de vestiging).

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord } from '@/lib/lifeos/leads/toegang'
import { slaWerktijdenOp } from '@/lib/lifeos/pt-financials/beheer-opslag'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { finApi } from '@/lib/lifeos/pt-financials/toegang'
import { leesBlokken } from '@/lib/lifeos/pt-financials/werktijden'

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
  const scope = body?.scope === 'standaard' || body?.scope === 'vestiging' || body?.scope === 'medewerker' ? body.scope : null
  if (!body || !scope) return foutAntwoord('Kies voor wie de werktijden gelden.', 400)
  const sleutel = typeof body.sleutel === 'string' ? body.sleutel : ''
  if (scope !== 'standaard') {
    const meta = await laadMeta(t.admin, t.link.userId)
    if (!meta) return foutAntwoord('De gegevens konden niet worden gelezen.', 502)
    const geldig = scope === 'vestiging' ? meta.vestigingen.some((v) => v.id === sleutel) : meta.medewerkers.some((m) => m.id === sleutel)
    if (!geldig) return foutAntwoord('Onbekende vestiging of medewerker.', 400)
  }
  const blokken = body.blokken === null ? null : leesBlokken(body.blokken)
  if (body.blokken !== null && !blokken) return foutAntwoord('De werktijden kloppen niet: elke dag een begin voor het einde.', 400)
  const uit = await slaWerktijdenOp(t.admin, t.link, scope, sleutel, blokken)
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return new NextResponse(null, { status: 204, headers: GEEN_CACHE })
}
