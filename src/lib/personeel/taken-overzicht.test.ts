import { describe, expect, it } from 'vitest'
import { dagenVanWeek } from './tijd'
import type { Afvinking, Taak } from './taken'
import { achterstand, historie, vorigeMaandagen, weekScore } from './taken-overzicht'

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
  it('een nieuwe taak telt pas mee vanaf de dag erna', () => {
    const nieuw = taak('nieuw', { sinds: '2026-10-14' })
    expect(achterstand([nieuw], [], WEEK, '2026-10-17')[0].gemisteDagen).toEqual(['2026-10-15', '2026-10-16'])
    expect(weekScore([nieuw], [], WEEK, '2026-10-15')).toBeNull()
    const [h] = historie([nieuw], [], ['2026-10-05', '2026-10-12'])
    expect(h.perWeek).toEqual([null, 0])
  })
})
