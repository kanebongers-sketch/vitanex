// POST /api/pt/[code]/leads/[id]/kennismaking — de gratis kennismaking afvinken.
// Body { uitkomst: 'geweest' | 'niet_gekomen' }. Niet gekomen: morgen weer opvolgen.
// Komt in het logboek. Alleen leads met een geplande kennismaking.

import { NextResponse, type NextRequest } from 'next/server'
import { dagSleutelNl, isKennismakingUitkomst } from '@/lib/lifeos/leads/leads'
import { zetKennismaking } from '@/lib/lifeos/leads/opslag'
import { plusDagen } from '@/lib/lifeos/pt-dashboard/abonnementen'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid, leadToegang } from '@/lib/lifeos/leads/toegang'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string; id: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code, id } = await ctx.params
  if (!isUuid(id)) return foutAntwoord('Lead bestaat niet.', 404)
  const r = await leadToegang(req, code, id)
  if (r instanceof NextResponse) return r
  const uitkomst = ((await req.json().catch(() => null)) as Record<string, unknown> | null)?.uitkomst
  if (!isKennismakingUitkomst(uitkomst)) return foutAntwoord('Kies geweest of niet gekomen.', 400)
  const vandaag = dagSleutelNl(new Date())
  const uit = await zetKennismaking(r.admin, r.link, id, uitkomst, vandaag, r.link.naam, plusDagen(vandaag, 1))
  if (!uit.ok) return uit.reden === 'niet_gevonden' ? foutAntwoord('Lead bestaat niet.', 404) : foutAntwoord('Opslaan mislukt.', 502)
  return NextResponse.json(uit.waarde, { headers: GEEN_CACHE })
}
