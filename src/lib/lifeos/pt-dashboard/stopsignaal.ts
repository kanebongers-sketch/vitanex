// ─── Fit Factory PT — stopsignaal: klanten die minder komen (PUUR) ──────────
// Besluit Kane 26-12-2026. Wie af en toe traint, haakt eerder af dan wie vast
// komt (onderzoek TRP 10,000, Hillsdon). Daarom op Home, in Te doen, een seintje
// zodra een actieve klant:
//  - 10 dagen geen sessie heeft gehad (bij 1x per 2 weken: 17 dagen), of
//  - twee volle weken op rij minder gebruikte sessies had dan het abonnement.
// Alleen klanten waarvan de PT'er de sessies bijhoudt (er staat er minstens een),
// zodat ontbrekende gegevens nooit een vals alarm geven. Bevroren, opgezegde en
// gestopte klanten tellen niet; challenge en coaching hebben geen vast aantal.

import { ABONNEMENT, isLopend, plusDagen, type PtKlant } from './abonnementen'
import { isBevrorenOp } from './bevriezen'
import type { DossierStand } from './dossier-opslag'
import { maandagVanDag, weekStand, type Sessie } from './sessies'

export const STIL_DAGEN = 10
export const STIL_DAGEN_TWEEWEKELIJKS = 17

export type StopSignaal =
  | { klant: PtKlant; reden: 'lang_niet'; dagen: number }
  | { klant: PtKlant; reden: 'minder'; gebruikt: [number, number]; verwacht: number }

const dagenTussen = (van: string, tot: string) => Math.round((Date.parse(`${tot}T12:00:00Z`) - Date.parse(`${van}T12:00:00Z`)) / 86_400_000)

function signaalVoor(k: PtKlant, sessies: readonly Sessie[], laatsteLogboek: string | null, vandaag: string): StopSignaal | null {
  const perWeek = ABONNEMENT[k.abonnement].sessiesPerWeek
  if (perWeek === 0 || k.status !== 'actief' || !isLopend(k, vandaag) || isBevrorenOp(k, vandaag)) return null
  const eigen = sessies.filter((s) => s.klantId === k.id && s.datum <= vandaag)
  if (eigen.length === 0 && laatsteLogboek === null) return null
  const grens = perWeek < 1 ? STIL_DAGEN_TWEEWEKELIJKS : STIL_DAGEN
  if (dagenTussen(k.startdatum, vandaag) < grens) return null

  const gegeven = eigen.filter((s) => s.uitkomst === 'gegeven').map((s) => s.datum)
  const eerste = [...eigen.map((s) => s.datum), ...(laatsteLogboek ? [laatsteLogboek] : [])].sort()[0]
  const laatste = [...gegeven, ...(laatsteLogboek ? [laatsteLogboek] : [])].sort().at(-1) ?? null
  const sinds = laatste ?? eerste
  const dagen = dagenTussen(sinds, vandaag)
  if (dagen >= grens) return { klant: k, reden: 'lang_niet', dagen }

  if (perWeek < 1) return null
  const dezeWeek = maandagVanDag(vandaag)
  const weken = [plusDagen(dezeWeek, -14), plusDagen(dezeWeek, -7)]
  // Alleen weken waarin de PT'er al sessies bijhield, en waarin de klant de hele week liep.
  if (eigen.length === 0 || weken[0] < maandagVanDag(eerste) || weken[0] < k.startdatum) return null
  const standen = weken.map((m) => weekStand(k, eigen, m))
  if (standen.some((s) => s.verwacht === 0)) return null
  if (standen.every((s) => s.gebruikt < s.verwacht)) return { klant: k, reden: 'minder', gebruikt: [standen[0].gebruikt, standen[1].gebruikt], verwacht: perWeek }
  return null
}

/** De klanten met een stopsignaal, langst stil eerst. */
export function stopSignalen(klanten: readonly PtKlant[], sessies: readonly Sessie[], stand: ReadonlyMap<string, DossierStand>, vandaag: string): StopSignaal[] {
  return klanten
    .flatMap((k) => signaalVoor(k, sessies, stand.get(k.id)?.laatsteSessie ?? null, vandaag) ?? [])
    .sort((a, b) => (b.reden === 'lang_niet' ? b.dagen : 0) - (a.reden === 'lang_niet' ? a.dagen : 0) || a.klant.naam.localeCompare(b.klant.naam, 'nl'))
}

export function stopSignaalTekst(s: StopSignaal): string {
  if (s.reden === 'lang_niet') return `Al ${s.dagen} dagen geen sessie. Even bellen of appen?`
  return `Twee weken op rij minder dan ${s.verwacht}x: ${s.gebruikt[0]} en ${s.gebruikt[1]} sessies. Even vragen hoe het gaat?`
}
