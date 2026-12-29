import { describe, expect, it } from 'vitest'
import { leesMedewerker, leesTaak } from './invoer'

describe('leesTaak', () => {
  const basis = { vestiging: 'budel', titel: ' Kleedkamers dweilen ', soort: 'poets' }

  it('vaste dagen', () => {
    expect(leesTaak({ ...basis, dagen: [3, 1, 1, 9] })).toEqual({
      ok: true, waarde: { vestiging: 'budel', titel: 'Kleedkamers dweilen', uitleg: null, soort: 'poets', dagen: [1, 3], minPerWeek: null, indienNodig: false, moment: 'vrij' },
    })
  })
  it('minimum per week geldt de hele week', () => {
    const r = leesTaak({ ...basis, minPerWeek: '2' })
    expect(r.ok && r.waarde).toMatchObject({ dagen: [1, 2, 3, 4, 5, 6, 7], minPerWeek: 2, indienNodig: false })
  })
  it('indien nodig: geen dagen en geen minimum', () => {
    const r = leesTaak({ ...basis, indienNodig: true, dagen: [1], minPerWeek: 3 })
    expect(r.ok && r.waarde).toMatchObject({ dagen: [], minPerWeek: null, indienNodig: true })
  })
  it('zonder wanneer, of met foute invoer, een fout', () => {
    expect(leesTaak(basis)).toMatchObject({ ok: false, fout: 'Kies de dagen, een minimum per week of indien nodig.' })
    expect(leesTaak({ ...basis, minPerWeek: 8 }).ok).toBe(false)
    expect(leesTaak({ ...basis, vestiging: 'eindhoven', dagen: [1] }).ok).toBe(false)
    expect(leesTaak({ ...basis, titel: '', dagen: [1] }).ok).toBe(false)
  })
})

describe('leesMedewerker', () => {
  it('eigenaar zonder vestiging mag, trainer niet', () => {
    expect(leesMedewerker({ naam: 'A', laag: 'eigenaar' }).ok).toBe(true)
    expect(leesMedewerker({ naam: 'A', laag: 'trainer' })).toMatchObject({ ok: false, fout: 'Kies minstens een vestiging.' })
  })
  it('maakt e-mail klein en ontdubbelt vestigingen', () => {
    const r = leesMedewerker({ naam: 'A', laag: 'clubmanager', email: 'A@B.NL', vestigingen: ['someren', 'someren', 'x'], contracturen: '24' })
    expect(r.ok && r.waarde).toMatchObject({ email: 'a@b.nl', vestigingen: ['someren'], contracturen: 24, kleur: 'zand' })
  })
})
