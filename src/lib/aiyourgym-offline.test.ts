import { describe, expect, it } from 'vitest'
import { isAiyourgymHost } from './aiyourgym-offline'

describe('isAiyourgymHost', () => {
  it('herkent aiyourgym.com, www en elk subdomein', () => {
    for (const h of ['aiyourgym.com', 'www.aiyourgym.com', 'budel.aiyourgym.com', 'AIYOURGYM.COM:443', 'aiyourgym.localhost:3000']) expect(isAiyourgymHost(h)).toBe(true)
  })
  it('laat de andere domeinen met rust', () => {
    for (const h of ['fitfactorypt.nl', 'www.fitfactorypt.nl', 'releasev.nl', 'localhost:3000', 'aiyourgym.com.evil.nl', 'nietaiyourgym.com', null]) expect(isAiyourgymHost(h)).toBe(false)
  })
})
