// POST /api/pt/[code]/klanten/[id]/vriend — referral (besluit Kane 26-12-2026).
// Body { naam, contact? }: de vriend wordt een lead (bron referral, vandaag opvolgen),
// gekoppeld aan deze klant. Body { kentNiemand: true }: alleen vastleggen dat het
// gevraagd is. In beide gevallen staat referral_gevraagd_op daarna op vandaag.
// Alleen eigen klanten (de beheerder: klanten van het team).

import { NextResponse, type NextRequest } from 'next/server'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { voegVriendToe } from '@/lib/lifeos/leads/opslag'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, isUuid, klantToegang } from '@/lib/lifeos/leads/toegang'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string; id: string }>
}

const kort = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : null)

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code, id } = await ctx.params
  if (!isUuid(id)) return foutAntwoord('Klant bestaat niet.', 404)
  const r = await klantToegang(req, code, id)
  if (r instanceof NextResponse) return r
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const naam = kort(body?.naam, 120)
  if (!naam && body?.kentNiemand !== true) return foutAntwoord('Vul de naam van de vriend in.', 400)

  const { data: klant, error } = await r.admin
    .from('pt_klanten').select('id, naam, locatie, referral_gevraagd_op')
    .eq('id', id).eq('user_id', r.link.userId).eq('persoon_id', r.link.persoonId).maybeSingle()
  if (error) return foutAntwoord('Opslaan mislukt.', 502)
  if (!klant) return foutAntwoord('Klant bestaat niet.', 404)

  const nu = new Date()
  const vandaag = dagSleutelNl(nu)
  let lead = null
  if (naam) {
    const uit = await voegVriendToe(r.admin, r.link, { id: klant.id as string, naam: klant.naam as string, club: klant.locatie as string }, { naam, contact: kort(body?.contact, 160) }, vandaag, nu)
    if (!uit.ok) return foutAntwoord(uit.reden === 'te_veel' ? 'Even rustig aan: te veel leads in het afgelopen uur.' : 'Opslaan mislukt.', uit.reden === 'te_veel' ? 429 : 502)
    lead = uit.waarde
  }
  if (!klant.referral_gevraagd_op) {
    const bij = await r.admin.from('pt_klanten').update({ referral_gevraagd_op: vandaag }).eq('id', id).eq('user_id', r.link.userId).eq('persoon_id', r.link.persoonId)
    if (bij.error) return foutAntwoord(lead ? 'De vriend staat bij je leads, maar het vinkje gevraagd is niet gezet.' : 'Opslaan mislukt.', 502)
  }
  return NextResponse.json({ lead }, { status: 201, headers: GEEN_CACHE })
}
