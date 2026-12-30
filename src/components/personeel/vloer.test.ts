import { describe, expect, it, vi } from 'vitest'
import { NAAM_BLIJFT_MS } from '@/lib/personeel/taken'
import { klaarTekst } from './clubzaken/ClubzaakFormulier'
import { geldigeKeuze } from './taken/persoon-opslag'
import { VERVERS_MS, dagSleutel, moetVerversen, type Stand } from './Verversen'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }))

const stand = (o: Partial<Stand> = {}): Stand => ({ zichtbaar: true, typt: false, sindsMs: 60_000, nieuweDag: false, terug: false, ...o })

describe('verversen', () => {
  it('bij terugkomen, elke 5 minuten en meteen op een nieuwe dag', () => {
    expect(moetVerversen(stand())).toBe(false)
    expect(moetVerversen(stand({ terug: true }))).toBe(true)
    expect(moetVerversen(stand({ nieuweDag: true }))).toBe(true)
    expect(moetVerversen(stand({ sindsMs: VERVERS_MS }))).toBe(true)
  })
  it('nooit terwijl iemand typt, buiten beeld of net na het laden', () => {
    const alles = { terug: true, nieuweDag: true, sindsMs: VERVERS_MS }
    expect(moetVerversen(stand({ ...alles, typt: true }))).toBe(false)
    expect(moetVerversen(stand({ ...alles, zichtbaar: false }))).toBe(false)
    expect(moetVerversen(stand({ ...alles, sindsMs: 100 }))).toBe(false)
  })
  it('de dag wisselt om middernacht en om 04:00 voor de takenlijst', () => {
    const s = (iso: string) => dagSleutel(new Date(iso))
    expect(new Set([s('2026-12-30T22:00:00Z'), s('2026-12-30T23:30:00Z'), s('2026-12-31T03:00:00Z')]).size).toBe(3)
  })
})

describe('wie vinkt af', () => {
  it('na 10 minuten zonder gebruik is de naam weg', () => {
    const ruw = JSON.stringify({ naam: 'Lynn', medewerkerId: 'x', op: 1000 })
    expect(geldigeKeuze(ruw, 2000)).toEqual({ naam: 'Lynn', medewerkerId: 'x' })
    expect(geldigeKeuze(ruw, 1000 + NAAM_BLIJFT_MS)).toBeNull()
  })
  it('een oude of kapotte keuze telt niet', () => {
    expect(geldigeKeuze(JSON.stringify({ naam: 'Lynn' }), 1)).toBeNull()
    for (const r of [null, '', '{', '[]', '{"naam":" ","op":1}']) expect(geldigeKeuze(r, 1)).toBeNull()
  })
})

describe('melding na een clubzaak', () => {
  it('zegt eerlijk dat de mail niet weg is', () => {
    expect(klaarTekst({ mail: 'verstuurd' })).toMatchObject({ goed: true })
    expect(klaarTekst({ mail: 'geen-adres' })).toMatchObject({ goed: true })
    for (const mail of ['mislukt', 'geen-afzender', undefined]) expect(klaarTekst({ mail })).toMatchObject({ goed: false, tekst: expect.stringContaining('de mail is niet verstuurd') })
  })
})
