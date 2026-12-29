import Link from 'next/link'
import type { ReactNode } from 'react'
import { LAGEN, LAAG_LABEL, LAAG_UITLEG, ONDERDEEL, onderdelenVan, testPad, type Laag, type Onderdeel } from '@/lib/personeel/lagen'

// De schil van elke pagina in de testomgeving: bovenaan "Bekijk als" (de vier
// lagen, zodat Kane elke laag kan proberen zonder extra accounts) en daaronder
// de onderdelen die die laag ziet.

interface Props {
  laag: Laag
  actief: Onderdeel | null
  children: ReactNode
}

export function TestSchil({ laag, actief, children }: Props) {
  return (
    <>
      <div className="pa-band" role="note">
        <strong>Testomgeving</strong>
        <span>Alleen jij ziet dit. Niets hier is al live voor het team.</span>
      </div>

      <nav className="pa-lagen" aria-label="Bekijk als">
        <span className="ptd-label">Bekijk als</span>
        <div className="pa-rij">
          {LAGEN.map((l) => (
            <Link key={l} href={testPad(actief, l)} className="ptd-chip" aria-current={l === laag ? 'true' : undefined} title={LAAG_UITLEG[l]}>
              {LAAG_LABEL[l]}
            </Link>
          ))}
        </div>
      </nav>

      <nav className="pa-nav" aria-label="Personeelsapp">
        <Link href={testPad(null, laag)} className="ptd-chip" aria-current={actief === null ? 'true' : undefined}>Vandaag</Link>
        {onderdelenVan(laag).map((o) => (
          <Link key={o} href={testPad(o, laag)} className="ptd-chip" aria-current={o === actief ? 'true' : undefined}>
            {ONDERDEEL[o].titel}
          </Link>
        ))}
      </nav>

      {children}
    </>
  )
}
