// ─── PT-app — een kennisdocument als pdf om te downloaden (SERVER-ONLY) ─────
// Zelfde inhoud als de lezer in de app (pt_kennis), in de Fit Factory-stijl:
// omslag met foto en zwarte band, koppen in kapitalen, brons als accent, witte
// pagina's zodat hij ook goed print. Voet met documentnaam en paginanummer.
//
// Letters: Helvetica (ingebouwd). De variabele Oswald/Roboto-bestanden van de
// app kan pdfkit niet insluiten. Helvetica kent alleen WinAnsi, dus tekens als
// → en ≥ zetten we om (`pdfTekst`).
//
// pdfkit laden we met een webpackIgnore-import: gebundeld vindt het zijn
// fontbestanden niet meer (zelfde aanpak als het coachverslag).

import { CATEGORIE_LABEL, type KennisBlok, type KennisItem } from './kennis'

type PDFDocumentConstructor = new (options?: PDFKit.PDFDocumentOptions) => PDFKit.PDFDocument
type Doc = PDFKit.PDFDocument

const ZWART = '#0A0B09'
const INKT = '#1C1C1A'
const ZACHT = '#55554F'
const BRONS = '#B58E5C'
/** Brons voor kleine tekst op wit: donkerder, zodat het leesbaar blijft (AA). */
const BRONS_TEKST = '#7A5A30'
const LIJN = '#E4E1DA'
const VLAK = '#F6F2EB'

const A4 = { b: 595.28, h: 841.89 }
const M = 54
const BREED = A4.b - 2 * M
const VOET = 46
const ONDERGRENS = A4.h - VOET - 28

/** Omzetten naar wat Helvetica (WinAnsi) kan tonen; de rest valt weg. */
export function pdfTekst(s: string): string {
  return s
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[\u2010-\u2012]/g, '-')
    .replace(/\u2212/g, '-')
    .replace(/\u00a0|\u202f/g, ' ')
    .replace(/[^\x09\x0a\x0d\x20-\x7e\u00a0-\u00ff\u20ac\u2013\u2014\u2018\u2019\u201a\u201c\u201d\u201e\u2020\u2021\u2022\u2026\u2030\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2122]/gu, '')
}

/** Bestandsnaam: "Werkwijze-PT.pdf". */
export function kennisBestandsnaam(titel: string): string {
  const schoon = titel
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
  return `${schoon || 'Document'}.pdf`
}

interface Staat {
  doc: Doc
  y: number
}

function nieuwePagina(s: Staat) {
  s.doc.addPage({ size: 'A4', margin: 0 })
  s.y = M
}

/** Zorgt dat er `hoogte` ruimte is; anders verder op een nieuwe pagina. */
function ruimte(s: Staat, hoogte: number) {
  if (s.y + hoogte > ONDERGRENS) nieuwePagina(s)
}

function hoogte(doc: Doc, tekst: string, breed: number, font: string, grootte: number, lineGap = 3): number {
  doc.font(font).fontSize(grootte)
  return doc.heightOfString(tekst, { width: breed, lineGap })
}

function omslag(s: Staat, item: KennisItem, foto: Buffer | null) {
  const { doc } = s
  const fotoH = foto ? Math.round(A4.b / 2.5) : 0
  const tekstBreed = BREED
  const titel = pdfTekst(item.titel).toUpperCase()
  const sub = item.ondertitel ? pdfTekst(item.ondertitel) : ''
  const titelH = hoogte(doc, titel, tekstBreed, 'Helvetica-Bold', 30, 0)
  const subH = sub ? hoogte(doc, sub, tekstBreed, 'Helvetica', 11.5, 3) + 10 : 0
  const bandH = 44 + 14 + titelH + 18 + subH + 30

  doc.rect(0, 0, A4.b, fotoH + bandH).fill(ZWART)
  if (foto) doc.image(foto, 0, 0, { width: A4.b, height: fotoH })

  let y = fotoH + 40
  doc.fillColor(BRONS).font('Helvetica-Bold').fontSize(9).text(`FIT FACTORY PERSONAL TRAINING  ·  ${CATEGORIE_LABEL[item.categorie].toUpperCase()}`, M, y, { characterSpacing: 1.6, width: tekstBreed })
  y += 18
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(30).text(titel, M, y, { width: tekstBreed, lineGap: 0 })
  y += titelH + 10
  doc.rect(M, y, 44, 2.5).fill(BRONS)
  y += 14
  if (sub) doc.fillColor('#CFCBC2').font('Helvetica').fontSize(11.5).text(sub, M, y, { width: tekstBreed, lineGap: 3 })
  s.y = fotoH + bandH + 34
}

function sectieKop(s: Staat, kop: string, nr: number) {
  const tekst = pdfTekst(kop).toUpperCase()
  const h = hoogte(s.doc, tekst, BREED, 'Helvetica-Bold', 15, 1)
  // Een kop nooit los onderaan een pagina: minstens wat inhoud erachter.
  ruimte(s, h + 70)
  if (nr > 0) s.y += 10
  s.doc.fillColor(INKT).font('Helvetica-Bold').fontSize(15).text(tekst, M, s.y, { width: BREED, lineGap: 1, characterSpacing: 0.3 })
  s.y += h + 6
  s.doc.rect(M, s.y, 32, 2).fill(BRONS)
  s.y += 14
}

function blokTitel(s: Staat, titel?: string) {
  if (!titel) return
  const t = pdfTekst(titel).toUpperCase()
  const h = hoogte(s.doc, t, BREED, 'Helvetica-Bold', 9, 1)
  ruimte(s, h + 40)
  s.doc.fillColor(BRONS_TEKST).font('Helvetica-Bold').fontSize(9).text(t, M, s.y, { width: BREED, characterSpacing: 1.1, lineGap: 1 })
  s.y += h + 6
}

function tekstBlok(s: Staat, tekst: string) {
  const t = pdfTekst(tekst)
  const h = hoogte(s.doc, t, BREED, 'Helvetica', 10.5)
  ruimte(s, Math.min(h, 60))
  // Lange tekst mag over de pagina lopen; pdfkit breekt zelf af.
  s.doc.fillColor(INKT).font('Helvetica').fontSize(10.5).text(t, M, s.y, { width: BREED, lineGap: 3 })
  s.y = s.doc.y + 8
}

function lijstBlok(s: Staat, items: string[], genummerd: boolean) {
  const inspring = genummerd ? 26 : 16
  const breed = BREED - inspring
  items.forEach((item, i) => {
    const t = pdfTekst(item)
    const h = hoogte(s.doc, t, breed, 'Helvetica', 10.5)
    ruimte(s, h + 4)
    if (genummerd) {
      s.doc.fillColor(BRONS_TEKST).font('Helvetica-Bold').fontSize(10.5).text(String(i + 1).padStart(2, '0'), M, s.y, { width: 22 })
    } else {
      s.doc.rect(M + 1, s.y + 6, 7, 1.6).fill(BRONS)
    }
    s.doc.fillColor(INKT).font('Helvetica').fontSize(10.5).text(t, M + inspring, s.y, { width: breed, lineGap: 3 })
    s.y += h + 5
  })
  s.y += 4
}

function tipBlok(s: Staat, tekst: string, titel?: string) {
  const t = pdfTekst(tekst)
  const kop = titel ? pdfTekst(titel).toUpperCase() : ''
  const binnen = BREED - 30
  const kopH = kop ? hoogte(s.doc, kop, binnen, 'Helvetica-Bold', 9, 1) + 5 : 0
  const tH = hoogte(s.doc, t, binnen, 'Helvetica', 10.5)
  const totaal = kopH + tH + 24
  ruimte(s, totaal)
  s.doc.rect(M, s.y, BREED, totaal).fill(VLAK)
  s.doc.rect(M, s.y, 3, totaal).fill(BRONS)
  let y = s.y + 12
  if (kop) {
    s.doc.fillColor(INKT).font('Helvetica-Bold').fontSize(9).text(kop, M + 18, y, { width: binnen, characterSpacing: 1, lineGap: 1 })
    y += kopH
  }
  s.doc.fillColor(INKT).font('Helvetica').fontSize(10.5).text(t, M + 18, y, { width: binnen, lineGap: 3 })
  s.y += totaal + 10
}

/** Kolombreedtes: de eerste kolom smaller (labels), de rest gelijk verdeeld. */
export function kolomBreedtes(aantal: number, breed: number): number[] {
  if (aantal <= 1) return [breed]
  const eerste = aantal === 2 ? breed * 0.32 : Math.min(breed * 0.28, breed / aantal + 20)
  const rest = (breed - eerste) / (aantal - 1)
  return [eerste, ...Array<number>(aantal - 1).fill(rest)]
}

function tabelBlok(s: Staat, kolommen: string[], rijen: string[][]) {
  const { doc } = s
  const breedtes = kolomBreedtes(kolommen.length, BREED)
  const pad = 7
  const rijHoogte = (cellen: string[], font: string, grootte: number) =>
    Math.max(...cellen.map((c, i) => hoogte(doc, pdfTekst(c), breedtes[i] - 2 * pad, i === 0 && font === 'Helvetica' ? 'Helvetica-Bold' : font, grootte, 2))) + 2 * pad

  const kopCellen = kolommen.map((k) => k.toUpperCase())
  const kopH = rijHoogte(kopCellen, 'Helvetica-Bold', 8)
  const tekenKop = () => {
    doc.rect(M, s.y, BREED, kopH).fill(ZWART)
    let x = M
    kopCellen.forEach((c, i) => {
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8).text(pdfTekst(c), x + pad, s.y + pad, { width: breedtes[i] - 2 * pad, characterSpacing: 0.8, lineGap: 2 })
      x += breedtes[i]
    })
    s.y += kopH
  }

  ruimte(s, kopH + 30)
  tekenKop()
  rijen.forEach((rij, r) => {
    const h = rijHoogte(rij, 'Helvetica', 9.5)
    if (s.y + h > ONDERGRENS) {
      nieuwePagina(s)
      tekenKop()
    }
    if (r % 2 === 1) doc.rect(M, s.y, BREED, h).fill(VLAK)
    let x = M
    rij.forEach((cel, i) => {
      doc.fillColor(INKT).font(i === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5).text(pdfTekst(cel), x + pad, s.y + pad, { width: breedtes[i] - 2 * pad, lineGap: 2 })
      x += breedtes[i]
    })
    s.y += h
    doc.moveTo(M, s.y).lineTo(M + BREED, s.y).lineWidth(0.5).strokeColor(LIJN).stroke()
  })
  s.y += 12
}

function blok(s: Staat, b: KennisBlok) {
  switch (b.soort) {
    case 'tekst':
      return tekstBlok(s, b.tekst)
    case 'lijst':
    case 'stappen':
      blokTitel(s, b.titel)
      return lijstBlok(s, b.items, b.soort === 'stappen')
    case 'tabel':
      blokTitel(s, b.titel)
      return tabelBlok(s, b.kolommen, b.rijen)
    case 'tip':
      return tipBlok(s, b.tekst, b.titel)
  }
}

function voeten(doc: Doc, item: KennisItem) {
  const bereik = doc.bufferedPageRange()
  const intern = item.categorie !== 'klant'
  const links = pdfTekst(`Fit Factory Personal Training  ·  ${item.titel}${intern ? '  ·  intern, niet voor klanten' : ''}`)
  for (let i = bereik.start; i < bereik.start + bereik.count; i++) {
    doc.switchToPage(i)
    const y = A4.h - VOET
    doc.moveTo(M, y - 10).lineTo(A4.b - M, y - 10).lineWidth(0.5).strokeColor(LIJN).stroke()
    doc.fillColor(ZACHT).font('Helvetica').fontSize(8).text(links, M, y, { width: BREED - 60, lineBreak: false, ellipsis: true })
    doc.text(`${i + 1} / ${bereik.count}`, A4.b - M - 60, y, { width: 60, align: 'right', lineBreak: false })
  }
}

/** De pdf van een kennisdocument. `foto` is een jpeg (5:2) of null. */
export async function maakKennisPdf(item: KennisItem, foto: Buffer | null): Promise<Buffer> {
  const { default: PDFDocument } = (await import(/* webpackIgnore: true */ 'pdfkit')) as { default: PDFDocumentConstructor }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
      bufferPages: true,
      info: { Title: pdfTekst(item.titel), Author: 'Fit Factory Personal Training', Subject: item.ondertitel ? pdfTekst(item.ondertitel) : undefined },
      lang: item.slug.endsWith('-en') ? 'en' : 'nl',
    })
    doc.on('data', (c: Buffer) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    const s: Staat = { doc, y: M }
    omslag(s, item, foto)
    item.secties.forEach((sectie, i) => {
      sectieKop(s, sectie.kop, i)
      for (const b of sectie.blokken) blok(s, b)
    })
    if (item.secties.length === 0) tekstBlok(s, 'Dit document heeft nog geen inhoud.')
    voeten(doc, item)
    doc.end()
  })
}
