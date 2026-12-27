// GET /api/pt/[code]/kennis/[slug]/pdf — een kennisdocument (pt_kennis) als pdf
// om te downloaden of te printen. Zelfde toegang als de kennisbank in de app:
// iedereen die ingelogd is (ook eigenaren), alleen zichtbare documenten. De pdf
// wordt elke keer uit de actuele inhoud gemaakt, dus hij is altijd gelijk aan
// wat de app toont.

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, foutAntwoord, ingelogdeLink } from '@/lib/lifeos/leads/toegang'
import { haalKennisItem } from '@/lib/lifeos/pt-dashboard/kennis-opslag'
import { beeldVan } from '@/lib/lifeos/pt-dashboard/kennis-beeld'
import { kennisBestandsnaam, maakKennisPdf } from '@/lib/lifeos/pt-dashboard/kennis-pdf'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string; slug: string }>
}

/** De omslagfoto als jpeg (pdfkit kent geen webp). Zonder foto gaat het ook. */
async function omslagFoto(beeld: string): Promise<Buffer | null> {
  try {
    const webp = await readFile(join(process.cwd(), 'public', 'fitfactory', `${beeld}-breed-1000.webp`))
    const { default: sharp } = await import('sharp')
    return await sharp(webp).jpeg({ quality: 82 }).toBuffer()
  } catch {
    return null
  }
}

export async function GET(req: NextRequest, ctx: Context) {
  const { code, slug } = await ctx.params
  const r = await ingelogdeLink(req, code, { eigenaarMag: true })
  if (r instanceof NextResponse) return r

  const item = await haalKennisItem(r.admin, r.link.userId, slug)
  if (!item.ok) return foutAntwoord('Het document kon niet geladen worden. Probeer het opnieuw.', 502)
  if (!item.waarde) return foutAntwoord('Dit document bestaat niet (meer).', 404)

  try {
    const pdf = await maakKennisPdf(item.waarde, await omslagFoto(beeldVan(item.waarde.slug, item.waarde.categorie)))
    const naam = kennisBestandsnaam(item.waarde.titel)
    const bewaren = req.nextUrl.searchParams.get('bewaren') === '1'
    return new Response(new Uint8Array(pdf), {
      headers: {
        ...GEEN_CACHE,
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${bewaren ? 'attachment' : 'inline'}; filename="${naam}"`,
      },
    })
  } catch (oorzaak) {
    console.error('[kennis-pdf] pdf maken mislukt', oorzaak instanceof Error ? oorzaak.message : oorzaak)
    return foutAntwoord('Kon de pdf niet maken. Probeer het opnieuw.', 500)
  }
}
