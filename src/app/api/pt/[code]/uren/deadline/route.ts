// POST /api/pt/[code]/uren/deadline — Kane stelt de deadline voor het doorgeven
// van de uren van een periode in (besluit 26-12-2026). Body: { periode, deadline }.
// Alleen de beheerder; iedereen anders 403.

import { NextResponse, type NextRequest } from 'next/server'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, ingelogdeLink } from '@/lib/lifeos/leads/toegang'
import { zetDeadline } from '@/lib/lifeos/pt-uren/deadline-opslag'
import { leesDeadline, leesPeriode } from '@/lib/lifeos/pt-uren/uren'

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
  if (r.link.rol !== 'beheerder') return foutAntwoord('De deadline stelt Kane in.', 403)

  const body: unknown = await req.json().catch(() => null)
  const b = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {}
  const periode = leesPeriode(b.periode, dagSleutelNl(new Date()))
  if (b.periode !== periode.van) return foutAntwoord('Onbekende periode.', 400)
  const deadline = leesDeadline(b.deadline, periode)
  if (!deadline) return foutAntwoord('Kies een datum binnen de periode of tot een maand erna.', 400)

  const ok = await zetDeadline(r.admin, r.link.userId, periode.van, deadline)
  if (!ok) return foutAntwoord('Opslaan mislukt.', 502)
  return NextResponse.json({ deadline }, { headers: GEEN_CACHE })
}
