import { describe, expect, test } from 'vitest'
import { LAGEN, ONDERDEEL, ONDERDELEN, isLaag, isOnderdeel, onderdelenVan, zietOnderdeel } from './lagen'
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
  test('PT is een extra recht boven trainer, zonder dat recht ziet een trainer het niet', () => {
    expect(zietOnderdeel('trainer', 'pt')).toBe(false)
    expect(zietOnderdeel('trainer', 'pt', true)).toBe(true)
    expect(zietOnderdeel('clubcomputer', 'pt', true)).toBe(false)
    for (const l of ['regio', 'clubmanager'] as const) expect(zietOnderdeel(l, 'pt')).toBe(true)
  })
  test('beheer alleen voor regio', () => {
    for (const l of LAGEN) expect(zietOnderdeel(l, 'beheer')).toBe(l === 'regio')
  })
  test('de clubcomputer ziet geen uren, PT, ziekte, team of beheer', () => {
    for (const o of ['uren', 'pt', 'team', 'vestigingen', 'beheer'] as const) expect(zietOnderdeel('clubcomputer', o)).toBe(false)
    expect(onderdelenVan('clubcomputer')).toEqual(['rooster', 'taken', 'lessen', 'clubinfo', 'notities', 'smartcom'])
  })
  test('iedereen ziet Smartcom', () => {
    for (const l of LAGEN) expect(zietOnderdeel(l, 'smartcom')).toBe(true)
  })
  test('trainer ziet geen team, vestigingen of beheer', () => {
    expect(onderdelenVan('trainer')).toEqual(['rooster', 'uren', 'taken', 'lessen', 'clubinfo', 'notities', 'smartcom'])
    expect(onderdelenVan('trainer', true)).toEqual([...onderdelenVan('trainer'), 'pt'])
  })
  test('geen beloftes over wat er niet is', () => {
    const teksten = ONDERDELEN.flatMap((o) => [ONDERDEEL[o].kort, ONDERDEEL[o].bron, ...Object.values(ONDERDEEL[o].perLaag)])
    for (const t of teksten) {
      expect(t).not.toMatch(/straks|binnenkort|publiceren, ruilen|club check|maand\b|accounts aanmaken|vervanging/i)
      expect(t).not.toMatch(/[\u2013\u2014]| - /)
      expect(t).not.toBe('Nieuw')
    }
  })
  test('lezers', () => {
    expect(isLaag('regio')).toBe(true)
    expect(isLaag('eigenaar')).toBe(false)
    expect(isOnderdeel('smartcom')).toBe(true)
    expect(isOnderdeel('lifeos')).toBe(false)
  })
})

describe('adressen', () => {
  test('leesAls', async () => {
    const { leesAls } = await import('./lagen')
    expect(leesAls(undefined)).toBe('regio')
    expect(leesAls(['trainer'])).toBe('trainer')
    expect(leesAls('pt')).toBe('pt')
    expect(leesAls('hacker')).toBe('regio')
  })
})
