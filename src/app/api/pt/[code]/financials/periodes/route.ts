// POST /api/pt/[code]/financials/periodes — maanden afsluiten of heropenen.
// Body: { actie: 'afsluiten', maanden: ['2026-11', ...] }  (een kwartaal = drie maanden)
//    of { actie: 'heropenen', maand: '2026-11', reden: '...' }
// Afsluiten legt een momentopname vast; daarna rekent elk scherm voor die
// maand daarmee. Heropenen vraagt een reden en staat in het auditlog.

import { NextResponse, type NextRequest } from 'next/server'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord } from '@/lib/lifeos/leads/toegang'
import { heropen, sluitAf } from '@/lib/lifeos/pt-financials/periode-opslag'
import { finApi } from '@/lib/lifeos/pt-financials/toegang'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string }>
}

const MAAND = /^\d{4}-(0[1-9]|1[0-2])$/

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code } = await ctx.params
  const t = await finApi(req, code)
  if (t instanceof NextResponse) return t
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (body?.actie === 'afsluiten') {
    const maanden = Array.isArray(body.maanden) ? body.maanden.filter((m): m is string => typeof m === 'string' && MAAND.test(m)) : []
    if (maanden.length === 0 || maanden.length > 12) return foutAntwoord('Kies een tot twaalf maanden.', 400)
    const u = await sluitAf(t.admin, t.link, maanden, dagSleutelNl(new Date()))
    return u.ok ? NextResponse.json({ ok: true }, { headers: GEEN_CACHE }) : foutAntwoord(u.fout, u.status)
  }
  if (body?.actie === 'heropenen') {
    if (typeof body.maand !== 'string' || !MAAND.test(body.maand)) return foutAntwoord('Onbekende maand.', 400)
    const u = await heropen(t.admin, t.link, body.maand, typeof body.reden === 'string' ? body.reden : '')
    return u.ok ? NextResponse.json({ ok: true }, { headers: GEEN_CACHE }) : foutAntwoord(u.fout, u.status)
  }
  return foutAntwoord('Onbekende actie.', 400)
}
