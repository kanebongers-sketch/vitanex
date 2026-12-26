// POST /api/pt/[code]/uren/bevestig — een PT'er geeft de eigen PT-uren van een
// periode (21e t/m 20e) door, vanaf een week voor de deadline (Kane, standaard de 16e). De server telt zelf opnieuw uit de Google-agenda en
// rekent binnen en buiten dienst uit de opgeslagen keuzes; elke PT-afspraak moet een
// keuze hebben. De browser stuurt alleen de periode. Een eigenaar kijkt mee (403).

import { NextResponse, type NextRequest } from 'next/server'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { geeftUrenDoor } from '@/lib/lifeos/leads/links'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, ingelogdeLink } from '@/lib/lifeos/leads/toegang'
import { bevestigUren } from '@/lib/lifeos/pt-uren/bevestigingen-opslag'
import { haalDienst } from '@/lib/lifeos/pt-uren/dienst-opslag'
import { laadEigenUren } from '@/lib/lifeos/pt-uren/laden'
import { haalDeadline } from '@/lib/lifeos/pt-uren/deadline-opslag'
import { dagKort } from '@/lib/lifeos/pt-dashboard/datum'
import { dienstTotalen, doorTeGeven, leesPeriode, magDoorgeven } from '@/lib/lifeos/pt-uren/uren'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code } = await ctx.params
  const r = await ingelogdeLink(req, code)
  if (r instanceof NextResponse) return r
  if (!geeftUrenDoor(r.link.rol)) return foutAntwoord('Alleen de PT\'er zelf geeft de eigen uren door.', 403)

  const body: unknown = await req.json().catch(() => null)
  const ruw = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).periode : undefined
  const vandaag = dagSleutelNl(new Date())
  const periode = leesPeriode(ruw, vandaag)
  if (ruw !== periode.van) return foutAntwoord('Onbekende periode.', 400)
  const deadline = await haalDeadline(r.admin, r.link.userId, periode)
  if (!magDoorgeven(deadline.datum, vandaag)) return foutAntwoord(`Doorgeven kan vanaf een week voor de deadline (${dagKort(deadline.datum)}).`, 400)

  const [eigen, keuzes] = await Promise.all([
    laadEigenUren(r.admin, r.link.userId, r.link.persoonId, periode),
    haalDienst(r.admin, r.link.userId, r.link.persoonId, periode.van),
  ])
  if (eigen.staat !== 'ok' || !keuzes) return foutAntwoord('De agenda kon niet gelezen worden. Probeer het later opnieuw.', 502)
  const t = dienstTotalen(eigen.uren, keuzes)
  if (t.openAantal > 0) return foutAntwoord(`Kies nog bij ${t.openAantal} ${t.openAantal === 1 ? 'afspraak' : 'afspraken'} binnen of buiten dienst.`, 400)

  const aantal = doorTeGeven(eigen.uren).length
  const ok = await bevestigUren(r.admin, r.link.userId, r.link.persoonId, periode.van, {
    ptMinuten: eigen.uren.ptMinuten,
    aantalAfspraken: aantal,
    binnenMinuten: t.binnenMinuten,
    buitenMinuten: t.buitenMinuten,
  })
  if (!ok) return foutAntwoord('Opslaan mislukt.', 502)
  return NextResponse.json({ ptMinuten: eigen.uren.ptMinuten, aantal, binnen: t.binnenMinuten, buiten: t.buitenMinuten }, { status: 201, headers: GEEN_CACHE })
}
