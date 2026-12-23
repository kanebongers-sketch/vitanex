// ─── PT Financials — een Sportivity-export lezen (PUUR, server) ─────────────
// Regels (opdracht Kane 23-12-2026):
//  - alleen echt geïncasseerde bedragen tellen als omzet; een actief, gepauzeerd
//    of opgezegd abonnement is geen omzet;
//  - een herhaalde upload mag nooit dubbele omzet geven: elke regel krijgt een
//    vingerafdruk (klant, datum, bedrag, abonnement, vestiging en het hoeveelste
//    gelijke exemplaar in dit bestand); de database weigert een tweede keer;
//  - kolommen worden op naam herkend, maar de gebruiker controleert en kiest zelf.

import { createHash } from 'node:crypto'
import { leesBedrag, leesBtw, type BtwBp, type Cent } from './geld'

export const VELDEN = ['klant', 'klantnummer', 'abonnement', 'vestiging', 'bedrag', 'datum', 'status', 'btw'] as const
export type Veld = (typeof VELDEN)[number]
export type Kolommen = Record<Veld, number | null>

export const VELD_LABEL: Record<Veld, string> = {
  klant: 'Naam klant',
  klantnummer: 'Klantnummer (optioneel)',
  abonnement: 'Abonnement',
  vestiging: 'Vestiging',
  bedrag: 'Geïncasseerd bedrag',
  datum: 'Datum incasso',
  status: 'Status (optioneel)',
  btw: 'Btw-percentage (optioneel)',
}

const HERKEN: Record<Veld, RegExp> = {
  klant: /^(naam|klant|klantnaam|lid|lidnaam|naam klant|volledige naam|relatie|debiteur)$/,
  klantnummer: /(klantnummer|lidnummer|relatienummer|klant ?id|lid ?id|debiteurnummer)/,
  abonnement: /(abonnement|product|contract|lidmaatschap|pakket|artikel)/,
  vestiging: /(vestiging|locatie|club|filiaal|site)/,
  bedrag: /(geincasseerd|geïncasseerd|ontvangen|betaald bedrag|incasso bedrag|incassobedrag|bedrag betaald|bedrag|totaal)/,
  datum: /(incassodatum|betaaldatum|datum betaling|betalingsdatum|transactiedatum|boekdatum|datum)/,
  status: /(status|betaalstatus|incassostatus)/,
  btw: /(btw|vat)/,
}

function norm(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9% ]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Klant herkennen over imports heen: klantnummer als dat er is, anders de genormaliseerde naam. */
export function klantSleutel(naam: string, nummer: string | null): string {
  const nr = nummer?.trim()
  return nr ? `nr:${nr.toLowerCase()}` : `naam:${norm(naam)}`
}

export interface Tabel {
  koppen: string[]
  rijen: string[][]
  /** Regelnummer in het bestand per rij. */
  regels: number[]
}

/** De kopregel: de eerste van de bovenste tien regels met minstens twee herkende koppen. */
export function zoekKopregel(alles: readonly string[][], regels: readonly number[]): Tabel {
  for (let i = 0; i < Math.min(10, alles.length); i++) {
    const treffers = alles[i].filter((c) => Object.values(HERKEN).some((r) => r.test(norm(c)))).length
    if (treffers >= 2) return { koppen: alles[i].map((c) => c.trim()), rijen: alles.slice(i + 1), regels: regels.slice(i + 1) }
  }
  return { koppen: (alles[0] ?? []).map((c) => c.trim()), rijen: alles.slice(1), regels: regels.slice(1) }
}

export function herkenKolommen(koppen: readonly string[]): Kolommen {
  const uit = Object.fromEntries(VELDEN.map((v) => [v, null])) as Kolommen
  const gebruikt = new Set<number>()
  // Eerst de specifiekste velden, zodat "Klantnummer" niet als naam en "Btw-bedrag" niet als bedrag eindigt.
  for (const veld of ['klantnummer', 'btw', 'status', 'vestiging', 'abonnement', 'datum', 'bedrag', 'klant'] as Veld[]) {
    const i = koppen.findIndex((k, idx) => !gebruikt.has(idx) && HERKEN[veld].test(norm(k)) && !(veld === 'bedrag' && /btw|vat/.test(norm(k))))
    if (i >= 0) {
      uit[veld] = i
      gebruikt.add(i)
    }
  }
  return uit
}

export function leesKolommen(ruw: unknown, aantal: number): Kolommen | null {
  if (typeof ruw !== 'object' || ruw === null) return null
  const o = ruw as Record<string, unknown>
  const uit = {} as Kolommen
  for (const v of VELDEN) {
    const n = o[v]
    if (n === null || n === undefined || n === '') uit[v] = null
    else if (Number.isInteger(Number(n)) && Number(n) >= 0 && Number(n) < aantal) uit[v] = Number(n)
    else return null
  }
  return uit
}

const BETAALD = /(betaald|geincasseerd|voldaan|ontvangen|gelukt|succes|paid|completed|afgeboekt)/
const NIET = /(open|mislukt|storno|gestorneerd|geweigerd|failed|pending|wacht|gepauzeerd|gepauzeer|opgezegd|geannuleerd|niet)/

/** Telt deze status als geïncasseerd? Onbekende statussen tellen niet (veilig). */
export function statusTelt(status: string): boolean {
  const s = norm(status)
  if (s === '') return false
  if (NIET.test(s)) return false
  return BETAALD.test(s)
}

/** "13-01-2027", "2027-01-13", "13/1/2027", Excel-datum als tekst "2027-01-13" → YYYY-MM-DD. */
export function leesDatum(v: string): string | null {
  const t = v.trim()
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t)
  if (m) return geldig(Number(m[1]), Number(m[2]), Number(m[3]))
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(t)
  if (m) return geldig(Number(m[3]), Number(m[2]), Number(m[1]))
  return null
}

function geldig(j: number, m: number, d: number): string | null {
  if (j < 2000 || j > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(j, m - 1, d))
  if (dt.getUTCMonth() !== m - 1) return null
  return dt.toISOString().slice(0, 10)
}

export interface Opties {
  /** Datum voor regels zonder datumkolom (bijvoorbeeld de laatste dag van de incassomaand). */
  standaardDatum: string | null
  standaardBtw: BtwBp
}

export interface Regel {
  regel: number
  klantNaam: string
  klantSleutel: string
  abonnement: string | null
  vestigingTekst: string | null
  datum: string | null
  bedragIncl: Cent | null
  btwBp: BtwBp
  status: string | null
  /** Telt als geïncasseerde omzet. */
  telt: boolean
  /** Waarom niet (of null als hij telt). */
  reden: string | null
  vingerafdruk: string | null
}

export function leesRegels(t: Tabel, k: Kolommen, o: Opties): Regel[] {
  const cel = (rij: string[], i: number | null) => (i === null ? '' : (rij[i] ?? '').trim())
  const gezien = new Map<string, number>()
  const uit: Regel[] = []
  t.rijen.forEach((rij, i) => {
    if (rij.every((c) => c.trim() === '')) return
    const klantNaam = cel(rij, k.klant)
    const nummer = cel(rij, k.klantnummer) || null
    const abonnement = cel(rij, k.abonnement) || null
    const vestigingTekst = cel(rij, k.vestiging) || null
    const status = k.status === null ? null : cel(rij, k.status)
    const bedragIncl = leesBedrag(cel(rij, k.bedrag))
    const datum = k.datum === null ? o.standaardDatum : leesDatum(cel(rij, k.datum))
    const btwBp = k.btw === null ? o.standaardBtw : (leesBtw(cel(rij, k.btw)) ?? o.standaardBtw)
    const sleutel = klantSleutel(klantNaam, nummer)
    let reden: string | null = null
    if (!klantNaam && !nummer) reden = 'Geen klantnaam'
    else if (bedragIncl === null) reden = 'Geen geldig bedrag'
    else if (bedragIncl === 0) reden = 'Bedrag is nul'
    else if (!datum) reden = 'Geen geldige datum'
    else if (status !== null && !statusTelt(status)) reden = `Niet geïncasseerd (status "${status || 'leeg'}")`
    let vingerafdruk: string | null = null
    if (!reden && datum && bedragIncl !== null) {
      const basis = [sleutel, datum, bedragIncl, norm(abonnement ?? ''), norm(vestigingTekst ?? '')].join('|')
      const n = (gezien.get(basis) ?? 0) + 1
      gezien.set(basis, n)
      vingerafdruk = createHash('sha256').update(`${basis}|${n}`).digest('hex')
    }
    uit.push({ regel: t.regels[i] ?? i + 2, klantNaam: klantNaam || nummer || '', klantSleutel: sleutel, abonnement, vestigingTekst, datum, bedragIncl, btwBp, status, telt: reden === null, reden, vingerafdruk })
  })
  return uit
}

/** De vestiging bij een tekst uit Sportivity: op naam of op een ingestelde Sportivity-naam. */
export function vestigingVan(tekst: string | null, vestigingen: readonly { id: string; naam: string; sportivityNamen: readonly string[] }[]): string | null {
  if (!tekst) return null
  const t = norm(tekst)
  for (const v of vestigingen) {
    const namen = [v.naam, ...v.sportivityNamen].map(norm).filter(Boolean)
    if (namen.some((n) => t === n || t.includes(n))) return v.id
  }
  return null
}

export function bestandHash(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}
