import { describe, expect, test } from 'vitest'
import { CLUB_PAD, isPersoneelsappHost } from './brug'
import { ONDERDELEN } from './lagen'

describe('brug naar AI Your Gym', () => {
  test('alleen fitfactorypt.nl en lokaal, nooit aiyourgym.com of een lijkend domein', () => {
    expect(isPersoneelsappHost('fitfactorypt.nl')).toBe(true)
    expect(isPersoneelsappHost('www.fitfactorypt.nl')).toBe(true)
    expect(isPersoneelsappHost('localhost:3000')).toBe(true)
    expect(isPersoneelsappHost('aiyourgym.com')).toBe(false)
    expect(isPersoneelsappHost('budel.aiyourgym.com')).toBe(false)
    expect(isPersoneelsappHost('fitfactorypt.nl.evil.com')).toBe(false)
    expect(isPersoneelsappHost('nepfitfactorypt.nl')).toBe(false)
    expect(isPersoneelsappHost(null)).toBe(false)
  })
  test('elk onderdeel heeft een plek', () => {
    expect(Object.keys(CLUB_PAD).sort()).toEqual([...ONDERDELEN].sort())
  })
})
