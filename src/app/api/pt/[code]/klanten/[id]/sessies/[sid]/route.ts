// DELETE /api/pt/[code]/klanten/[id]/sessies/[sid] — een sessie ongedaan maken.

import { NextResponse, type NextRequest } from 'next/server'
import { verwijderSessie } from '@/lib/lifeos/pt-dashboard/sessies-opslag'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid, klantToegang } from '@/lib/lifeos/leads/toegang'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string; id: string; sid: string }>
}

export async function DELETE(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code, id, sid } = await ctx.params
  if (!isUuid(id) || !isUuid(sid)) return foutAntwoord('Sessie bestaat niet.', 404)
  const r = await klantToegang(req, code, id)
  if (r instanceof NextResponse) return r
  const uit = await verwijderSessie(r.admin, r.link, id, sid)
  if (!uit.ok) return foutAntwoord(uit.reden === 'niet_gevonden' ? 'Sessie bestaat niet.' : 'Verwijderen mislukt. Probeer het opnieuw.', uit.reden === 'niet_gevonden' ? 404 : 502)
  return new NextResponse(null, { status: 204, headers: GEEN_CACHE })
}
