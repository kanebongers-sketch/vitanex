// ─── Personeelsapp: taken, het overzicht (PUUR) ─────────────────────────────
// Voor de clubmanager en de regiomanager: wat is er niet gedaan, hoe ging het
// de laatste weken en hoeveel procent is af. Een nieuwe taak telt pas mee vanaf
// de dag na het aanmaken (`teltMee`), een weektaak vanaf de eerste hele week.

import { afvinkIndex, heleWeek, normPerWeek, ritme, telGedaan, teltMee, vakSleutel, weekTeller, type Afvinking, type Taak } from './taken'
import { dagenVanWeek, plusDagen } from './tijd'

export interface AchterstandRegel {
  taak: Taak
  /** Dagtaken: de vaste dagen voor vandaag zonder vinkje. */
  gemisteDagen: string[]
  /** Hoeveel keer er te weinig is gedaan. */
  tekort: number
  /** De week is voorbij: niet meer in te halen. */
  definitief: boolean
}

/** Wat er deze week niet gedaan is. Vandaag telt nog niet als gemist; taken indien nodig nooit. */
export function achterstand(taken: readonly Taak[], afvinkingen: readonly Afvinking[], dagen: readonly string[], vandaag: string): AchterstandRegel[] {
  const index = afvinkIndex(afvinkingen)
  const voorbij = dagen.every((d) => d < vandaag)
  const uit: AchterstandRegel[] = []
  for (const taak of taken) {
    const r = ritme(taak)
    if (r === 'dag') {
      const gemisteDagen = dagen.filter((d) => d < vandaag && teltMee(taak, d) && !index.has(vakSleutel(taak.id, d)))
      if (gemisteDagen.length > 0) uit.push({ taak, gemisteDagen, tekort: gemisteDagen.length, definitief: true })
    } else if (r === 'week') {
      const t = weekTeller(taak, afvinkingen, dagen, vandaag)
      if (t.status === 'achter' && t.minimum !== null) uit.push({ taak, gemisteDagen: [], tekort: t.minimum - t.gedaan, definitief: voorbij })
    }
  }
  return uit
}

export interface TaakHistorie {
  taak: Taak
  /** Per week hoe vaak gedaan; null = de taak bestond toen nog niet (de hele week). */
  perWeek: (number | null)[]
  norm: number | null
  wekenGehaald: number
  /** Gedaan gedeeld door nodig (0 tot 1); null = geen minimum of nog niets te tellen. */
  score: number | null
}

/** Gedaan en nodig in een week; null = deze week telt niet mee voor deze taak. */
function weekStand(taak: Taak, afvinkingen: readonly Afvinking[], dagen: readonly string[]): { gedaan: number; nodig: number } | null {
  if (ritme(taak) !== 'dag') return heleWeek(taak, dagen) ? { gedaan: telGedaan(taak.id, afvinkingen, dagen), nodig: normPerWeek(taak) ?? 0 } : null
  // Een dagtaak telt alleen op zijn eigen dagen mee: extra vinkjes vullen geen gemiste dag.
  const eigen = dagen.filter((d) => teltMee(taak, d))
  return eigen.length === 0 ? null : { gedaan: telGedaan(taak.id, afvinkingen, eigen), nodig: eigen.length }
}

/** Per taak hoe vaak gedaan per week tegenover het minimum. */
export function historie(taken: readonly Taak[], afvinkingen: readonly Afvinking[], maandagen: readonly string[]): TaakHistorie[] {
  const weken = maandagen.map(dagenVanWeek)
  return taken.map((taak) => {
    const norm = normPerWeek(taak)
    const standen = weken.map((dagen) => weekStand(taak, afvinkingen, dagen))
    const echt = standen.flatMap((s) => (s ? [s] : []))
    const nodig = echt.reduce((n, s) => n + s.nodig, 0)
    const gedaan = echt.reduce((n, s) => n + Math.min(s.gedaan, s.nodig), 0)
    return {
      taak, norm, perWeek: standen.map((s) => s?.gedaan ?? null),
      wekenGehaald: norm === null ? 0 : echt.filter((s) => s.gedaan >= s.nodig).length,
      score: norm === null || nodig === 0 ? null : gedaan / nodig,
    }
  })
}

/** De maandagen van de n volle weken voor de week van `maandag`, oudste eerst. */
export function vorigeMaandagen(maandag: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => plusDagen(maandag, -7 * (n - i)))
}

/**
 * Hoeveel van wat er tot en met gisteren moest, is gedaan (0 tot 1): voor de
 * regiomanager per vestiging. Weektaken tellen pas mee als de week voorbij is
 * of het minimum gehaald is; null = er moest nog niets.
 */
export function weekScore(taken: readonly Taak[], afvinkingen: readonly Afvinking[], dagen: readonly string[], vandaag: string): number | null {
  const index = afvinkIndex(afvinkingen)
  const voorbij = dagen.every((d) => d < vandaag)
  let nodig = 0
  let gedaan = 0
  for (const taak of taken) {
    const r = ritme(taak)
    if (r === 'dag') {
      const moest = dagen.filter((d) => d < vandaag && teltMee(taak, d))
      nodig += moest.length
      gedaan += moest.filter((d) => index.has(vakSleutel(taak.id, d))).length
    } else if (r === 'week') {
      const min = taak.minPerWeek ?? 1
      const keer = Math.min(min, telGedaan(taak.id, afvinkingen, dagen))
      if ((voorbij && heleWeek(taak, dagen)) || keer >= min) {
        nodig += min
        gedaan += keer
      }
    }
  }
  return nodig === 0 ? null : gedaan / nodig
}
