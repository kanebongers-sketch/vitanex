// POST /api/pt/[code]/klanten/[id]/sessies — een sessie vastleggen: gegeven,
// op tijd afgezegd, binnen 24 uur afgezegd of no-show. Achter de pincode;
// alleen klanten van die PT'er (of, voor de beheerder, van het hele team).

import { NextResponse, type NextRequest } from 'next/server'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { leesSessieInvoer } from '@/lib/lifeos/pt-dashboard/sessies'
import { voegSessieToe } from '@/lib/lifeos/pt-dashboard/sessies-opslag'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid, klantToegang } from '@/lib/lifeos/leads/toegang'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string; id: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code, id } = await ctx.params
  if (!isUuid(id)) return foutAntwoord('Klant bestaat niet.', 404)
  const r = await klantToegang(req, code, id)
  if (r instanceof NextResponse) return r
  const invoer = leesSessieInvoer(await req.json().catch(() => null), dagSleutelNl(new Date()))
  if (!invoer.ok) return foutAntwoord(invoer.fout, 400)
  const uit = await voegSessieToe(r.admin, r.link, id, invoer.waarde)
  if (!uit.ok) {
    if (uit.reden === 'niet_gevonden') return foutAntwoord('Klant bestaat niet.', 404)
    if (uit.reden === 'te_veel') return foutAntwoord('Op deze dag staan al 3 sessies voor deze klant.', 409)
    return foutAntwoord('Opslaan mislukt. Probeer het opnieuw.', 502)
  }
  return NextResponse.json(uit.waarde, { status: 201, headers: GEEN_CACHE })
}
