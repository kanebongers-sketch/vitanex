// ─── PT Financials — een bestand als ruwe regels (PUUR, server) ─────────────
// De lezers van Club nemen de eerste regel als kop en kappen de rest daarop af.
// Een Sportivity-export kan titelregels boven de kop hebben; daarom lezen we
// hier alle regels volledig en zoekt `zoekKopregel` daarna de echte kop.
// Gebruikt de ZIP- en werkbladonderdelen van de Club-lezer (geen bibliotheek).

import { decodeerBestand, leesVelden } from '@/lib/club/leden/import/csv'
import { eersteWerkblad, leesDatumStijlen, leesGedeeldeTeksten, leesWerkblad, XlsxFout } from '@/lib/club/leden/import/xlsx'
import { isZip, pakUit, zipInhoud, ZipFout } from '@/lib/club/leden/import/zip'

export interface RuweTabel {
  rijen: string[][]
  regels: number[]
}

async function tekst(b: Uint8Array, items: ReturnType<typeof zipInhoud>, naam: string): Promise<string | null> {
  const bytes = await pakUit(b, items, naam)
  return bytes ? new TextDecoder('utf-8').decode(bytes) : null
}

export async function ruweXlsx(bytes: Uint8Array): Promise<RuweTabel> {
  if (!isZip(bytes)) throw new XlsxFout('Dit is geen .xlsx-bestand. Is het beveiligd met een wachtwoord, of een oud .xls-bestand? Sla het dan op als .xlsx of CSV.')
  try {
    const items = zipInhoud(bytes)
    const workbook = await tekst(bytes, items, 'xl/workbook.xml')
    if (!workbook) throw new XlsxFout('Dit is geen Excel-werkmap.')
    const [relaties, gedeeld, stijlen] = await Promise.all([tekst(bytes, items, 'xl/_rels/workbook.xml.rels'), tekst(bytes, items, 'xl/sharedStrings.xml'), tekst(bytes, items, 'xl/styles.xml')])
    const blad = await tekst(bytes, items, eersteWerkblad(workbook, relaties))
    if (!blad) throw new XlsxFout('Het eerste werkblad kon niet worden gevonden.')
    const systeem1904 = /<workbookPr\b[^>]*\sdate1904\s*=\s*["'](1|true)["']/.test(workbook)
    const rijen = leesWerkblad(blad, { teksten: gedeeld ? leesGedeeldeTeksten(gedeeld) : [], datums: stijlen ? leesDatumStijlen(stijlen) : [], systeem1904 })
    return { rijen: rijen.map((r) => r.velden), regels: rijen.map((r) => r.regel) }
  } catch (e) {
    if (e instanceof XlsxFout) throw e
    if (e instanceof ZipFout) throw new XlsxFout(`${e.message} Sla het opnieuw op in Excel, of als CSV.`)
    throw new XlsxFout('Dit Excel-bestand kon niet worden gelezen. Sla het opnieuw op in Excel, of als CSV.')
  }
}

/** Het scheidingsteken dat in de eerste tien regels het vaakst voorkomt. */
export function raadScheiding(t: string): string {
  const regels = t.split(/\r?\n/).slice(0, 10).join('\n')
  let beste = ';'
  let max = -1
  for (const s of [';', ',', '\t']) {
    const n = regels.split(s).length - 1
    if (n > max) {
      max = n
      beste = s
    }
  }
  return beste
}

export function ruweCsv(bytes: Uint8Array): RuweTabel {
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  const t = decodeerBestand(ab).replace(/^\uFEFF/, '')
  const { regels } = leesVelden(t, raadScheiding(t))
  const vol = regels.filter((r) => r.velden.some((v) => v.trim() !== ''))
  return { rijen: vol.map((r) => r.velden.map((v) => v.trim())), regels: vol.map((r) => r.begin) }
}
