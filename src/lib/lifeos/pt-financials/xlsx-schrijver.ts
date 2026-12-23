// ─── PT Financials — een echte .xlsx schrijven (PUUR, geen bibliotheek) ─────
// Een werkmap met meerdere werkbladen. Bedragen zijn echte getallen met de
// opmaak € (rekenen en optellen in Excel werkt), percentages ook. ZIP zonder
// compressie (STORED) met CRC-32: klein genoeg voor rapportages en zonder
// afhankelijkheden.

export type Cel =
  | string
  | number
  | null
  | { euro: number } // in centen
  | { pct: number } // in basispunten (1500 = 15%)
  | { kop: string }

export interface Werkblad {
  naam: string
  rijen: readonly (readonly Cel[])[]
  /** Kolombreedtes in tekens. */
  breedtes?: readonly number[]
}

const CRC_TABEL = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(b: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = CRC_TABEL[(c ^ b[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** Een ZIP-archief zonder compressie. */
export function maakZip(bestanden: readonly { naam: string; data: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder()
  const delen: Uint8Array[] = []
  const centraal: Uint8Array[] = []
  let positie = 0
  for (const f of bestanden) {
    const naam = enc.encode(f.naam)
    const crc = crc32(f.data)
    const kop = new DataView(new ArrayBuffer(30))
    kop.setUint32(0, 0x04034b50, true)
    kop.setUint16(4, 20, true)
    kop.setUint16(6, 0x0800, true) // namen in UTF-8
    kop.setUint16(8, 0, true) // STORED
    kop.setUint16(10, 0, true)
    kop.setUint16(12, 0x21, true) // 1980-01-01
    kop.setUint32(14, crc, true)
    kop.setUint32(18, f.data.length, true)
    kop.setUint32(22, f.data.length, true)
    kop.setUint16(26, naam.length, true)
    kop.setUint16(28, 0, true)
    const lokaal = new Uint8Array(kop.buffer)
    delen.push(lokaal, naam, f.data)
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true)
    c.setUint16(4, 20, true)
    c.setUint16(6, 20, true)
    c.setUint16(8, 0x0800, true)
    c.setUint16(10, 0, true)
    c.setUint16(12, 0, true)
    c.setUint16(14, 0x21, true)
    c.setUint32(16, crc, true)
    c.setUint32(20, f.data.length, true)
    c.setUint32(24, f.data.length, true)
    c.setUint16(28, naam.length, true)
    c.setUint32(42, positie, true)
    centraal.push(new Uint8Array(c.buffer), naam)
    positie += lokaal.length + naam.length + f.data.length
  }
  const centraalLengte = centraal.reduce((s, d) => s + d.length, 0)
  const eind = new DataView(new ArrayBuffer(22))
  eind.setUint32(0, 0x06054b50, true)
  eind.setUint16(8, bestanden.length, true)
  eind.setUint16(10, bestanden.length, true)
  eind.setUint32(12, centraalLengte, true)
  eind.setUint32(16, positie, true)
  const alles = [...delen, ...centraal, new Uint8Array(eind.buffer)]
  const uit = new Uint8Array(alles.reduce((s, d) => s + d.length, 0))
  let i = 0
  for (const d of alles) {
    uit.set(d, i)
    i += d.length
  }
  return uit
}

const xml = (t: string) =>
  t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function kolomLetters(i: number): string {
  let s = ''
  let n = i + 1
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

/** Een tekst die met =, +, - of @ begint zou Excel als formule kunnen lezen: we schrijven altijd tekstcellen, maar zetten er voor de zekerheid een ' voor. */
function veiligeTekst(t: string): string {
  return /^[=+\-@\t\r]/.test(t) ? `'${t}` : t
}

// Stijlen: 0 gewoon, 1 kop (vet), 2 euro, 3 procent.
function cel(c: Cel, ref: string): string {
  if (c === null || c === '') return ''
  if (typeof c === 'number') return Number.isFinite(c) ? `<c r="${ref}"><v>${c}</v></c>` : ''
  if (typeof c === 'string') return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(veiligeTekst(c))}</t></is></c>`
  if ('kop' in c) return `<c r="${ref}" s="1" t="inlineStr"><is><t xml:space="preserve">${xml(veiligeTekst(c.kop))}</t></is></c>`
  if ('euro' in c) return `<c r="${ref}" s="2"><v>${(c.euro / 100).toFixed(2)}</v></c>`
  return `<c r="${ref}" s="3"><v>${c.pct / 10000}</v></c>`
}

function bladXml(b: Werkblad): string {
  const cols = b.breedtes?.length ? `<cols>${b.breedtes.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''
  const rijen = b.rijen.map((r, i) => `<row r="${i + 1}">${r.map((c, k) => cel(c, `${kolomLetters(k)}${i + 1}`)).join('')}</row>`).join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${rijen}</sheetData></worksheet>`
}

/** Werkbladnamen: hooguit 31 tekens, zonder []:*?/\ en uniek. */
export function bladNaam(naam: string, gebruikt: Set<string>): string {
  const basis = naam.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Blad'
  let n = basis
  for (let i = 2; gebruikt.has(n.toLowerCase()); i++) n = `${basis.slice(0, 28)} ${i}`
  gebruikt.add(n.toLowerCase())
  return n
}

const STIJLEN = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;€&quot; #,##0.00;[Red]&quot;€&quot; -#,##0.00"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`

export function maakXlsx(bladen: readonly Werkblad[]): Uint8Array {
  if (bladen.length === 0) throw new Error('Een werkmap heeft minstens een werkblad.')
  const enc = new TextEncoder()
  const gebruikt = new Set<string>()
  const namen = bladen.map((b) => bladNaam(b.naam, gebruikt))
  const bestanden = [
    { naam: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${bladen.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { naam: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { naam: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${namen.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { naam: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${bladen.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${bladen.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { naam: 'xl/styles.xml', data: STIJLEN },
    ...bladen.map((b, i) => ({ naam: `xl/worksheets/sheet${i + 1}.xml`, data: bladXml(b) })),
  ]
  return maakZip(bestanden.map((f) => ({ naam: f.naam, data: enc.encode(f.data) })))
}
