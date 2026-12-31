import { describe, expect, it } from 'vitest'
import { begrens, magAfhandelen, magBeheren, magZien, zichtbarePlekken, zichtbareVestigingen, type Sessie } from './afscherming'

const s = (o: Partial<Sessie>): Sessie => ({ laag: 'trainer', vestigingen: ['someren'], pt: false, ...o })

describe('afscherming per locatie', () => {
  it('regio ziet alle 8 vestigingen', () => {
    expect(zichtbareVestigingen(s({ laag: 'regio', vestigingen: [] }))).toHaveLength(8)
  })
  it('iedereen anders ziet alleen de eigen vestiging', () => {
    for (const laag of ['clubmanager', 'trainer', 'clubcomputer'] as const) {
      const sessie = s({ laag })
      expect(zichtbareVestigingen(sessie)).toEqual(['someren'])
      expect(magZien(sessie, 'budel')).toBe(false)
    }
  })
  it('alleen regio en de eigen clubmanager beheren een vestiging', () => {
    expect(magBeheren(s({ laag: 'clubmanager' }), 'someren')).toBe(true)
    expect(magBeheren(s({ laag: 'clubmanager' }), 'budel')).toBe(false)
    expect(magBeheren(s({ laag: 'trainer' }), 'someren')).toBe(false)
    expect(magBeheren(s({ laag: 'clubcomputer' }), 'someren')).toBe(false)
    expect(magBeheren(s({ laag: 'regio', vestigingen: [] }), 'budel')).toBe(true)
  })
  it('regio en eigenaren zien geen notities van een club, ook niet via Bekijk als zodra de app live is', () => {
    expect(zichtbarePlekken(s({ laag: 'regio', vestigingen: [], pt: true }))).toEqual(['pt'])
    expect(zichtbarePlekken(s({ laag: 'regio', vestigingen: ['someren'] }))).toEqual(['pt'])
    expect(zichtbarePlekken(s({ laag: 'clubmanager', test: true }), true)).toEqual([])
    expect(zichtbarePlekken(s({ laag: 'clubmanager' }), true)).toEqual(['someren'])
  })
  it('het notitieboek PT is alleen voor PT\'ers en regio', () => {
    expect(zichtbarePlekken(s({ pt: true }))).toEqual(['someren', 'pt'])
    expect(zichtbarePlekken(s({ pt: false }))).toEqual(['someren'])
    expect(zichtbarePlekken(s({ laag: 'clubmanager', pt: true }))).toEqual(['someren'])
  })
  it('een andere locatie vragen wordt geweigerd, nooit omgezet', () => {
    expect(begrens(s({}), 'budel')).toBe('geweigerd')
    expect(begrens(s({}), null)).toBe('someren')
    expect(begrens(s({ vestigingen: [] }), null)).toBe('geweigerd')
    expect(begrens(s({ laag: 'regio', vestigingen: [] }), null)).toBeNull()
  })
  it('alleen behandelaars op de lijst handelen een clubzaak af', () => {
    expect(magAfhandelen(s({ laag: 'regio', vestigingen: [] }), [])).toBe(true)
    expect(magAfhandelen(s({ id: 'a', laag: 'clubmanager' }), ['a'])).toBe(true)
    expect(magAfhandelen(s({ id: 'b', laag: 'clubmanager' }), ['a'])).toBe(false)
    expect(magAfhandelen(s({ laag: 'trainer' }), ['a'])).toBe(false)
  })
})
