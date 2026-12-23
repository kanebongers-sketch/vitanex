import { describe, expect, test } from 'vitest'
import { gebruikLabel, gebruikOverzicht } from './app-gebruik'

const NU = new Date('2027-01-12T09:00:00Z')

describe('app-gebruik', () => {
  test('labels in Nederlandse kalenderdagen', () => {
    expect(gebruikLabel('2027-01-12T07:00:00Z', NU)).toEqual({ label: 'Vandaag', stil: false })
    // Grens van de Nederlandse dag: 23:30 UTC is 00:30 NL op de 12e, 22:30 UTC nog de 11e.
    expect(gebruikLabel('2027-01-11T23:30:00Z', NU)).toEqual({ label: 'Vandaag', stil: false })
    expect(gebruikLabel('2027-01-11T22:30:00Z', NU)).toEqual({ label: 'Gisteren', stil: false })
    expect(gebruikLabel('2027-01-10T12:00:00Z', NU)).toEqual({ label: '2 dagen geleden', stil: false })
    expect(gebruikLabel('2027-01-01T12:00:00Z', NU)).toEqual({ label: '11 dagen geleden', stil: true })
    expect(gebruikLabel(null, NU)).toEqual({ label: 'Nog niet gezien', stil: true })
  })

  test('langst niet actief bovenaan', () => {
    const uit = gebruikOverzicht(
      [
        { id: 'a', naam: 'Anna', laatstActiefOp: '2027-01-12T07:00:00Z' },
        { id: 'b', naam: 'Bas', laatstActiefOp: null },
        { id: 'c', naam: 'Cas', laatstActiefOp: '2027-01-02T07:00:00Z' },
      ],
      NU,
    )
    expect(uit.map((r) => r.naam)).toEqual(['Bas', 'Cas', 'Anna'])
  })
})
