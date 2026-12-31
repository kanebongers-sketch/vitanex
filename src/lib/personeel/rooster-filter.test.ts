import { expect, it } from 'vitest'
import type { WeekDienst } from './rooster'
import { filterDiensten, leesFilter, wisselFilter } from './rooster-filter'

const d = (id: string, medewerkerId: string | null): WeekDienst => ({ id, vestiging: 'someren', datum: '2026-12-28', begin: '09:00', eind: '12:00', medewerkerId, status: 'gepland', uursoort: 'werk', notitie: null, demo: false })
const lijst = [d('1', 'a'), d('2', 'b'), d('3', null)]
const ids = (f: readonly string[]) => filterDiensten(lijst, f).map((x) => x.id)

it('filtert op een of meer personen en op open diensten', () => {
  expect(ids([])).toEqual(['1', '2', '3'])
  expect(ids(['a'])).toEqual(['1'])
  expect(ids(['a', 'b'])).toEqual(['1', '2'])
  expect(ids(['open'])).toEqual(['3'])
})
it('neemt alleen kiesbare personen uit het adres over', () => {
  expect(leesFilter('b,x,open,a', ['a', 'b'])).toEqual(['a', 'b', 'open'])
  expect(leesFilter('x', ['a'])).toEqual([])
  expect(leesFilter(['a'], ['a'])).toEqual([])
})
it('aan en uit', () => {
  expect(wisselFilter(['a'], 'b')).toEqual(['a', 'b'])
  expect(wisselFilter(['a', 'b'], 'a')).toEqual(['b'])
})
