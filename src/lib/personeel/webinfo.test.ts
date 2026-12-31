import { describe, expect, it } from 'vitest'
import { leesClubpagina, leesLesuitleg, leesVragen, schoon, uitlegBij, webMelding, webUrl } from './webinfo'

const p = (...r: string[]) => r.map((x) => `<p>${x}</p>`).join('')
const programma = (...r: string[]) => p(...r, 'Direct inschrijven')
const BOVEN = p('Fitness in Someren', 'Wij helpen je graag in onze club!', '365 dagen per jaar open van 6:00u-23:00u', 'Krachttraining', 'Cardio', 'Kleedkamers')
const FIT = programma('Fit programma', 'ACTIE! 🎁 Schrijf je nú in', '9,95 / per week', 'Groepslessen', '12mnd looptijd | &eacute;&eacute;nmalig 35,- startbijdrage')
const EGYM = programma('Meest gekozen', 'PREMIUM', 'Programma', 'egym', '12,95 / per week', 'Groepslessen')
const ONDER = p('Praktische informatie', 'Fit Factory Someren', 'Kerkstraat 26 5711 GW Someren', '085-060 3564', 'Someren@fitfactory.nl', 'KVK-nummer: 91979722', 'Openingstijden', 'Maandag t/m zondag 06:00u – 23:00u', 'Bemand met trainers:', 'Vrijdag 08:00u – 18:00u', '*Tweede kerstdag tussen 9:00-13:00 open.', 'Altijd open van 6:00u tot 23:00u')
const pagina = (midden = FIT + EGYM, boven = BOVEN, onder = ONDER) => `<style>x</style>${boven}<h2>Onze programma's</h2>${midden}${onder}`

describe('leesClubpagina', () => {
  it('leest tijden, contact, abonnementen en voorzieningen', () => {
    expect(leesClubpagina(pagina())).toEqual({
      adres: 'Kerkstraat 26 5711 GW Someren', telefoon: '085-060 3564', email: 'someren@fitfactory.nl',
      open: ['Maandag t/m zondag 06:00 tot 23:00'], bemand: ['Vrijdag 08:00 tot 18:00'], opmerkingen: ['Tweede kerstdag tussen 9:00 en 13:00 open.'],
      voorzieningen: ['Krachttraining', 'Cardio', 'Kleedkamers'], programmaNoot: null,
      programmas: [
        { naam: 'Fit programma', extra: null, prijs: '9,95', actie: 'ACTIE! Schrijf je nu in', gekozen: false, punten: ['Groepslessen', '12mnd looptijd', 'eenmalig 35,- startbijdrage'] },
        { naam: 'Premium programma', extra: 'EGYM', prijs: '12,95', actie: null, gekozen: true, punten: ['Groepslessen'] },
      ],
    })
  })
  it('geeft null als de pagina er anders uitziet, zodat de vorige versie blijft staan', () => {
    for (const fout of ['', '<h1>Onderhoud</h1>', pagina(''), pagina(FIT.replace('9,95 / per week', 'Vraag de prijs')), pagina(undefined, ''), pagina(undefined, undefined, ''), pagina(undefined, undefined, ONDER.replace('085-060 3564', 'x'))]) expect(leesClubpagina(fout)).toBeNull()
  })
  it('maakt van html altijd platte tekst', () => {
    expect(JSON.stringify(leesClubpagina(pagina(programma('Fit', '9,95 / per week', '<b onclick="x">Sauna</b><script>kwaad()</script>'))))).not.toMatch(/<|kwaad|onclick/)
  })
})

describe('vragen en uitleg', () => {
  it('leest vraag en antwoord met opsommingen', () => {
    const vraag = '<h2 class="htmega-items-hedding"><svg><path/></svg>Wat kost het?</h2><div class="accordion-content"><p>Eerst:</p><ul><li>E&eacute;nmalig 35</li></ul></div>'
    expect(leesVragen(vraag)).toEqual([{ titel: 'Wat kost het?', regels: ['Eerst:', '- Eenmalig 35'] }])
    expect(leesVragen('<h2>Iets anders</h2>')).toBeNull()
    expect(leesVragen(vraag.replace(/<div.*/, ''))).toBeNull()
  })
  it('leest de uitleg per les en koppelt alleen lessen van de club', () => {
    const kaart = (t: string) => `<h3 class="elementor-flip-box__layer__title">\n${t}\n</h3><div class="elementor-flip-box__layer__description">Over ${t}</div>`
    const uitleg = leesLesuitleg(['HIIT', 'Zumba', 'Club Power', 'Yoga'].map(kaart).join('')) ?? []
    expect(uitleg[0]).toEqual({ titel: 'HIIT', regels: ['Over HIIT'] })
    const les = (naam: string) => ({ dag: 1, begin: '09:00', eind: '10:00', naam })
    expect(uitlegBij(uitleg, [les('HIIT Fitness'), les('ClubPower'), les('Yin Yoga')]).map((u) => u.titel)).toEqual(['HIIT', 'Club Power'])
    expect(leesLesuitleg('<p>leeg</p>')).toBeNull()
  })
})

it('schoon: geen emoji, gedachtestreepjes of klemtoon-accenten, trema blijft', () => {
  expect(schoon('Nú één 🎁 financiële les – 06:00u – 23:00u')).toBe('Nu een financiële les, 06:00 tot 23:00')
})

it('de melding noemt de pagina en de link', () => {
  expect(webMelding(['tongelre', 'vragen'], 'LINK').tekst).toContain('Eindhoven Tongelre: https://www.fitfactory.nl/eindhoven-tongelre/')
  expect(webUrl('someren')).toBe('https://www.fitfactory.nl/someren/')
})
