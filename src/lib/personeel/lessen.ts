// ─── Personeelsapp: groepslesrooster lezen van fitfactory.nl (PUUR) ─────────
// Opdracht Kane 31-12-2026. Elke club heeft op de website een pagina met het
// vaste weekrooster in een tabel: een kolom per dag, een rij per half uur, en
// een les die langer duurt loopt door over meer rijen (rowspan). Alleen naam,
// dag en tijd gaan mee, altijd als platte tekst.

import { isTijd, normaliseerTijd } from './tijd'
import { VESTIGING_LABEL, type Vestiging } from './vestigingen'

const BASIS = 'https://www.fitfactory.nl/groepslesrooster-'
/**
 * Zoals de pagina's op de website heten; "eindhoven" is Tongelre. Boschdijk
 * heeft nog geen groepslessen (Kane 31-12-2026); de pagina die daar wel voor
 * bestaat is een kopie van Tongelre en telt dus niet.
 */
const PAGINA: Record<Vestiging, string | null> = {
  budel: 'budel', bergeijk: 'bergeijk', someren: 'someren', boschdijk: null,
  tongelre: 'eindhoven', eersel: 'eersel', oisterwijk: 'oisterwijk', bladel: 'bladel',
}

/** null = deze club heeft nog geen groepslesrooster. */
export function lesroosterUrl(v: Vestiging): string | null {
  return PAGINA[v] === null ? null : `${BASIS}${PAGINA[v]}/`
}

export interface Les {
  /** 1 = maandag. */
  dag: number
  begin: string
  eind: string
  naam: string
}

export const LESDAGEN = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'] as const

const TEKENS: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', ndash: '-', rsquo: "'", lsquo: "'", eacute: '\u00e9', euml: '\u00eb' }

/** Platte tekst uit een stukje html. */
export function tekst(html: string): string {
  return html.replace(/<[^>]*>/g, ' ')
    .replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (heel, hex?: string, dec?: string, naam?: string) => {
      if (naam) return TEKENS[naam.toLowerCase()] ?? heel
      const code = hex ? parseInt(hex, 16) : Number(dec)
      return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : ' '
    })
    .replace(/\s+/g, ' ').trim()
}

const tijdUit = (blok: string, soort: 'top' | 'bottom') =>
  normaliseerTijd(tekst(new RegExp(`${soort}_hour"[^>]*>([\\s\\S]*?)</div>`).exec(blok)?.[1] ?? '').replace('.', ':').padStart(5, '0'))

export function sorteer(lessen: readonly Les[]): Les[] {
  return [...lessen].sort((a, b) => a.dag - b.dag || a.begin.localeCompare(b.begin) || a.naam.localeCompare(b.naam, 'nl'))
}

/**
 * De lessen uit de pagina. null = dit is niet het rooster dat we kennen; dan
 * blijft de vorige goede versie staan in plaats van een half of leeg rooster.
 */
export function leesLesrooster(html: string): Les[] | null {
  // De eerste tabel heeft alle lessen; de tabellen erna zijn dezelfde per lessoort.
  const tabel = /<table[^>]*class="tt_timetable[^>]*>([\s\S]*?)<\/table>/.exec(html)?.[1]
  if (!tabel) return null
  const koppen = [...tabel.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => tekst(m[1]))
  const dagVan = koppen.map((k) => (LESDAGEN as readonly string[]).indexOf(k) + 1)
  if (LESDAGEN.some((_, i) => !dagVan.includes(i + 1))) return null

  const lessen: Les[] = []
  const bezet = koppen.map(() => 0)
  for (const [, rij] of (tabel.split('</thead>')[1] ?? '').matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cellen = [...rij.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)]
    for (let kolom = 0; kolom < koppen.length; kolom++) {
      if (bezet[kolom] > 0) { bezet[kolom]--; continue }
      const cel = cellen.shift()
      if (!cel) return null
      bezet[kolom] = Math.max(1, Number(/rowspan="(\d+)"/.exec(cel[1])?.[1] ?? 1)) - 1
      for (const blok of cel[2].split('class="event_container').slice(1)) {
        const naam = tekst(/event_header"[^>]*>([\s\S]*?)<\/(?:span|a)>/.exec(blok)?.[1] ?? '').slice(0, 80)
        const begin = tijdUit(blok, 'top')
        const eind = tijdUit(blok, 'bottom')
        if (!naam || !begin || !eind || !dagVan[kolom]) return null
        lessen.push({ dag: dagVan[kolom], begin, eind, naam })
      }
    }
    if (cellen.length > 0) return null
  }
  return lessen.length > 0 ? sorteer(lessen) : null
}

/** De lessen uit de database; wat niet klopt valt weg. */
export function lessenUitRij(ruw: unknown): Les[] {
  if (!Array.isArray(ruw)) return []
  return sorteer(ruw.flatMap((x: unknown) => {
    const l = (x ?? {}) as Partial<Record<keyof Les, unknown>>
    const goed = typeof l.dag === 'number' && l.dag >= 1 && l.dag <= 7 && typeof l.naam === 'string' && isTijd(l.begin) && isTijd(l.eind)
    return goed ? [l as Les] : []
  }))
}

// ── Wanneer opnieuw ophalen ─────────────────────────────────────────────────

const UUR = 60 * 60_000
/** Ouder dan dit: op de achtergrond verversen terwijl de pagina al staat. */
export const VERVERS_NA = UUR
/** Ouder dan dit: eerst ophalen, dan pas tonen. */
export const WACHT_NA = 12 * UUR
/** Zo lang na een poging niet nog eens, ook niet als die mislukte. */
export const RUST = 5 * 60_000

export function hoeVerversen(opgehaaldOp: string | null, geprobeerdOp: string | null, nu: Date): 'niet' | 'achtergrond' | 'eerst' {
  const oud = (t: string | null) => (t ? nu.getTime() - Date.parse(t) : Infinity)
  if (oud(opgehaaldOp) < VERVERS_NA || oud(geprobeerdOp) < RUST) return 'niet'
  return oud(opgehaaldOp) < WACHT_NA ? 'achtergrond' : 'eerst'
}

/** Zo lang achter elkaar mislukt = een melding aan Kane. */
export const MELD_NA = 24 * UUR

export function lessenMelding(clubs: readonly Vestiging[], link: string): { onderwerp: string; tekst: string } {
  const namen = clubs.map((v) => VESTIGING_LABEL[v]).join(', ')
  return {
    onderwerp: `Groepslesrooster niet bijgewerkt: ${namen}`,
    tekst: [
      `Het groepslesrooster van ${namen} is langer dan een dag niet bijgewerkt vanaf fitfactory.nl.`,
      'In de app staat nog het laatste goede rooster. Meestal is de website niet bereikbaar, is een link veranderd of ziet de pagina er anders uit.',
      ...clubs.map((v) => `${VESTIGING_LABEL[v]}: ${lesroosterUrl(v) ?? ''}`),
      `Bekijken in de app: ${link}`,
    ].join('\n\n'),
  }
}
