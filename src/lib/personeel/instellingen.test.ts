import { describe, expect, it } from 'vitest'
import { leesUit, schakel, staatUit } from './instellingen'

describe('instellingen per club', () => {
  it('leest alleen bekende clubs en onderdelen die uit mogen', () => {
    expect(leesUit([{ vestiging: 'someren', onderdelen_uit: ['notities', 'uren', 'beheer', 'x'] }, { vestiging: 'nergens', onderdelen_uit: ['taken'] }, { vestiging: 'budel' }])).toEqual({ someren: ['notities'] })
  })
  it('geldt alleen voor die ene club, het overzicht heeft altijd alles', () => {
    const uit = leesUit([{ vestiging: 'someren', onderdelen_uit: ['notities'] }])
    expect(staatUit(uit, 'someren', 'notities')).toBe(true)
    expect(staatUit(uit, 'budel', 'notities')).toBe(false)
    expect(staatUit(uit, null, 'notities')).toBe(false)
    expect(staatUit(uit, 'someren', null)).toBe(false)
    expect(staatUit(undefined, 'someren', 'notities')).toBe(false)
  })
  it('een vinkje raakt alleen dat onderdeel', () => {
    expect(schakel(['notities'], 'rooster', false)).toEqual(['rooster', 'notities'])
    expect(schakel(['rooster', 'notities'], 'rooster', true)).toEqual(['notities'])
    expect(schakel(['notities'], 'notities', false)).toEqual(['notities'])
  })
})
