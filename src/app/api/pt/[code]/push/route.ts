// POST/DELETE /api/pt/[code]/push — een PT'er zet meldingen op dit toestel aan of uit.
// Alleen de PT'er zelf (rol pt); eigenaren, clubmanagers en de beheerder krijgen
// geen dagelijkse PT-melding. Het abonnement komt van de browser en wordt streng
// gecontroleerd (alleen bekende push-diensten, zie `leesAbonnement`).

import { NextResponse, type NextRequest } from 'next/server'
import { kortToestel, leesAbonnement, leesEndpoint } from '@/lib/club/push/abonnement'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, ingelogdeLink } from '@/lib/lifeos/leads/toegang'
import { bewaarAbonnement, verwijderAbonnement } from '@/lib/lifeos/pt-push/opslag'
import { ptPubliekeSleutel } from '@/lib/lifeos/pt-push/sleutels'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code } = await ctx.params
  const r = await ingelogdeLink(req, code)
  if (r instanceof NextResponse) return r
  if (!ptPubliekeSleutel(process.env)) return foutAntwoord('Meldingen staan nog niet aan.', 503)
  const ab = leesAbonnement(await req.json().catch(() => null))
  if (!ab.ok) return foutAntwoord(ab.fout, 400)
  const gelukt = await bewaarAbonnement(r.admin, { userId: r.link.userId, persoonId: r.link.persoonId }, ab.waarde, kortToestel(req.headers.get('user-agent')))
  if (!gelukt) return foutAntwoord('Meldingen aanzetten is niet gelukt. Probeer het opnieuw.', 502)
  return new NextResponse(null, { status: 204, headers: GEEN_CACHE })
}

export async function DELETE(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code } = await ctx.params
  const r = await ingelogdeLink(req, code)
  if (r instanceof NextResponse) return r
  const endpoint = leesEndpoint(await req.json().catch(() => null))
  const gelukt = await verwijderAbonnement(r.admin, { userId: r.link.userId, persoonId: r.link.persoonId }, endpoint)
  if (!gelukt) return foutAntwoord('Meldingen uitzetten is niet gelukt. Probeer het opnieuw.', 502)
  return new NextResponse(null, { status: 204, headers: GEEN_CACHE })
}
