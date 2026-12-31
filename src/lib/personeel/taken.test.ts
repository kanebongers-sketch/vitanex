import { describe, expect, it } from 'vitest'
import { dagenVanWeek } from './tijd'
import {
  NAAM_BLIJFT_MS, afsluitStand, afvinkingUitRij, aanDeBeurt, kortWie, naamVerlopen, normPerWeek, opMoment, poetsPlan, ritme, tellerStanden, tellerVan,
  taakUitRij, takenDag, takenVanVandaag, weekTeller, type Afvinking, type Taak,
} from './taken'

// Week 42 van 2026: maandag 12 t/m zondag 18 oktober.
const WEEK = dagenVanWeek('2026-10-12')
const ALLE = [1, 2, 3, 4, 5, 6, 7]

function taak(id: string, extra: Partial<Taak> = {}): Taak {
  return { id, vestiging: 'budel', titel: id, uitleg: null, soort: 'dagelijks', dagen: ALLE, minPerWeek: null, indienNodig: false, moment: 'vrij', volgorde: 0, ...extra }
}
const vink = (taakId: string, datum: string): Afvinking => ({ taakId, datum, door: 'Lynn Maas', medewerkerId: null, gedaanOp: `${datum}T09:00:00Z` })

const balie = taak('balie')
const sauna = taak('sauna', { dagen: [1, 3, 5] })
const stofzuigen = taak('stofzuigen', { soort: 'poets', minPerWeek: 3 })
const ramen = taak('ramen', { soort: 'poets', dagen: [], indienNodig: true })
const deur = taak('deur', { soort: 'afsluiten', moment: 'afsluiten' })

describe('ritme en norm', () => {
  it('dag, week of vrij', () => {
    expect([ritme(balie), ritme(stofzuigen), ritme(ramen)]).toEqual(['dag', 'week', 'vrij'])
    expect([normPerWeek(balie), normPerWeek(sauna), normPerWeek(stofzuigen), normPerWeek(ramen)]).toEqual([7, 3, 3, null])
  })
  it('een dagtaak is alleen op zijn eigen dagen aan de beurt', () => {
    expect(aanDeBeurt(sauna, '2026-10-12')).toBe(true)
    expect(aanDeBeurt(sauna, '2026-10-13')).toBe(false)
    expect(aanDeBeurt(stofzuigen, '2026-10-12')).toBe(false)
  })
})

describe('twee tellers', () => {
  it('dagelijks en afsluiten samen, het poetsrooster apart, tenzij de clubmanager anders kiest', () => {
    expect([balie, deur, stofzuigen].map(tellerVan)).toEqual(['dagelijks', 'dagelijks', 'poets'])
    const alles = taak('toestellen', { soort: 'poets', minPerWeek: 7 })
    const tel = (taken: Taak[]) => tellerStanden(takenVanVandaag(taken, [vink('balie', '2026-10-14')], WEEK, '2026-10-14'))
    expect(tel([balie, deur, alles, ramen])).toEqual({ dagelijks: { af: 1, totaal: 2 }, poets: { af: 0, totaal: 1 } })
    expect(tel([balie, { ...deur, teller: 'poets' }, alles])).toEqual({ dagelijks: { af: 1, totaal: 1 }, poets: { af: 0, totaal: 2 } })
  })
})

describe('rijen uit de database', () => {
  it('een taak zonder dagen en minimum is indien nodig', () => {
    const t = taakUitRij({ id: 'x', vestiging: 'budel', titel: 'Ramen', soort: 'poets', dagen: [], min_per_week: null, indien_nodig: false })
    expect(t).toMatchObject({ indienNodig: true, minPerWeek: null, moment: 'vrij' })
  })
  it('onbruikbare rijen vallen weg', () => {
    expect(taakUitRij({ id: 'x', vestiging: 'eindhoven', titel: 'A' })).toBeNull()
    expect(afvinkingUitRij({ taak_id: 'x', datum: '2026-10-12' })).toBeNull()
    expect(afvinkingUitRij({ taak_id: 'x', datum: '2026-10-12', gedaan_op: '2026-10-12T08:00:00Z' })).toMatchObject({ door: '?', medewerkerId: null })
  })
})

describe('weekTeller', () => {
  it('weektaak: gehaald, bezig of achter', () => {
    const drie = ['2026-10-12', '2026-10-13', '2026-10-14'].map((d) => vink('stofzuigen', d))
    expect(weekTeller(stofzuigen, drie, WEEK, '2026-10-14')).toEqual({ gedaan: 3, minimum: 3, status: 'gehaald' })
    expect(weekTeller(stofzuigen, [], WEEK, '2026-10-14')).toMatchObject({ status: 'bezig' })
    expect(weekTeller(stofzuigen, [], WEEK, '2026-10-16')).toMatchObject({ status: 'achter' })
    expect(weekTeller(stofzuigen, [], WEEK, '2026-10-20')).toMatchObject({ status: 'achter' })
  })
  it('dagtaak: achter zodra een vaste dag gemist is', () => {
    expect(weekTeller(sauna, [vink('sauna', '2026-10-12')], WEEK, '2026-10-14')).toMatchObject({ status: 'bezig' })
    expect(weekTeller(sauna, [], WEEK, '2026-10-13')).toMatchObject({ status: 'achter' })
    const alle = ['2026-10-12', '2026-10-14', '2026-10-16'].map((d) => vink('sauna', d))
    expect(weekTeller(sauna, alle, WEEK, '2026-10-17')).toEqual({ gedaan: 3, minimum: 3, status: 'gehaald' })
  })
  it('indien nodig is vrij', () => {
    expect(weekTeller(ramen, [vink('ramen', '2026-10-12')], WEEK, '2026-10-14')).toEqual({ gedaan: 1, minimum: null, status: 'vrij' })
  })
})

describe('takenVanVandaag', () => {
  const taken = [balie, sauna, stofzuigen, ramen, deur]

  it('dinsdag: geen sauna, wel de rest', () => {
    const items = takenVanVandaag(taken, [], WEEK, '2026-10-13')
    expect(items.map((i) => `${i.taak.id}:${i.soort}`)).toEqual(['balie:verplicht', 'ramen:optioneel', 'deur:verplicht'])
  })
  it('een gehaalde weektaak verdwijnt, tenzij hij vandaag gedaan is', () => {
    const v = ['2026-10-12', '2026-10-13', '2026-10-14'].map((d) => vink('stofzuigen', d))
    expect(takenVanVandaag([stofzuigen], v.slice(0, 3), WEEK, '2026-10-15')).toEqual([])
    expect(takenVanVandaag([stofzuigen], v, WEEK, '2026-10-14')[0]).toMatchObject({ soort: 'verplicht', afgevinkt: { datum: '2026-10-14' } })
  })
  it('een weektaak staat alleen op zijn eigen dagen op de lijst', () => {
    // 3x per week: ma, wo, vr.
    const op = (dag: string, v: Afvinking[] = []) => takenVanVandaag([stofzuigen], v, WEEK, dag).length
    expect(WEEK.map((d) => op(d))).toEqual([1, 0, 1, 0, 1, 1, 1]) // in het weekend is het anders niet meer te halen
    const maWo = [vink('stofzuigen', '2026-10-12'), vink('stofzuigen', '2026-10-14')]
    expect(['2026-10-15', '2026-10-16', '2026-10-17'].map((d) => op(d, maWo))).toEqual([0, 1, 0])
    // Dinsdag alvast gedaan: woensdag niet nog een keer.
    expect(op('2026-10-14', [vink('stofzuigen', '2026-10-12'), vink('stofzuigen', '2026-10-13')])).toBe(0)
  })
  it('de tellers tellen alles wat vandaag op de lijst staat en wat daarvan af is', () => {
    const open = (items: Parameters<typeof tellerStanden>[0]) => Object.values(tellerStanden(items)).reduce((n, t) => n + t.totaal - t.af, 0)
    expect(open(takenVanVandaag(taken, [], WEEK, '2026-10-12'))).toBe(4)
    expect(open(takenVanVandaag(taken, [vink('balie', '2026-10-12')], WEEK, '2026-10-12'))).toBe(3)
  })
  it('afsluitStand', () => {
    expect(afsluitStand(takenVanVandaag(taken, [vink('deur', '2026-10-13')], WEEK, '2026-10-13'))).toEqual({ klaar: 1, totaal: 1 })
  })
})

describe('poetsPlan', () => {
  const lijst = [3, 3, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1].map((n, i) => taak(`p${i}`, { soort: 'poets', minPerWeek: n, volgorde: i }))
  it('iedere taak krijgt zijn aantal beurten, gelijk verdeeld over de dagen', () => {
    const plan = poetsPlan([...lijst, ramen, balie])
    expect(plan.size).toBe(lijst.length)
    for (const t of lijst) expect(new Set(plan.get(t.id)).size).toBe(t.minPerWeek)
    const perDag = ALLE.map((d) => [...plan.values()].filter((x) => x.includes(d)).length)
    expect(Math.min(...perDag)).toBeGreaterThanOrEqual(3)
    expect(Math.max(...perDag)).toBeLessThanOrEqual(5)
  })
  it('de volgorde van de lijst of een andere club verandert niets', () => {
    const plan = poetsPlan(lijst)
    expect(poetsPlan([...lijst].reverse())).toEqual(new Map([...plan].reverse()))
    expect(poetsPlan([...lijst.map((t) => ({ ...t, id: `x${t.id}`, vestiging: 'someren' as const })), ...lijst]).get('p4')).toEqual(plan.get('p4'))
  })
  it('elke dag kan', () => {
    expect(poetsPlan([taak('x', { minPerWeek: 7 })]).get('x')).toEqual(ALLE)
  })
})

describe('tonen', () => {
  it('kortWie', () => {
    expect([kortWie('Lynn Maas'), kortWie('kane'), kortWie('LM'), kortWie(' ')]).toEqual(['LM', 'KA', 'LM', '?'])
  })
})

describe('opMoment', () => {
  it('ochtend eerst, afsluiten laatst, dan volgorde', () => {
    const t = [taak('c', { moment: 'afsluiten' }), taak('b', { moment: 'middag' }), taak('a2', { moment: 'ochtend', volgorde: 2 }), taak('a1', { moment: 'ochtend', volgorde: 1 })]
    expect(opMoment(t).map((x) => x.id)).toEqual(['a1', 'a2', 'b', 'c'])
  })
})

describe('de dag van de takenlijst', () => {
  it('tot 04:00 hoort afsluiten nog bij de vorige dag, winter en zomer', () => {
    expect(takenDag(new Date('2026-12-30T22:59:00Z'))).toBe('2026-12-30')
    expect(takenDag(new Date('2026-12-30T23:30:00Z'))).toBe('2026-12-30')
    expect(takenDag(new Date('2026-12-31T02:59:00Z'))).toBe('2026-12-30')
    expect(takenDag(new Date('2026-12-31T03:00:00Z'))).toBe('2026-12-31')
    expect(takenDag(new Date('2026-07-01T01:59:00Z'))).toBe('2026-06-30')
    expect(takenDag(new Date('2026-07-01T02:00:00Z'))).toBe('2026-07-01')
  })
  it('over het jaar heen', () => {
    expect(takenDag(new Date('2027-01-01T01:00:00Z'))).toBe('2026-12-31')
  })
})

describe('een nieuwe taak', () => {
  const nieuw = taak('nieuw', { sinds: '2026-10-14' })
  it('leest de Nederlandse dag van aanmaken', () => {
    expect(taakUitRij({ id: 'x', vestiging: 'budel', titel: 'A', dagen: [1], aangemaakt_op: '2026-10-13T22:30:00Z' })).toMatchObject({ sinds: '2026-10-14' })
    expect(taakUitRij({ id: 'x', vestiging: 'budel', titel: 'A', dagen: [1] })).toMatchObject({ sinds: null })
  })
  it('loopt niet achter op de dag van aanmaken of daarvoor, wel vanaf de dag erna', () => {
    expect(weekTeller(nieuw, [], WEEK, '2026-10-15').status).toBe('bezig')
    expect(weekTeller(nieuw, [], WEEK, '2026-10-16').status).toBe('achter')
  })
  it('een weektaak van halverwege de week loopt die week niet achter', () => {
    expect(weekTeller({ ...stofzuigen, sinds: '2026-10-16' }, [], WEEK, '2026-10-17').status).toBe('bezig')
    expect(weekTeller({ ...stofzuigen, sinds: '2026-10-11' }, [], WEEK, '2026-10-17').status).toBe('achter')
  })
})

describe('de naam op de clubcomputer', () => {
  it('verdwijnt na 10 minuten zonder gebruik, en als onbekend is wanneer', () => {
    expect(naamVerlopen(1000, 1000 + NAAM_BLIJFT_MS - 1)).toBe(false)
    expect(naamVerlopen(1000, 1000 + NAAM_BLIJFT_MS)).toBe(true)
    expect(naamVerlopen(null, 5)).toBe(true)
  })
})
