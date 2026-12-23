// POST /api/pt/[code]/financials/loon — { persoonId, uurloon: '24,50' | '', bonus: '10,00' }
// Doorberekend loon per uur (werkgeverskosten) en bonus per uur van een PT'er.

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid } from '@/lib/lifeos/leads/toegang'
import { leesBedrag } from '@/lib/lifeos/pt-financials/geld'
import { zetLoon } from '@/lib/lifeos/pt-financials/loon-opslag'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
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
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!b || typeof b.persoonId !== 'string' || !isUuid(b.persoonId)) return foutAntwoord('Onbekende PT-medewerker.', 400)
  const leeg = b.uurloon === '' || b.uurloon === null || b.uurloon === undefined
  const uurloon = leeg ? null : leesBedrag(b.uurloon)
  if (!leeg && (uurloon === null || uurloon < 0 || uurloon > 50000)) return foutAntwoord('Vul een geldig loon per uur in, bijvoorbeeld 24,50.', 400)
  const bonus = leesBedrag(b.bonus)
  if (bonus === null || bonus < 0 || bonus > 50000) return foutAntwoord('Vul een geldige bonus per uur in, bijvoorbeeld 10,00.', 400)
  const meta = await laadMeta(t.admin, t.link.userId)
  if (!meta) return foutAntwoord('De gegevens konden niet worden gelezen.', 502)
  const u = await zetLoon(t.admin, t.link, meta, b.persoonId, uurloon, bonus)
  return u.ok ? NextResponse.json({ ok: true }, { headers: GEEN_CACHE }) : foutAntwoord(u.fout, u.status)
}
