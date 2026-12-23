// ─── PT Financials — facturen (PUUR) ────────────────────────────────────────
// Wat een factuur moet hebben voordat hij meetelt, hoe we een AI-voorstel
// veilig lezen (nooit blind overnemen) en hoe we dubbele facturen herkennen.
// Bedragen in centen; excl + btw moet precies incl zijn.

import { leesBedrag, type Cent } from './geld'
import type { KostenSoort } from './resultaat'

export type FactuurStatus = 'geupload' | 'te_controleren' | 'goedgekeurd' | 'verwijderd'
export type Terugkerend = 'eenmalig' | 'maandelijks' | 'jaarlijks'

export const STATUS_LABEL: Record<FactuurStatus, string> = {
  geupload: 'Geüpload',
  te_controleren: 'Te controleren',
  goedgekeurd: 'Goedgekeurd',
  verwijderd: 'Verwijderd',
}

export const MAX_FACTUUR_BYTES = 10 * 1024 * 1024

export type BestandSoort = 'pdf' | 'jpg' | 'png' | 'xlsx'
export const MIME: Record<BestandSoort, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  png: 'image/png',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

/** Het soort bestand volgens de eerste bytes (niet volgens de naam). Null = niet toegestaan. */
export function bestandSoort(bytes: Uint8Array): BestandSoort | null {
  const b = (i: number) => bytes[i]
  if (bytes.length < 4) return null
  if (b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46) return 'pdf'
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'jpg'
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return 'png'
  if (b(0) === 0x50 && b(1) === 0x4b && b(2) === 0x03 && b(3) === 0x04) return 'xlsx'
  return null
}

/** Leveranciersnaam voor de dubbelcontrole: kleine letters, zonder rechtsvorm en leestekens. */
export function leverancierSleutel(naam: string): string | null {
  const s = naam
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(b\.?\s?v\.?|n\.?\s?v\.?|v\.?o\.?f\.?|vof|bv|nv|gmbh|ltd|inc|holding)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
  return s.length >= 2 ? s : null
}

/** Factuurnummer voor de dubbelcontrole: alleen letters en cijfers, in hoofdletters. */
export function nummerSleutel(nr: string): string | null {
  const s = nr.replace(/[^0-9a-z]/gi, '').toUpperCase()
  return s.length > 0 ? s.slice(0, 80) : null
}

export interface FactuurVelden {
  leverancier: string | null
  factuurnummer: string | null
  factuurdatum: string | null
  vervaldatum: string | null
  excl: Cent | null
  btwBp: number | null
  btw: Cent | null
  incl: Cent | null
  omschrijving: string | null
  categorieId: string | null
  soort: KostenSoort
  vestigingId: string | null
  btwAftrekbaar: boolean
  terugkerend: Terugkerend
}

const DATUM = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function tekst(v: unknown, max: number): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v.trim().slice(0, max) : null
}
function datum(v: unknown): string | null {
  return typeof v === 'string' && DATUM.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : null
}
function cent(v: unknown): Cent | null {
  return typeof v === 'number' && Number.isInteger(v) && Math.abs(v) < 1e11 ? v : null
}

/** Wat de gebruiker in het controleformulier invult (bedragen al in centen). */
export function leesFactuurVelden(ruw: unknown): { ok: true; waarde: FactuurVelden } | { ok: false; fout: string } {
  if (typeof ruw !== 'object' || ruw === null) return { ok: false, fout: 'Ongeldige invoer.' }
  const o = ruw as Record<string, unknown>
  const soort: KostenSoort | null = o.soort === 'algemeen' || o.soort === 'vestiging' || o.soort === 'personeel' ? o.soort : null
  const terugkerend: Terugkerend | null = o.terugkerend === 'eenmalig' || o.terugkerend === 'maandelijks' || o.terugkerend === 'jaarlijks' ? o.terugkerend : null
  if (!soort) return { ok: false, fout: 'Kies of het algemene, vestigings- of personeelskosten zijn.' }
  if (!terugkerend) return { ok: false, fout: 'Kies of de kosten eenmalig of terugkerend zijn.' }
  const btwBp = o.btwBp === null || o.btwBp === undefined ? null : typeof o.btwBp === 'number' && Number.isInteger(o.btwBp) && o.btwBp >= 0 && o.btwBp <= 10000 ? o.btwBp : undefined
  if (btwBp === undefined) return { ok: false, fout: 'Het btw-percentage klopt niet.' }
  for (const k of ['factuurdatum', 'vervaldatum'] as const) {
    if (o[k] !== null && o[k] !== undefined && o[k] !== '' && !datum(o[k])) return { ok: false, fout: 'Een datum klopt niet.' }
  }
  for (const k of ['excl', 'btw', 'incl'] as const) {
    if (o[k] !== null && o[k] !== undefined && cent(o[k]) === null) return { ok: false, fout: 'Een bedrag klopt niet.' }
  }
  const vestigingId = typeof o.vestigingId === 'string' && UUID.test(o.vestigingId) ? o.vestigingId : null
  if (soort === 'vestiging' && !vestigingId) return { ok: false, fout: 'Kies de vestiging bij vestigingsgebonden kosten.' }
  return {
    ok: true,
    waarde: {
      leverancier: tekst(o.leverancier, 120),
      factuurnummer: tekst(o.factuurnummer, 80),
      factuurdatum: datum(o.factuurdatum),
      vervaldatum: datum(o.vervaldatum),
      excl: cent(o.excl),
      btwBp,
      btw: cent(o.btw),
      incl: cent(o.incl),
      omschrijving: tekst(o.omschrijving, 500),
      categorieId: typeof o.categorieId === 'string' && UUID.test(o.categorieId) ? o.categorieId : null,
      soort,
      vestigingId: soort === 'vestiging' ? vestigingId : null,
      btwAftrekbaar: o.btwAftrekbaar !== false,
      terugkerend,
    },
  }
}

/** Wat er nog ontbreekt of niet klopt voordat de factuur goedgekeurd kan worden. Leeg = klaar. */
export function watOntbreekt(f: FactuurVelden): string[] {
  const uit: string[] = []
  if (!f.leverancier) uit.push('leverancier')
  if (!f.factuurnummer) uit.push('factuurnummer')
  if (!f.factuurdatum) uit.push('factuurdatum')
  if (f.excl === null) uit.push('bedrag exclusief btw')
  if (f.btw === null) uit.push('btw-bedrag')
  if (f.incl === null) uit.push('bedrag inclusief btw')
  if (!f.categorieId) uit.push('kostencategorie')
  if (f.excl !== null && f.btw !== null && f.incl !== null && f.excl + f.btw !== f.incl) uit.push('excl + btw is niet gelijk aan incl')
  if (f.vervaldatum && f.factuurdatum && f.vervaldatum < f.factuurdatum) uit.push('vervaldatum ligt voor de factuurdatum')
  return uit
}

// ─── Het AI-voorstel ─────────────────────────────────────────────────────────

/** Het JSON-schema dat het model moet volgen (structured outputs). */
export const AI_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['leverancier', 'factuurnummer', 'factuurdatum', 'vervaldatum', 'bedrag_excl', 'btw_percentage', 'btw_bedrag', 'bedrag_incl', 'omschrijving', 'categorie', 'terugkerend', 'is_factuur'],
  properties: {
    is_factuur: { type: 'boolean' },
    leverancier: { type: ['string', 'null'] },
    factuurnummer: { type: ['string', 'null'] },
    factuurdatum: { type: ['string', 'null'], description: 'JJJJ-MM-DD' },
    vervaldatum: { type: ['string', 'null'], description: 'JJJJ-MM-DD' },
    bedrag_excl: { type: ['string', 'null'], description: 'bedrag in euro, bijv. 1234.56' },
    btw_percentage: { type: ['number', 'null'] },
    btw_bedrag: { type: ['string', 'null'] },
    bedrag_incl: { type: ['string', 'null'] },
    omschrijving: { type: ['string', 'null'] },
    categorie: { type: ['string', 'null'] },
    terugkerend: { type: 'string', enum: ['eenmalig', 'maandelijks', 'jaarlijks', 'onbekend'] },
  },
} as const

export interface AiVoorstel {
  isFactuur: boolean
  leverancier: string | null
  factuurnummer: string | null
  factuurdatum: string | null
  vervaldatum: string | null
  excl: Cent | null
  btwBp: number | null
  btw: Cent | null
  incl: Cent | null
  omschrijving: string | null
  categorieId: string | null
  categorieTekst: string | null
  terugkerend: Terugkerend | null
  /** Klopt excl + btw = incl in het voorstel? Zo niet: zelf nakijken. */
  bedragenKloppen: boolean
}

/**
 * Leest wat het model teruggaf. Alles wordt opnieuw gecontroleerd: een datum
 * die geen datum is, een bedrag dat niet te lezen is of een categorie die niet
 * bestaat wordt leeg. Ontbreekt een van de drie bedragen, dan rekenen we hem
 * alleen uit als de andere twee er zijn.
 */
export function leesAiVoorstel(ruw: unknown, categorieen: readonly { id: string; naam: string }[]): AiVoorstel | null {
  if (typeof ruw !== 'object' || ruw === null) return null
  const o = ruw as Record<string, unknown>
  let excl = leesBedrag(o.bedrag_excl)
  let btw = leesBedrag(o.btw_bedrag)
  let incl = leesBedrag(o.bedrag_incl)
  if (incl === null && excl !== null && btw !== null) incl = excl + btw
  if (btw === null && excl !== null && incl !== null) btw = incl - excl
  if (excl === null && btw !== null && incl !== null) excl = incl - btw
  const pct = typeof o.btw_percentage === 'number' && Number.isFinite(o.btw_percentage) && o.btw_percentage >= 0 && o.btw_percentage <= 100 ? Math.round(o.btw_percentage * 100) : null
  const catTekst = tekst(o.categorie, 60)
  const cat = catTekst ? categorieen.find((c) => c.naam.toLowerCase() === catTekst.toLowerCase()) : undefined
  const t = o.terugkerend === 'eenmalig' || o.terugkerend === 'maandelijks' || o.terugkerend === 'jaarlijks' ? o.terugkerend : null
  return {
    isFactuur: o.is_factuur !== false,
    leverancier: tekst(o.leverancier, 120),
    factuurnummer: tekst(o.factuurnummer, 80),
    factuurdatum: datum(o.factuurdatum),
    vervaldatum: datum(o.vervaldatum),
    excl,
    btwBp: pct,
    btw,
    incl,
    omschrijving: tekst(o.omschrijving, 500),
    categorieId: cat?.id ?? null,
    categorieTekst: catTekst,
    terugkerend: t,
    bedragenKloppen: excl !== null && btw !== null && incl !== null && excl + btw === incl,
  }
}

// ─── Dubbel ──────────────────────────────────────────────────────────────────

export interface BestaandeFactuur {
  id: string
  leverancierSleutel: string | null
  factuurnummer: string | null
  factuurdatum: string | null
  incl: Cent | null
  status: FactuurStatus
}

export type Dubbel = { soort: 'zeker' | 'misschien'; id: string } | null

/**
 * Zeker dubbel: dezelfde leverancier en hetzelfde factuurnummer.
 * Misschien dubbel: dezelfde leverancier, datum en hetzelfde bedrag (ander of geen nummer).
 */
export function zoekDubbel(f: Pick<FactuurVelden, 'leverancier' | 'factuurnummer' | 'factuurdatum' | 'incl'>, eigenId: string | null, bestaande: readonly BestaandeFactuur[]): Dubbel {
  const lev = f.leverancier ? leverancierSleutel(f.leverancier) : null
  if (!lev) return null
  const nr = f.factuurnummer ? nummerSleutel(f.factuurnummer) : null
  const anderen = bestaande.filter((b) => b.id !== eigenId && b.status !== 'verwijderd' && b.leverancierSleutel === lev)
  const zeker = nr ? anderen.find((b) => b.factuurnummer && nummerSleutel(b.factuurnummer) === nr) : undefined
  if (zeker) return { soort: 'zeker', id: zeker.id }
  const misschien = f.factuurdatum && f.incl !== null ? anderen.find((b) => b.factuurdatum === f.factuurdatum && b.incl === f.incl) : undefined
  return misschien ? { soort: 'misschien', id: misschien.id } : null
}
