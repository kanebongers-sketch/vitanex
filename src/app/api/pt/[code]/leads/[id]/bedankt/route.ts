// POST /api/pt/[code]/leads/[id]/bedankt — de klant die deze lead aanbracht is
// bedankt (de vriend werd klant). Alleen bij een lead die klant is en een aanbrenger heeft.

import { NextResponse, type NextRequest } from 'next/server'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { zetBedankt } from '@/lib/lifeos/leads/opslag'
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
  const uit = await zetBedankt(r.admin, r.link, id, dagSleutelNl(new Date()))
  if (!uit.ok) return uit.reden === 'niet_gevonden' ? foutAntwoord('Lead bestaat niet.', 404) : foutAntwoord('Opslaan mislukt.', 502)
  return new Response(null, { status: 204, headers: GEEN_CACHE })
}
