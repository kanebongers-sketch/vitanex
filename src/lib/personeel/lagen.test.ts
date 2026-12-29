import { describe, expect, test } from 'vitest'
import { LAGEN, ONDERDELEN, isLaag, isOnderdeel, onderdelenVan, zietOnderdeel } from './lagen'
import { PT_CLUB, VESTIGINGEN, VESTIGING_LABEL, vestigingenVanClub } from './vestigingen'
import { CLUBS } from '@/lib/lifeos/pt-dashboard/clubs'

describe('vestigingen', () => {
  test('8 vestigingen, Eindhoven als Boschdijk en Tongelre', () => {
    expect(VESTIGINGEN).toHaveLength(8)
    expect(vestigingenVanClub('eindhoven')).toEqual(['boschdijk', 'tongelre'])
    expect(VESTIGING_LABEL.tongelre).toBe('Eindhoven Tongelre')
  })
  test('elke PT-club heeft minstens een vestiging', () => {
    for (const c of CLUBS) expect(vestigingenVanClub(c).length).toBeGreaterThan(0)
    expect(new Set(Object.values(PT_CLUB)).size).toBe(CLUBS.length)
  })
})

describe('lagen', () => {
  test('regio ziet alles', () => {
    expect(onderdelenVan('regio')).toEqual([...ONDERDELEN])
  })
  test('beheer alleen voor regio', () => {
    for (const l of LAGEN) expect(zietOnderdeel(l, 'beheer')).toBe(l === 'regio')
  })
  test('de clubcomputer ziet geen uren, PT, ziekte, team of beheer', () => {
    for (const o of ['uren', 'pt', 'afwezig', 'team', 'vestigingen', 'beheer'] as const) expect(zietOnderdeel('clubcomputer', o)).toBe(false)
    expect(onderdelenVan('clubcomputer')).toEqual(['rooster', 'taken', 'notities', 'smartcom'])
  })
  test('iedereen ziet Smartcom', () => {
    for (const l of LAGEN) expect(zietOnderdeel(l, 'smartcom')).toBe(true)
  })
  test('trainer ziet geen team, vestigingen of beheer', () => {
    expect(onderdelenVan('trainer')).toEqual(['rooster', 'uren', 'taken', 'notities', 'smartcom', 'pt', 'afwezig'])
  })
  test('lezers', () => {
    expect(isLaag('regio')).toBe(true)
    expect(isLaag('eigenaar')).toBe(false)
    expect(isOnderdeel('smartcom')).toBe(true)
    expect(isOnderdeel('lifeos')).toBe(false)
  })
})

describe('adressen', () => {
  test('leesLaag en testPad', async () => {
    const { leesLaag, testPad } = await import('./lagen')
    expect(leesLaag(undefined)).toBe('regio')
    expect(leesLaag(['trainer'])).toBe('trainer')
    expect(leesLaag('hacker')).toBe('regio')
    expect(testPad(null, 'regio')).toBe('/testomgeving')
    expect(testPad('uren', 'clubmanager')).toBe('/testomgeving/uren?als=clubmanager')
  })
})
