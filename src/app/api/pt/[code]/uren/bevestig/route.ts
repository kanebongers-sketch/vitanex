// POST /api/pt/[code]/uren/bevestig — een PT'er bevestigt de eigen PT-uren van een
// voorbije periode (21e t/m 20e). De server telt zelf opnieuw uit de Google-agenda;
// wat de browser stuurt is alleen de periode. Een eigenaar kijkt alleen mee (403).

import { NextResponse, type NextRequest } from 'next/server'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, ingelogdeLink } from '@/lib/lifeos/leads/toegang'
import { haalTrainers } from '@/lib/lifeos/pt-dashboard/team-opslag'
import { bevestigUren } from '@/lib/lifeos/pt-uren/bevestigingen-opslag'
import { laadUren } from '@/lib/lifeos/pt-uren/laden'
import { leesPeriode, magBevestigen } from '@/lib/lifeos/pt-uren/uren'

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
  if (r.link.rol !== 'pt') return foutAntwoord('Alleen de PT\'er zelf bevestigt de eigen uren.', 403)

  const body: unknown = await req.json().catch(() => null)
  const ruw = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).periode : undefined
  const vandaag = dagSleutelNl(new Date())
  const periode = leesPeriode(ruw, vandaag)
  if (ruw !== periode.van) return foutAntwoord('Onbekende periode.', 400)
  if (!magBevestigen(periode, vandaag)) return foutAntwoord(`Bevestigen kan vanaf ${periode.tot.slice(8)}-${periode.tot.slice(5, 7)}.`, 400)

  const trainers = await haalTrainers(r.admin, r.link.userId)
  if (!trainers) return foutAntwoord('Je uren konden niet geladen worden.', 502)
  const uren = await laadUren(r.admin, r.link.userId, trainers, periode)
  if (uren.staat !== 'ok') return foutAntwoord('De agenda kon niet gelezen worden. Probeer het later opnieuw.', 502)
  const eigen = uren.overzicht.perPt.find((p) => p.ptId === r.link.persoonId)
  if (!eigen) return foutAntwoord('Je staat niet in het PT-team.', 404)

  const aantal = eigen.afspraken.filter((a) => a.soort === 'pt').length
  const ok = await bevestigUren(r.admin, r.link.userId, r.link.persoonId, periode.van, eigen.ptMinuten, aantal)
  if (!ok) return foutAntwoord('Opslaan mislukt.', 502)
  return NextResponse.json({ ptMinuten: eigen.ptMinuten, aantal }, { status: 201, headers: GEEN_CACHE })
}
