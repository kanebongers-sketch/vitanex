// POST /api/pt/[code]/financials/categorieen — kostencategorie toevoegen of aanpassen.
// Body: { id?, naam, teltIn: 'operationeel'|'netto'|'uitsluiten', actief }
// DELETE ?id= — verwijderen (alleen als niets hem gebruikt; anders deactiveren).

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid } from '@/lib/lifeos/leads/toegang'
import { leesCategorie, slaCategorieOp, verwijderCategorie } from '@/lib/lifeos/pt-financials/instellingen-opslag'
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
  const id = typeof body?.id === 'string' ? (isUuid(body.id) ? body.id : undefined) : null
  if (id === undefined) return foutAntwoord('Deze categorie bestaat niet.', 404)
  const c = leesCategorie(body)
  if (!c.ok) return foutAntwoord(c.fout, 400)
  const uit = await slaCategorieOp(t.admin, t.link, id, c.waarde)
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return new NextResponse(null, { status: 204, headers: GEEN_CACHE })
}

export async function DELETE(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code } = await ctx.params
  const t = await finApi(req, code)
  if (t instanceof NextResponse) return t
  const id = req.nextUrl.searchParams.get('id')
  if (!id || !isUuid(id)) return foutAntwoord('Deze categorie bestaat niet.', 404)
  const uit = await verwijderCategorie(t.admin, t.link, id)
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return new NextResponse(null, { status: 204, headers: GEEN_CACHE })
}
