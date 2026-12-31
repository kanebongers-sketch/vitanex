import { describe, expect, it } from 'vitest'
import { magOpnieuw } from './beheerder-terug'

describe('magOpnieuw', () => {
  it('alleen op de testomgeving', () => {
    expect(magOpnieuw('/testomgeving', null, 0)).toBe(true)
    expect(magOpnieuw('/testomgeving/budel/taken', null, 0)).toBe(true)
    for (const pad of ['/', '/joey', '/testomgevingen', null]) expect(magOpnieuw(pad, null, 0)).toBe(false)
  })
  it('hooguit een keer per minuut', () => {
    expect(magOpnieuw('/testomgeving', '1000', 30_000)).toBe(false)
    expect(magOpnieuw('/testomgeving', '1000', 62_000)).toBe(true)
    expect(magOpnieuw('/testomgeving', 'kapot', 0)).toBe(true)
  })
})
