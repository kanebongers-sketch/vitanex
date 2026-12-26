// POST /api/pt/[code]/uren/dienst — een PT'er kiest per PT-afspraak binnen of buiten
// dienst (opdracht Kane 26-12-2026). Body: { periode, ids: string[], dienst }. De
// server leest zelf de agenda en accepteert alleen ids van de eigen PT-afspraken in
// die periode. Een eigenaar kijkt alleen mee (403).

import { NextResponse, type NextRequest } from 'next/server'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { geeftUrenDoor } from '@/lib/lifeos/leads/links'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, ingelogdeLink } from '@/lib/lifeos/leads/toegang'
import { zetDienst } from '@/lib/lifeos/pt-uren/dienst-opslag'
import { laadEigenUren } from '@/lib/lifeos/pt-uren/laden'
import { doorTeGeven, isDienst, leesPeriode } from '@/lib/lifeos/pt-uren/uren'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string }>
}

const MAX_IDS = 500

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code } = await ctx.params
  const r = await ingelogdeLink(req, code)
  if (r instanceof NextResponse) return r
  if (!geeftUrenDoor(r.link.rol)) return foutAntwoord('Alleen de PT\'er zelf geeft de eigen uren door.', 403)

  const body: unknown = await req.json().catch(() => null)
  const b = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {}
  const periode = leesPeriode(b.periode, dagSleutelNl(new Date()))
  if (b.periode !== periode.van) return foutAntwoord('Onbekende periode.', 400)
  if (!isDienst(b.dienst)) return foutAntwoord('Kies binnen of buiten.', 400)
  const ids = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === 'string') : []
  if (ids.length === 0 || ids.length > MAX_IDS) return foutAntwoord('Geen afspraken gekozen.', 400)

  const eigen = await laadEigenUren(r.admin, r.link.userId, r.link.persoonId, periode)
  if (eigen.staat !== 'ok') return foutAntwoord('De agenda kon niet gelezen worden. Probeer het later opnieuw.', 502)
  const vanMij = new Set(doorTeGeven(eigen.uren).map((a) => a.id))
  if (!ids.every((id) => vanMij.has(id))) return foutAntwoord('Deze afspraak staat niet (meer) bij jou in de agenda. Vernieuw de pagina.', 409)

  const ok = await zetDienst(r.admin, r.link.userId, r.link.persoonId, periode.van, [...new Set(ids)], b.dienst)
  if (!ok) return foutAntwoord('Opslaan mislukt.', 502)
  return NextResponse.json({ ok: true }, { headers: GEEN_CACHE })
}
