// POST /api/pt/[code]/financials/medewerkers — tarieven en vestigingen van een PT-medewerker.
// Body: { actie: 'tarief', persoonId, tarief } | { actie: 'tarief_weg', persoonId, geldigVanaf }
//     | { actie: 'vestigingen', persoonId, vestigingen: string[] }
// Alleen Kane en de eigenaren (finApi). Afgesloten maanden blijven op slot.

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid } from '@/lib/lifeos/leads/toegang'
import { slaTariefOp, verwijderTarief, zetMedewerkerVestigingen } from '@/lib/lifeos/pt-financials/beheer-opslag'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { leesTarief } from '@/lib/lifeos/pt-financials/personeel'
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
  const persoonId = typeof body?.persoonId === 'string' && isUuid(body.persoonId) ? body.persoonId : null
  if (!body || !persoonId) return foutAntwoord('Kies een PT-medewerker.', 400)
  const meta = await laadMeta(t.admin, t.link.userId)
  if (!meta) return foutAntwoord('De gegevens konden niet worden gelezen.', 502)
  if (!meta.medewerkers.some((m) => m.id === persoonId)) return foutAntwoord('Deze persoon hoort niet bij het PT-team.', 400)

  let uit
  if (body.actie === 'tarief') {
    const tarief = leesTarief(body.tarief)
    if (!tarief.ok) return foutAntwoord(tarief.fout, 400)
    uit = await slaTariefOp(t.admin, t.link, persoonId, tarief.waarde, meta.afgesloten)
  } else if (body.actie === 'tarief_weg') {
    const vanaf = typeof body.geldigVanaf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.geldigVanaf) ? body.geldigVanaf : null
    if (!vanaf) return foutAntwoord('Welk tarief?', 400)
    uit = await verwijderTarief(t.admin, t.link, persoonId, vanaf, meta.afgesloten)
  } else if (body.actie === 'vestigingen') {
    const geldig = new Set(meta.vestigingen.map((v) => v.id))
    const lijst = Array.isArray(body.vestigingen) ? body.vestigingen.filter((v): v is string => typeof v === 'string' && geldig.has(v)) : null
    if (!lijst) return foutAntwoord('Kies de vestigingen.', 400)
    uit = await zetMedewerkerVestigingen(t.admin, t.link, persoonId, [...new Set(lijst)])
  } else {
    return foutAntwoord('Onbekende actie.', 400)
  }
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return new NextResponse(null, { status: 204, headers: GEEN_CACHE })
}
