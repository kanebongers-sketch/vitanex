import { describe, expect, it } from 'vitest'
import { bouwMaillinkMail, leesEmail, maillinkUrl, tokenUitHash } from './maillink-regels'

describe('maillink-regels', () => {
  it('leest een e-mailadres netjes, weigert rommel', () => {
    expect(leesEmail(' Joey@Voorbeeld.NL ')).toBe('joey@voorbeeld.nl')
    expect(leesEmail('geen-adres')).toBeNull()
    expect(leesEmail(`${'a'.repeat(250)}@x.nl`)).toBeNull()
    expect(leesEmail(42)).toBeNull()
  })
  it('token heen en terug via de #', () => {
    const t = 'abcDEF_123-xyzabcDEF_123'
    const url = maillinkUrl('https://fitfactorypt.nl/joey', t)
    expect(url).toBe(`https://fitfactorypt.nl/joey#nieuw=${t}`)
    expect(tokenUitHash(new URL(url).hash)).toBe(t)
    expect(tokenUitHash('#nieuw=kort')).toBeNull()
    expect(tokenUitHash('#iets=anders')).toBeNull()
    expect(tokenUitHash('')).toBeNull()
  })
  it('mail: alleen voornaam en link, html veilig', () => {
    const m = bouwMaillinkMail('<Joey>', 'https://fitfactorypt.nl/joey#nieuw=x', true)
    expect(m.onderwerp).toContain('Kies je wachtwoord')
    expect(m.tekst).toContain('https://fitfactorypt.nl/joey#nieuw=x')
    expect(m.html).toContain('&lt;Joey&gt;')
    expect(m.html).not.toContain('<Joey>')
    expect(bouwMaillinkMail('Joey', 'u', false).onderwerp).toContain('Nieuw wachtwoord')
  })
})
