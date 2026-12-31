// ─── Personeelsapp: informatie lezen van fitfactory.nl (PUUR) ───────────────
// Opdracht Kane 31-12-2026: meer informatie van de website halen. Per club de
// abonnementen, tijden en voorzieningen, en voor alle clubs de veelgestelde
// vragen en de uitleg per groepsles. Altijd als platte tekst; ziet een pagina er
// anders uit dan we kennen, dan null en blijft de vorige goede versie staan.

import { tekst, type Les } from './lessen'
import { VESTIGINGEN, VESTIGING_LABEL, isVestiging } from './vestigingen'

export const WEBSLEUTELS = [...VESTIGINGEN, 'vragen', 'lessen'] as const
export type Websleutel = (typeof WEBSLEUTELS)[number]

export function isWebsleutel(v: unknown): v is Websleutel {
  return typeof v === 'string' && (WEBSLEUTELS as readonly string[]).includes(v)
}

const EIGEN_NAAM: Partial<Record<Websleutel, string>> = { boschdijk: 'eindhoven-boschdijk', tongelre: 'eindhoven-tongelre', vragen: 'contact', lessen: 'groepslessen' }
export const webUrl = (s: Websleutel): string => `https://www.fitfactory.nl/${EIGEN_NAAM[s] ?? s}/`
export const webNaam = (s: Websleutel): string => (s === 'vragen' ? 'Veelgestelde vragen' : s === 'lessen' ? 'Uitleg groepslessen' : VESTIGING_LABEL[s])

export interface Programma {
  naam: string
  extra: string | null
  /** Zoals op de website: "9,95". */
  prijs: string
  actie: string | null
  gekozen: boolean
  punten: string[]
}

export interface Clubpagina {
  adres: string
  telefoon: string
  email: string
  open: string[]
  bemand: string[]
  opmerkingen: string[]
  programmas: Programma[]
  programmaNoot: string | null
  voorzieningen: string[]
}

export interface Uitleg {
  titel: string
  /** Een regel die met "- " begint is een punt van een opsomming. */
  regels: string[]
}

/** Tijden met "tot", geen emoji, geen gedachtestreepjes en geen klemtoon-accenten (besluit Kane 29-12-2026); trema's blijven. */
export function schoon(s: string): string {
  return s.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC')
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, '')
    .replace(/(\d{1,2}):(\d{2})\s*u?\s*[\u2013-]\s*(\d{1,2})[:-](\d{2})\s*u?(?![\w])/g, '$1:$2 tot $3:$4')
    .replace(/\btussen (\d{1,2}:\d{2}) tot /g, 'tussen $1 en ')
    .replace(/\s*[\u2013\u2014]\s*/g, ', ')
    .replace(/\s+/g, ' ').trim()
}

function regelsVan(html: string): string[] {
  return html.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/g, '')
    .replace(/<(?:br|\/p|\/h\d|\/li|\/div)\b[^>]*>/g, '\n').split('\n')
    .map((r) => tekst(r)).filter((r) => r !== '')
}

/** De regels tussen de eerste regel die aan `van` voldoet en de volgende die aan `tot` voldoet. */
function tussen(regels: readonly string[], van: RegExp, tot: RegExp): string[] {
  const i = regels.findIndex((r) => van.test(r))
  if (i < 0) return []
  const rest = regels.slice(i + 1)
  const j = rest.findIndex((r) => tot.test(r))
  return j < 0 ? [] : rest.slice(0, j)
}

const uniek = (x: readonly string[]) => [...new Set(x)]
/** "FIT PROGRAMMA" en "Egym" worden "Fit programma" en "EGYM". */
function naam(s: string): string {
  const klein = s.toLowerCase().replace(/\begym\b/g, 'EGYM')
  return klein.charAt(0).toUpperCase() + klein.slice(1)
}

const PRIJS = /^(\d{1,3},\d{2})\s*\/?\s*per week$/i

/** Een blok van de abonnementen: naam, soms een tweede kopje en een actie, de prijs en dan de punten. */
function leesProgramma(blok: readonly string[]): Programma | null {
  const i = blok.findIndex((r) => PRIJS.test(r))
  if (i < 1) return null
  const boven = blok.slice(0, i).filter((r) => !/Reviews$/.test(r) && !r.startsWith('*'))
  const gekozen = boven.some((r) => /^meest gekozen$/i.test(r))
  const actie = boven.find((r) => /^actie\b/i.test(r)) ?? null
  const kop = boven.filter((r) => r !== actie && !/^meest gekozen$/i.test(r))
  // "Flex" en "Programma" staan soms op twee regels.
  const twee = /^programma$/i.test(kop[1] ?? '')
  const titel = twee ? `${kop[0]} ${kop[1]}` : kop[0]
  const punten = uniek(blok.slice(i + 1).flatMap((r) => r.split('|')).map(schoon).filter((r) => r !== ''))
  if (!titel || punten.length === 0) return null
  const extra = kop.slice(twee ? 2 : 1).map(naam).join(', ')
  return { naam: naam(schoon(titel)), extra: extra || null, prijs: (PRIJS.exec(blok[i]) as RegExpExecArray)[1], actie: actie ? schoon(actie) : null, gekozen, punten }
}

export function leesClubpagina(html: string): Clubpagina | null {
  const regels = regelsVan(html)
  const blokken: string[][] = [[]]
  const aanbod = tussen(regels, /^Onze programma/i, /^Praktische informatie$/i)
  for (const r of aanbod) {
    if (/^Direct inschrijven$/i.test(r)) blokken.push([])
    else blokken[blokken.length - 1].push(r)
  }
  // Wat na de laatste knop staat is geen abonnement.
  const programmas = blokken.slice(0, -1).map(leesProgramma)
  const noot = aanbod.find((r) => r.startsWith('*'))

  const contact = tussen(regels, /^Praktische informatie$/i, /^Openingstijden$/i)
  const email = contact.find((r) => /^[\w.-]+@fitfactory\.nl$/i.test(r))
  const telefoon = contact.find((r) => /^0[\d\s\u2013-]{8,}$/.test(r))
  const adres = contact.find((r) => /\d/.test(r) && r !== telefoon && r !== email && !/^(KVK|Fit Factory)/i.test(r))

  const tijden = tussen(regels, /^Openingstijden$/i, /^Altijd open/i)
  const b = tijden.findIndex((r) => /^Bemand/i.test(r))
  const isTijd = (r: string) => /\d:\d\d/.test(r) && !r.startsWith('*')
  const open = (b < 0 ? tijden : tijden.slice(0, b)).filter(isTijd).map(schoon)

  const begin = regels.findIndex((r) => /^Fitness (in|bij) /i.test(r))
  // Na de inleiding ("... helpen je graag ...") komen de voorzieningen, elk op een regel.
  const voorzieningen = begin < 0 ? [] : tussen(regels.slice(begin), /je graag/i, /^Onze programma/i).filter((r) => r.length <= 60 && !/^365 dagen/.test(r))

  if (!email || !telefoon || !adres || open.length === 0 || voorzieningen.length < 3 || programmas.length === 0 || programmas.some((p) => p === null)) return null
  return {
    adres: schoon(adres), telefoon: telefoon.replace(/\s*\u2013\s*/g, ' '), email: email.toLowerCase(), open,
    bemand: b < 0 ? [] : tijden.slice(b + 1).filter(isTijd).map(schoon),
    opmerkingen: tijden.filter((r) => r.startsWith('*')).map((r) => schoon(r.slice(1))),
    programmas: programmas.filter((p) => p !== null),
    programmaNoot: noot ? schoon(noot.slice(1)) : null,
    voorzieningen: uniek(voorzieningen.map(schoon)),
  }
}

/** De veelgestelde vragen onderaan de contactpagina. */
export function leesVragen(html: string): Uitleg[] | null {
  const delen = html.split(/<h2[^>]*htmega-items-hedding[^>]*>/).slice(1)
  const uit = delen.map((deel): Uitleg => {
    const [vraag, rest = ''] = deel.split('</h2>')
    const antwoord = /class="accordion-content"[^>]*>([\s\S]*?)<\/div>/.exec(rest)?.[1] ?? ''
    return { titel: schoon(tekst(vraag.replace(/<svg[\s\S]*?<\/svg>/g, ''))), regels: regelsVan(antwoord.replace(/<sup>|<\/sup>/g, '').replace(/<li[^>]*>/g, '\n- ')).map(schoon) }
  })
  return uit.length > 0 && uit.every((x) => x.titel && x.regels.length > 0) ? uit : null
}

/** De kaartjes met uitleg op de pagina Groepslessen. */
export function leesLesuitleg(html: string): Uitleg[] | null {
  const delen = html.split(/<h3[^>]*flip-box__layer__title[^>]*>/).slice(1)
  const uit = delen.map((deel): Uitleg => {
    const titel = schoon(tekst(deel.split('</h3>')[0]))
    const uitleg = /flip-box__layer__description[^>]*>([\s\S]*?)<\/div>/.exec(deel)?.[1] ?? ''
    return { titel: titel.charAt(0).toUpperCase() + titel.slice(1), regels: regelsVan(uitleg).map(schoon) }
  }).filter((x) => x.titel && x.regels.length > 0)
  return uit.length >= 3 ? uit : null
}

const kaal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Alleen de uitleg bij lessen die deze club geeft: "HIIT Fitness" hoort bij "HIIT". */
export function uitlegBij(uitleg: readonly Uitleg[], lessen: readonly Les[]): Uitleg[] {
  return uitleg.filter((u) => lessen.some((l) => kaal(l.naam).startsWith(kaal(u.titel))))
}

export function leesWebpagina(s: Websleutel, html: string): Clubpagina | Uitleg[] | null {
  return isVestiging(s) ? leesClubpagina(html) : s === 'vragen' ? leesVragen(html) : leesLesuitleg(html)
}

export function webMelding(sleutels: readonly Websleutel[], link: string): { onderwerp: string; tekst: string } {
  const namen = sleutels.map(webNaam).join(', ')
  return {
    onderwerp: `Informatie van de website niet bijgewerkt: ${namen}`,
    tekst: [
      `De informatie van fitfactory.nl over ${namen} is langer dan een dag niet bijgewerkt.`,
      'In de app staat nog de laatste goede versie. Meestal is de website niet bereikbaar, is een link veranderd of ziet de pagina er anders uit.',
      ...sleutels.map((s) => `${webNaam(s)}: ${webUrl(s)}`),
      `Bekijken in de app: ${link}`,
    ].join('\n\n'),
  }
}

