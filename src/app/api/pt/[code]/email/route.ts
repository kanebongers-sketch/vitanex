// POST /api/pt/[code]/email — de ingelogde persoon vult de eerste keer zelf zijn
// e-mailadres in (besluit Kane 26-12-2026), voor de maillink bij wachtwoord
// vergeten. Alleen als er nog geen adres staat; wijzigen doet Kane (Beheer of CRM).

import { NextResponse, type NextRequest } from 'next/server'
import { leesEmail } from '@/lib/lifeos/leads/maillink-regels'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, ingelogdeLink } from '@/lib/lifeos/leads/toegang'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code } = await ctx.params
  const r = await ingelogdeLink(req, code, { eigenaarMag: true })
  if (r instanceof NextResponse) return r
  if (r.link.rol === 'beheerder') return foutAntwoord('Niet nodig voor je hoofdaccount.', 403)
  if (r.link.email) return foutAntwoord('Er staat al een e-mailadres. Klopt het niet? Vraag Kane het aan te passen.', 409)
  const body: unknown = await req.json().catch(() => null)
  const email = leesEmail(typeof body === 'object' && body !== null ? (body as { email?: unknown }).email : null)
  if (!email) return foutAntwoord('Dit is geen geldig e-mailadres.', 400)
  const { data, error } = await r.admin
    .from('crm_personen')
    .update({ email })
    .eq('id', r.link.persoonId)
    .eq('user_id', r.link.userId)
    .is('email', null)
    .select('id')
  if (error) return foutAntwoord('Opslaan mislukt. Probeer het opnieuw.', 502)
  if (!Array.isArray(data) || data.length !== 1) return foutAntwoord('Er staat al een e-mailadres. Klopt het niet? Vraag Kane het aan te passen.', 409)
  return NextResponse.json({ ok: true }, { headers: GEEN_CACHE })
}
