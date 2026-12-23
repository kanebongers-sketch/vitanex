// /api/pt/[code]/financials/facturen/[id]
// PATCH: gecontroleerde gegevens opslaan. POST { actie: 'goedkeuren', terugkerend } of
// { actie: 'terug' }. DELETE: verwijderen (status verwijderd, historie blijft).
// Alleen Kane en de eigenaren (finApi). Afgesloten maanden blijven op slot.

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid } from '@/lib/lifeos/leads/toegang'
import { leesFactuurVelden } from '@/lib/lifeos/pt-financials/factuur'
import { bewaarFactuur, keurGoed, verwijderFactuur, zetTerug } from '@/lib/lifeos/pt-financials/factuur-opslag'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { finApi, type FinToegang } from '@/lib/lifeos/pt-financials/toegang'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string; id: string }>
}

/** Na finApi: geldige id en de gegevens (categorieën, vestigingen, afgesloten maanden). */
async function metMeta(t: FinToegang, id: string) {
  if (!isUuid(id)) return foutAntwoord('Deze factuur bestaat niet.', 404)
  const meta = await laadMeta(t.admin, t.link.userId)
  if (!meta) return foutAntwoord('De gegevens konden niet worden gelezen.', 502)
  return { ...t, id, meta }
}

async function binnen(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code, id } = await ctx.params
  const t = await finApi(req, code)
  return t instanceof NextResponse ? t : metMeta(t, id)
}

export async function PATCH(req: NextRequest, ctx: Context) {
  const s = await binnen(req, ctx)
  if (s instanceof NextResponse) return s
  const v = leesFactuurVelden(await req.json().catch(() => null))
  if (!v.ok) return foutAntwoord(v.fout, 400)
  if (v.waarde.categorieId && !s.meta.categorieen.some((c) => c.id === v.waarde.categorieId)) return foutAntwoord('Deze categorie bestaat niet.', 400)
  if (v.waarde.vestigingId && !s.meta.vestigingen.some((x) => x.id === v.waarde.vestigingId)) return foutAntwoord('Deze vestiging bestaat niet.', 400)
  const uit = await bewaarFactuur(s.admin, s.link, s.id, v.waarde, s.meta.afgesloten)
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return NextResponse.json({ dubbel: uit.dubbel }, { headers: GEEN_CACHE })
}

export async function POST(req: NextRequest, ctx: Context) {
  const s = await binnen(req, ctx)
  if (s instanceof NextResponse) return s
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  let uit
  if (body?.actie === 'goedkeuren') {
    const tk = body.terugkerend
    const keuze = tk === 'nieuw' ? { soort: 'nieuw' as const } : typeof tk === 'string' && isUuid(tk) ? { soort: 'koppel' as const, postId: tk } : { soort: 'geen' as const }
    uit = await keurGoed(s.admin, s.link, s.id, s.meta.afgesloten, keuze)
  } else if (body?.actie === 'terug') {
    uit = await zetTerug(s.admin, s.link, s.id, s.meta.afgesloten)
  } else {
    return foutAntwoord('Onbekende actie.', 400)
  }
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return new NextResponse(null, { status: 204, headers: GEEN_CACHE })
}

export async function DELETE(req: NextRequest, ctx: Context) {
  const s = await binnen(req, ctx)
  if (s instanceof NextResponse) return s
  const uit = await verwijderFactuur(s.admin, s.link, s.id, s.meta.afgesloten)
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return new NextResponse(null, { status: 204, headers: GEEN_CACHE })
}
