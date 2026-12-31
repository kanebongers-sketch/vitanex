import { describe, expect, it } from 'vitest'
import { hoeVerversen, lessenMelding, leesLesrooster, lesroosterUrl, lessenUitRij } from './lessen'

const les = (naam: string, van: string, tot: string) => `<div class="event_container id-1" style="x"><span class="event_header" title="x">${naam}</span><div class="top_hour"><span class="hours">${van}</span></div><div class="bottom_hour"><span class="hours">${tot}</span></div></div>`
const cel = (inhoud: string, rijen = 1) => `<td style="a" class="event"${rijen > 1 ? ` rowspan="${rijen}"` : ''}>${inhoud}</td>`
const leeg = (n: number) => '<td></td>'.repeat(n)
const uur = (t: string) => `<td class="tt_hours_column"> ${t} </td>`
const KOP = `<thead><tr><th></th> ${['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'].map((d) => `<th>${d}</th>`).join(' ')}</tr></thead>`
const pagina = (rijen: string[], kop = KOP) => `<p>x</p><table class="tt_timetable">${kop}<tbody>${rijen.map((r) => `<tr class="row">${r}</tr>`).join('')}</tbody></table><table class="tt_timetable">${KOP}<tbody></tbody></table>`

describe('leesLesrooster', () => {
  it('leest dag en tijd, ook als een les over meer rijen loopt', () => {
    const html = pagina([
      uur('09.00') + leeg(1) + cel(les('Vitaal Fit', '09.00', '09.45'), 2) + leeg(5),
      // Dinsdag is nog bezet: de tweede cel is woensdag.
      uur('09.30') + leeg(1) + cel(les('XCORE', '09.30', '10.15')) + leeg(4),
      uur('19.00') + cel(`${les('HIIT &amp; Core', '19.00', '19.30')}<hr>${les('Club Power', '19.00', '20.00')}`) + leeg(5) + cel(les('Yin Yoga', '9.15', '10.00')),
    ])
    expect(leesLesrooster(html)).toEqual([
      { dag: 1, begin: '19:00', eind: '20:00', naam: 'Club Power' },
      { dag: 1, begin: '19:00', eind: '19:30', naam: 'HIIT & Core' },
      { dag: 2, begin: '09:00', eind: '09:45', naam: 'Vitaal Fit' },
      { dag: 3, begin: '09:30', eind: '10:15', naam: 'XCORE' },
      { dag: 7, begin: '09:15', eind: '10:00', naam: 'Yin Yoga' },
    ])
  })
  it('geeft null bij een andere of kapotte pagina, zodat het oude rooster blijft staan', () => {
    const goed = uur('09.00') + cel(les('A', '09.00', '10.00')) + leeg(6)
    expect(leesLesrooster(pagina([goed]))).toHaveLength(1)
    for (const fout of ['', '<h1>Onderhoud</h1>', pagina([]), pagina([uur('09.00') + leeg(7)]), pagina([goed + leeg(1)]), pagina([uur('09.00') + leeg(3)]),
      pagina([goed], KOP.replace('Zondag', 'Zon')), pagina([uur('09.00') + cel(les('A', 'straks', '10.00')) + leeg(6)])]) expect(leesLesrooster(fout)).toBeNull()
  })
  it('html in een naam wordt platte tekst', () => {
    expect(leesLesrooster(pagina([uur('09.00') + cel(les('<b onclick="x">Yoga</b>', '09.00', '10.00')) + leeg(6)]))?.[0].naam).toBe('Yoga')
  })
})

describe('verversen', () => {
  const nu = new Date('2026-12-31T12:00:00Z')
  const geleden = (min: number) => new Date(nu.getTime() - min * 60_000).toISOString()
  it('na een uur op de achtergrond, na 12 uur of zonder rooster eerst ophalen', () => {
    expect(hoeVerversen(geleden(59), geleden(59), nu)).toBe('niet')
    expect(hoeVerversen(geleden(61), geleden(61), nu)).toBe('achtergrond')
    expect(hoeVerversen(geleden(13 * 60), geleden(13 * 60), nu)).toBe('eerst')
    expect(hoeVerversen(null, null, nu)).toBe('eerst')
  })
  it('een mislukte poging wordt niet meteen herhaald', () => {
    expect(hoeVerversen(null, geleden(2), nu)).toBe('niet')
    expect(hoeVerversen(geleden(90), geleden(6), nu)).toBe('achtergrond')
  })
})

it('de melding noemt elke club met de link', () => {
  const m = lessenMelding(['budel', 'tongelre'], 'https://x')
  expect(m.onderwerp).toBe('Groepslesrooster niet bijgewerkt: Budel, Eindhoven Tongelre')
  expect(m.tekst).toContain('groepslesrooster-budel/')
  expect(m.tekst).toContain('groepslesrooster-eindhoven/')
})

it('adres en opslag', () => {
  expect(lesroosterUrl('tongelre')).toBe('https://www.fitfactory.nl/groepslesrooster-eindhoven/')
  expect(lesroosterUrl('boschdijk')).toBeNull()
  expect(lessenUitRij([{ dag: 2, begin: '10:00', eind: '11:00', naam: 'B' }, { dag: 9 }, null, 'x', { dag: 1, begin: '10:00', eind: '11:00', naam: 'A' }]).map((l) => l.naam)).toEqual(['A', 'B'])
  expect(lessenUitRij(null)).toEqual([])
})
