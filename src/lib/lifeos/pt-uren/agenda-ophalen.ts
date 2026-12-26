// ─── Fit Factory PT — de agenda "Fit Factory Personal Training" lezen (SERVER-ONLY)
// Leest met de Google-koppeling van LifeOS (het account van Kane) de afspraken uit
// de gedeelde PT-agenda. Alleen lezen: de app schrijft nooit in deze agenda.
//
// Zuinig met Google: de gevonden agenda blijft tien minuten bewaard en de afspraken
// per periode vijf minuten, zodat een team dat tegelijk de pagina opent een vraag
// deelt. De regels (titel, periode, tellen) staan puur en getest in `uren.ts`.

import type { SupabaseClient } from '@supabase/supabase-js'
import { haalEvents, haalKalenders, type GoogleAfspraak } from '@/lib/lifeos/agenda/google'
import { geldigToken } from '@/lib/lifeos/agenda/koppeling'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { ophaalVenster, PT_AGENDA_NAAM, type AgendaRegel, type Periode } from './uren'

const AGENDA_MS = 10 * 60_000
const AFSPRAKEN_MS = 5 * 60_000
const MISLUKT_MS = 60_000

export type AgendaUitkomst =
  | { staat: 'ok'; regels: AgendaRegel[] }
  /** LifeOS is niet (meer) aan Google gekoppeld. */
  | { staat: 'niet_gekoppeld' }
  /** De agenda met deze naam staat niet in de lijst van het gekoppelde account. */
  | { staat: 'geen_agenda' }
  | { staat: 'fout' }

const agendaCache = new Map<string, { tot: number; id: Promise<string | null> }>()
const afsprakenCache = new Map<string, { tot: number; uit: Promise<AgendaUitkomst> }>()

const TIJD = new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit', hour12: false })

function tijd(d: Date): string {
  return TIJD.format(d).replace('.', ':')
}

/** Een Google-afspraak als regel voor het urenoverzicht (Nederlandse tijd). */
export function naarRegel(e: GoogleAfspraak): AgendaRegel {
  const heeftTijd = !e.heleDag && e.eindOp !== null
  return {
    id: e.externId,
    titel: e.titel ?? '',
    datum: dagSleutelNl(e.startOp),
    van: heeftTijd ? tijd(e.startOp) : null,
    tot: heeftTijd && e.eindOp ? tijd(e.eindOp) : null,
    minuten: heeftTijd && e.eindOp ? Math.max(0, Math.round((e.eindOp.getTime() - e.startOp.getTime()) / 60_000)) : 0,
  }
}

function gewoon(t: string): string {
  return t.trim().toLowerCase()
}

async function zoekAgenda(token: string): Promise<string | null> {
  const lijst = await haalKalenders(token)
  if (lijst.staat !== 'ok') throw new Error(`agendalijst: ${lijst.staat}`)
  return lijst.kalenders.find((k) => gewoon(k.naam) === gewoon(PT_AGENDA_NAAM))?.id ?? null
}

function agendaId(userId: string, token: string): Promise<string | null> {
  const nu = Date.now()
  const bestaand = agendaCache.get(userId)
  if (bestaand && bestaand.tot > nu) return bestaand.id
  const regel = { tot: nu + AGENDA_MS, id: Promise.resolve<string | null>(null) }
  regel.id = zoekAgenda(token).catch((fout: unknown) => {
    regel.tot = Date.now() + MISLUKT_MS
    throw fout
  })
  agendaCache.set(userId, regel)
  return regel.id
}

function vanDag(dag: string): Date {
  // Middernacht UTC van die dag; het venster heeft al een dag marge aan beide kanten.
  return new Date(`${dag}T00:00:00Z`)
}

async function lees(admin: SupabaseClient, userId: string, periode: Periode): Promise<AgendaUitkomst> {
  const token = await geldigToken(admin, userId)
  if (token.staat === 'niet_gekoppeld') return { staat: 'niet_gekoppeld' }
  if (token.staat !== 'ok') return { staat: 'fout' }
  const id = await agendaId(userId, token.toegangstoken)
  if (!id) return { staat: 'geen_agenda' }
  const venster = ophaalVenster(periode)
  const uit = await haalEvents(token.toegangstoken, vanDag(venster.van), vanDag(venster.tot), id)
  if (uit.staat !== 'ok') return { staat: 'fout' }
  return { staat: 'ok', regels: uit.events.map(naarRegel) }
}

/** De afspraken uit de PT-agenda rond deze periode. Gooit nooit. */
export function haalPtAgenda(admin: SupabaseClient, userId: string, periode: Periode): Promise<AgendaUitkomst> {
  const sleutel = `${userId}:${periode.van}`
  const nu = Date.now()
  const bestaand = afsprakenCache.get(sleutel)
  if (bestaand && bestaand.tot > nu) return bestaand.uit
  const regel = { tot: nu + AFSPRAKEN_MS, uit: Promise.resolve<AgendaUitkomst>({ staat: 'fout' }) }
  regel.uit = lees(admin, userId, periode)
    .then((u) => {
      if (u.staat !== 'ok') regel.tot = Date.now() + MISLUKT_MS
      return u
    })
    .catch((fout: unknown) => {
      console.error('[pt-uren] agenda lezen mislukt', fout instanceof Error ? fout.message : 'onbekend')
      regel.tot = Date.now() + MISLUKT_MS
      return { staat: 'fout' } as const
    })
  afsprakenCache.set(sleutel, regel)
  return regel.uit
}
