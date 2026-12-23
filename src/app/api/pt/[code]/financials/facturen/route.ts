// POST /api/pt/[code]/financials/facturen — een factuur toevoegen.
// multipart met `bestand` (PDF, JPG, PNG of .xlsx): upload plus (als de
// schakelaar aan staat) een AI-voorstel. JSON: handmatig zonder bestand.
// Alleen Kane en de eigenaren (finApi).

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord } from '@/lib/lifeos/leads/toegang'
import { leesFactuurVelden, MAX_FACTUUR_BYTES } from '@/lib/lifeos/pt-financials/factuur'
import { nieuweHandmatig, uploadFactuur } from '@/lib/lifeos/pt-financials/factuur-opslag'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { inAfgeslotenMaand, slotMelding } from '@/lib/lifeos/pt-financials/slot'
import { finApi } from '@/lib/lifeos/pt-financials/toegang'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

interface Context {
  params: Promise<{ code: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code } = await ctx.params
  const t = await finApi(req, code)
  if (t instanceof NextResponse) return t
  const meta = await laadMeta(t.admin, t.link.userId)
  if (!meta) return foutAntwoord('De gegevens konden niet worden gelezen.', 502)

  if ((req.headers.get('content-type') ?? '').includes('application/json')) {
    const v = leesFactuurVelden(await req.json().catch(() => null))
    if (!v.ok) return foutAntwoord(v.fout, 400)
    if (v.waarde.factuurdatum && inAfgeslotenMaand(v.waarde.factuurdatum, meta.afgesloten)) return foutAntwoord(slotMelding(v.waarde.factuurdatum.slice(0, 7)), 409)
    const uit = await nieuweHandmatig(t.admin, t.link, v.waarde)
    if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
    return NextResponse.json({ id: uit.id }, { headers: GEEN_CACHE })
  }

  const form = await req.formData().catch(() => null)
  const bestand = form?.get('bestand')
  if (!(bestand instanceof File)) return foutAntwoord('Kies een bestand.', 400)
  if (bestand.size > MAX_FACTUUR_BYTES) return foutAntwoord('Dit bestand is groter dan 10 MB.', 413)
  const uit = await uploadFactuur(t.admin, t.link, bestand.name, new Uint8Array(await bestand.arrayBuffer()), meta.categorieen.filter((c) => c.actief))
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return NextResponse.json({ id: uit.id, aiMelding: uit.aiMelding, dubbel: uit.dubbel }, { headers: GEEN_CACHE })
}
