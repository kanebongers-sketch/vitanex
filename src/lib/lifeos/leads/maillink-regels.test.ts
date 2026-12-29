import { describe, expect, it } from 'vitest'
import { bouwMaillinkMail, leesEmail, maillinkUrl, resendReden, tokenUitHash } from './maillink-regels'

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

describe('resendReden', () => {
  it('noemt de reden zonder adressen', () => {
    expect(resendReden({ name: 'validation_error', message: 'Invalid `from` field. The email address needs to follow the `email@example.com` or `Name <email@example.com>` format.' }))
      .toBe('validation_error: Invalid `from` field. The email address needs to follow the `[adres]` or `Name <[adres]>` format.')
    expect(resendReden({ name: 'validation_error', message: 'The fitfactorypt.nl domain is not verified.' })).toBe('validation_error: The fitfactorypt.nl domain is not verified.')
    expect(resendReden({ name: 'x' })).toBe('x')
  })
})
