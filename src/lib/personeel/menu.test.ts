import { describe, expect, it } from 'vitest'
import { LAGEN, onderdelenVan } from './lagen'
import { menuLabel, menuTitel, menuVan } from './menu'

describe('menuVan', () => {
  it('toont per laag alles wat die ziet, precies een keer', () => {
    for (const laag of LAGEN) {
      const { vast, meer } = menuVan(laag)
      const punten = [...vast, ...meer]
      expect(new Set(punten).size, laag).toBe(punten.length)
      expect([...punten].sort(), laag).toEqual([null, ...onderdelenVan(laag)].sort())
    }
  })

  it('laat weg wat de club heeft uitgezet en vult de vrije tab', () => {
    const uit = { someren: ['rooster', 'notities'] as const }
    const { vast, meer } = menuVan('clubmanager', 'someren', uit)
    expect([...vast, ...meer]).not.toContain('rooster')
    expect([...vast, ...meer]).not.toContain('notities')
    expect(vast).toHaveLength(4)
    expect(meer).toContain('instellingen')
    expect(menuVan('clubmanager', 'budel', uit)).toEqual(menuVan('clubmanager'))
  })

  it('begint altijd met Vandaag en heeft vier vaste tabs', () => {
    for (const laag of LAGEN) {
      const { vast } = menuVan(laag)
      expect(vast[0], laag).toBeNull()
      expect(vast, laag).toHaveLength(4)
    }
  })

  it('zet voorop wat bij het werk past', () => {
    expect(menuVan('trainer').vast).toEqual([null, 'rooster', 'taken', 'uren'])
    expect(menuVan('clubmanager').vast).toEqual([null, 'rooster', 'taken', 'uren'])
    expect(menuVan('regio').vast).toEqual([null, 'rooster', 'taken', 'clubzaken'])
    expect(menuVan('clubcomputer')).toEqual({ vast: [null, 'taken', 'rooster', 'lessen'], meer: ['clubinfo', 'notities', 'smartcom'] })
  })
})

describe('namen', () => {
  it('kort in een tab, volledig onder Meer', () => {
    expect(menuLabel(null)).toBe('Vandaag')
    expect(menuLabel('taken')).toBe('Taken')
    expect(menuTitel('taken')).toBe('Taken en poetsrooster')
    for (const laag of LAGEN) for (const p of menuVan(laag).vast) expect(menuLabel(p).length).toBeLessThanOrEqual(9)
  })
})
