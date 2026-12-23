// POST /api/pt/[code]/financials/kwartaal — kwartaal invoeren.
// Uren (meteen opslaan): { kwartaal: '2026-Q4', persoonId, vestigingId, binnen: '130', buiten: '160', uurloon: '15,00', bonus: '10,00' }
// Doorzetten:            { actie: 'doorzetten', kwartaal }

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid } from '@/lib/lifeos/leads/toegang'
import { leesBedrag } from '@/lib/lifeos/pt-financials/geld'
import { slaUrenOp, zetDoor } from '@/lib/lifeos/pt-financials/kwartaal-opslag'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { finApi } from '@/lib/lifeos/pt-financials/toegang'
import { isKwartaal, leesUren } from '@/lib/lifeos/pt-financials/uren'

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
  if (!b || !isKwartaal(b.kwartaal)) return foutAntwoord('Onbekend kwartaal.', 400)

  if (b.actie === 'doorzetten') {
    const u = await zetDoor(t.admin, t.link, b.kwartaal)
    return u.ok ? NextResponse.json({ ok: true }, { headers: GEEN_CACHE }) : foutAntwoord(u.fout, u.status)
  }

  if (typeof b.persoonId !== 'string' || !isUuid(b.persoonId)) return foutAntwoord('Onbekende PT-medewerker.', 400)
  const vestigingId = typeof b.vestigingId === 'string' && b.vestigingId ? (isUuid(b.vestigingId) ? b.vestigingId : undefined) : null
  if (vestigingId === undefined) return foutAntwoord('Onbekende vestiging.', 400)
  const binnen = leesUren(b.binnen)
  const buiten = leesUren(b.buiten)
  if (binnen === null || buiten === null) return foutAntwoord('Vul de uren in als getal, bijvoorbeeld 130 of 130,5.', 400)
  const uurloon = b.uurloon === '' || b.uurloon === null || b.uurloon === undefined ? null : leesBedrag(b.uurloon)
  const bonus = leesBedrag(b.bonus)
  if ((uurloon !== null && (uurloon < 0 || uurloon > 50000)) || (b.uurloon && uurloon === null)) return foutAntwoord('Vul een geldig uurloon in.', 400)
  if (bonus === null || bonus < 0 || bonus > 50000) return foutAntwoord('Vul een geldige bonus per uur in.', 400)
  const meta = await laadMeta(t.admin, t.link.userId)
  if (!meta) return foutAntwoord('De gegevens konden niet worden gelezen.', 502)
  const u = await slaUrenOp(t.admin, t.link, meta, { kwartaal: b.kwartaal, persoonId: b.persoonId, vestigingId, minutenBinnen: binnen, minutenBuiten: buiten, uurloon, bonusPerUur: bonus })
  return u.ok ? NextResponse.json({ ok: true, opgeslagen: new Date().toISOString() }, { headers: GEEN_CACHE }) : foutAntwoord(u.fout, u.status)
}
