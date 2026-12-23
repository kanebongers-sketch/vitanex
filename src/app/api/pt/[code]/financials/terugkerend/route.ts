// POST /api/pt/[code]/financials/terugkerend — terugkerende kosten toevoegen of aanpassen.
// Body: { id?, omschrijving, leverancier, excl, btw, btwAftrekbaar, categorieId, soort,
//         vestigingId, frequentie: 'maand'|'jaar', start, eind, actief }
// Stoppen = een einddatum of actief: false; nooit wissen (de historie blijft kloppen).

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid } from '@/lib/lifeos/leads/toegang'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { leesTerugkerend, slaTerugkerendOp } from '@/lib/lifeos/pt-financials/terugkerend-opslag'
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
  if (id === undefined) return foutAntwoord('Deze post bestaat niet.', 404)
  const v = leesTerugkerend(body)
  if (!v.ok) return foutAntwoord(v.fout, 400)
  const meta = await laadMeta(t.admin, t.link.userId)
  if (!meta) return foutAntwoord('De gegevens konden niet worden gelezen.', 502)
  if (v.waarde.categorieId && !meta.categorieen.some((c) => c.id === v.waarde.categorieId)) return foutAntwoord('Deze categorie bestaat niet.', 400)
  if (v.waarde.vestigingId && !meta.vestigingen.some((x) => x.id === v.waarde.vestigingId)) return foutAntwoord('Deze vestiging bestaat niet.', 400)
  const uit = await slaTerugkerendOp(t.admin, t.link, id, v.waarde, meta.afgesloten)
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return NextResponse.json({ id: uit.id }, { headers: GEEN_CACHE })
}
