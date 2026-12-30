// ─── Personeelsapp: clubzaken (PUUR) ────────────────────────────────────────
// Opdracht Kane 29-12-2026: facilitair, inkopen, declaraties en klachten. De
// clubmanager meldt voor de eigen vestiging, de regiomanager handelt af.

import { isVestiging, type Vestiging } from './vestigingen'
import { dagLang } from './taken-weergave'
import { isDatum } from './tijd'
import type { Uitkomst } from './invoer'

export const SOORTEN = ['facilitair', 'inkoop', 'declaratie', 'klacht'] as const
export type Soort = (typeof SOORTEN)[number]

export const SOORT_LABEL: Record<Soort, string> = {
  facilitair: 'Facilitair',
  inkoop: 'Inkoop',
  declaratie: 'Declaratie',
  klacht: 'Klacht',
}

export const SOORT_UITLEG: Record<Soort, string> = {
  facilitair: 'Storing, kapot apparaat, onderhoud of schoonmaak.',
  inkoop: 'Iets bestellen: schoonmaakmiddel, handdoeken, materiaal.',
  declaratie: 'Zelf voorgeschoten kosten terugvragen.',
  klacht: 'Een klacht van een lid of bezoeker.',
}

export const STATUSSEN = ['open', 'bezig', 'klaar', 'afgewezen'] as const
export type Status = (typeof STATUSSEN)[number]

export const STATUS_LABEL: Record<Status, string> = { open: 'Open', bezig: 'In behandeling', klaar: 'Afgehandeld', afgewezen: 'Afgewezen' }

export function isSoort(v: unknown): v is Soort {
  return typeof v === 'string' && (SOORTEN as readonly string[]).includes(v)
}

export function isStatus(v: unknown): v is Status {
  return typeof v === 'string' && (STATUSSEN as readonly string[]).includes(v)
}

export interface Clubzaak {
  id: string
  vestiging: Vestiging
  soort: Soort
  titel: string
  omschrijving: string
  bedragCent: number | null
  datum: string | null
  urgent: boolean
  status: Status
  reactie: string | null
  door: string | null
  afgehandeldDoor: string | null
  aangemaaktOp: string
}

export const isOpen = (z: Clubzaak) => z.status === 'open' || z.status === 'bezig'

/** Open eerst (urgent bovenaan), dan de rest; binnen een groep de nieuwste eerst. */
export function sorteer(lijst: readonly Clubzaak[]): Clubzaak[] {
  const rang = (z: Clubzaak) => (isOpen(z) ? (z.urgent ? 0 : 1) : 2)
  return [...lijst].sort((a, b) => rang(a) - rang(b) || b.aangemaaktOp.localeCompare(a.aangemaaktOp))
}

/** Hoeveel er per soort nog open staat. */
export function openPerSoort(lijst: readonly Clubzaak[]): Record<Soort, number> {
  const uit: Record<Soort, number> = { facilitair: 0, inkoop: 0, declaratie: 0, klacht: 0 }
  for (const z of lijst) if (isOpen(z)) uit[z.soort] += 1
  return uit
}

/** Hoogste bedrag voor een declaratie: 2.500 euro. Meer gaat via een factuur. */
export const MAX_DECLARATIE_CENT = 250_000

/** Hooguit zoveel nieuwe zaken per club per dag: elke zaak kan een mail sturen. */
export const MAX_PER_DAG = 20

/** Zo lang geldt precies dezelfde melding als dubbel geklikt. */
const DUBBEL_MS = 2 * 60_000

/** Is deze rij uit de database dezelfde melding, net door dezelfde persoon opgeslagen? */
export function isDubbel(r: Record<string, unknown>, z: ClubzaakInvoer, door: string, nu: number): boolean {
  return r.soort === z.soort && r.titel === z.titel && (r.omschrijving ?? '') === z.omschrijving && (r.bedrag_cent ?? null) === z.bedragCent
    && r.door === door && nu - new Date(String(r.aangemaakt_op)).getTime() < DUBBEL_MS
}

/** "12,50" of "12.50" of "12" naar centen; ongeldig = null. */
export function leesBedrag(v: unknown): number | null {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim().replace(/\s|€/g, '') : ''
  if (!/^\d{1,6}([.,]\d{1,2})?$/.test(s)) return null
  const cent = Math.round(Number(s.replace(',', '.')) * 100)
  return cent > 0 ? cent : null
}

export function euro(cent: number): string {
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(cent / 100)
}

export interface ClubzaakInvoer {
  vestiging: Vestiging
  soort: Soort
  titel: string
  omschrijving: string
  bedragCent: number | null
  datum: string | null
  urgent: boolean
}

export function leesClubzaak(v: Record<string, unknown>): Uitkomst<ClubzaakInvoer> {
  if (!isVestiging(v.vestiging)) return { ok: false, fout: 'Kies een vestiging.' }
  if (!isSoort(v.soort)) return { ok: false, fout: 'Kies wat voor zaak het is.' }
  const titel = typeof v.titel === 'string' ? v.titel.trim() : ''
  if (!titel || titel.length > 140) return { ok: false, fout: 'Geef een korte titel (hooguit 140 tekens).' }
  const omschrijving = typeof v.omschrijving === 'string' ? v.omschrijving.trim() : ''
  if (omschrijving.length > 4000) return { ok: false, fout: 'De omschrijving is te lang.' }
  let bedragCent: number | null = null
  let datum: string | null = null
  if (v.soort === 'declaratie') {
    bedragCent = leesBedrag(v.bedrag)
    if (bedragCent === null) return { ok: false, fout: 'Vul het bedrag in, bijvoorbeeld 12,50.' }
    if (bedragCent > MAX_DECLARATIE_CENT) return { ok: false, fout: `Een declaratie is hooguit ${euro(MAX_DECLARATIE_CENT)}. Overleg een hoger bedrag met de regiomanager.` }
    if (!isDatum(v.datum)) return { ok: false, fout: 'Vul de datum van de uitgave in.' }
    datum = v.datum
  }
  return { ok: true, waarde: { vestiging: v.vestiging, soort: v.soort, titel, omschrijving, bedragCent, datum, urgent: v.urgent === true } }
}

// ── Wie handelt af (per soort) ──────────────────────────────────────────────

export interface Route {
  soort: Soort
  /** Medewerkers die deze soort mogen afhandelen (naast de regiomanager). */
  behandelaars: string[]
  /** Adressen die elke nieuwe melding van deze soort per mail krijgen. */
  emails: string[]
}

export const MAX_EMAILS = 5
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Lege route voor elke soort die nog niet is ingesteld. */
export function routesVoorAlle(lijst: readonly Route[]): Record<Soort, Route> {
  const leeg = (soort: Soort): Route => ({ soort, behandelaars: [], emails: [] })
  const uit: Record<Soort, Route> = { facilitair: leeg('facilitair'), inkoop: leeg('inkoop'), declaratie: leeg('declaratie'), klacht: leeg('klacht') }
  for (const r of lijst) uit[r.soort] = r
  return uit
}

export function leesRoute(v: Record<string, unknown>): Uitkomst<Route> {
  if (!isSoort(v.soort)) return { ok: false, fout: 'Onbekende soort.' }
  const ruw = typeof v.emails === 'string' ? v.emails.split(/[\s,;]+/) : Array.isArray(v.emails) ? v.emails : []
  const emails = [...new Set(ruw.filter((e): e is string => typeof e === 'string').map((e) => e.trim().toLowerCase()).filter(Boolean))]
  const fout = emails.find((e) => !EMAIL.test(e))
  if (fout) return { ok: false, fout: `Geen geldig e-mailadres: ${fout}` }
  if (emails.length > MAX_EMAILS) return { ok: false, fout: `Hooguit ${MAX_EMAILS} adressen per soort.` }
  const behandelaars = Array.isArray(v.behandelaars) ? [...new Set(v.behandelaars.filter((b): b is string => typeof b === 'string' && UUID.test(b)))] : []
  return { ok: true, waarde: { soort: v.soort, behandelaars, emails } }
}

/** De mail bij een nieuwe melding: alleen wat nodig is om op te pakken. */
export function meldingMail(z: Pick<Clubzaak, 'vestiging' | 'soort' | 'titel' | 'omschrijving' | 'bedragCent' | 'datum' | 'urgent' | 'door'>, vestigingNaam: string, link: string): { onderwerp: string; tekst: string } {
  const regels = [
    `${SOORT_LABEL[z.soort]} van ${vestigingNaam}${z.door ? `, gemeld door ${z.door}` : ''}.`,
    '',
    `Titel: ${z.titel}`,
    ...(z.bedragCent !== null ? [`Bedrag: ${euro(z.bedragCent)}${z.datum ? `, uitgegeven op ${dagLang(z.datum)}` : ''}`] : []),
    ...(z.omschrijving ? ['', z.omschrijving] : []),
    '',
    `Afhandelen in de personeelsapp: ${link}`,
  ]
  return { onderwerp: `${z.urgent ? 'SPOED: ' : ''}${SOORT_LABEL[z.soort]} ${vestigingNaam}: ${z.titel}`.slice(0, 180), tekst: regels.join('\n') }
}
