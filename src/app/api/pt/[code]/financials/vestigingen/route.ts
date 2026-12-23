// POST /api/pt/[code]/financials/vestigingen — een vestiging toevoegen of aanpassen
// (naam, actief, vaste kosten per maand, namen zoals Sportivity ze schrijft).
// Body: { id?: string, naam, actief, vasteKostenMaand (centen), sportivityNamen: string[] }

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid } from '@/lib/lifeos/leads/toegang'
import { leesVestigingInvoer, slaVestigingOp } from '@/lib/lifeos/pt-financials/beheer-opslag'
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
  if (id === undefined) return foutAntwoord('Deze vestiging bestaat niet.', 404)
  const v = leesVestigingInvoer(body)
  if (!v.ok) return foutAntwoord(v.fout, 400)
  const uit = await slaVestigingOp(t.admin, t.link, id, v.waarde)
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return NextResponse.json({ id: uit.id }, { headers: GEEN_CACHE })
}
