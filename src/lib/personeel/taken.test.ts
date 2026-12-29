import { describe, expect, it } from 'vitest'
import { dagenVanWeek } from './tijd'
import {
  achterstand, afsluitStand, afvinkingUitRij, aanDeBeurt, historie, kortWie, moetVandaag, normPerWeek, opMoment, ritme,
  taakUitRij, takenVanVandaag, vorigeMaandagen, weekScore, weekTeller, type Afvinking, type Taak,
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
    expect(items.map((i) => `${i.taak.id}:${i.soort}`)).toEqual(['balie:verplicht', 'stofzuigen:verplicht', 'ramen:optioneel', 'deur:verplicht'])
  })
  it('een gehaalde weektaak verdwijnt, tenzij hij vandaag gedaan is', () => {
    const v = ['2026-10-12', '2026-10-13', '2026-10-14'].map((d) => vink('stofzuigen', d))
    expect(takenVanVandaag([stofzuigen], v.slice(0, 3), WEEK, '2026-10-15')).toEqual([])
    expect(takenVanVandaag([stofzuigen], v, WEEK, '2026-10-14')[0]).toMatchObject({ soort: 'verplicht', afgevinkt: { datum: '2026-10-14' } })
  })
  it('moetVandaag telt een weektaak met speling niet mee', () => {
    expect(moetVandaag(takenVanVandaag(taken, [], WEEK, '2026-10-13'))).toBe(2)
    expect(moetVandaag(takenVanVandaag(taken, [], WEEK, '2026-10-17'))).toBe(3)
  })
  it('afsluitStand', () => {
    expect(afsluitStand(takenVanVandaag(taken, [vink('deur', '2026-10-13')], WEEK, '2026-10-13'))).toEqual({ klaar: 1, totaal: 1 })
  })
})

describe('overzicht', () => {
  it('achterstand: gemiste vaste dagen en weektaken die achter lopen', () => {
    const v = [vink('balie', '2026-10-12'), vink('sauna', '2026-10-12')]
    const r = achterstand([balie, sauna, stofzuigen, ramen], v, WEEK, '2026-10-17')
    expect(r.map((x) => [x.taak.id, x.tekort, x.definitief])).toEqual([['balie', 4, true], ['sauna', 2, true], ['stofzuigen', 3, false]])
    expect(r[1].gemisteDagen).toEqual(['2026-10-14', '2026-10-16'])
  })
  it('historie telt dagtaken alleen op hun eigen dagen', () => {
    const v = ['2026-10-12', '2026-10-13', '2026-10-14'].map((d) => vink('sauna', d))
    const [h] = historie([sauna], v, ['2026-10-05', '2026-10-12'])
    expect(h.perWeek).toEqual([0, 2])
    expect(h.score).toBeCloseTo(2 / 6)
    expect(h.wekenGehaald).toBe(0)
  })
  it('vorigeMaandagen', () => {
    expect(vorigeMaandagen('2026-10-12', 2)).toEqual(['2026-09-28', '2026-10-05'])
  })
  it('weekScore telt tot en met gisteren', () => {
    expect(weekScore([balie], [], WEEK, '2026-10-12')).toBeNull()
    expect(weekScore([balie], [vink('balie', '2026-10-12')], WEEK, '2026-10-14')).toBe(0.5)
    expect(weekScore([stofzuigen], [vink('stofzuigen', '2026-10-12')], WEEK, '2026-10-14')).toBeNull()
    expect(weekScore([stofzuigen], [vink('stofzuigen', '2026-10-12')], WEEK, '2026-10-20')).toBeCloseTo(1 / 3)
  })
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
