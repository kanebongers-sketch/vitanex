import Link from 'next/link'
import { SMARTCOM_HOOFDSTUKKEN } from '@/lib/personeel/lagen'
import type { Protocol } from '@/lib/personeel/smartcom-opslag'
import { ProtocolLijst } from './ProtocolLijst'

// De lijsten van Smartcom (server): zoekresultaat, een hoofdstuk, of het begin
// met wat belangrijk is en alle hoofdstukken.

interface Props {
  protocollen: readonly Protocol[]
  /** De gevonden protocollen, of null als er niet gezocht is. */
  gevonden: readonly Protocol[] | null
  vraag: string
  hoofdstuk: string | null
  schrijft: boolean
  pad: (vraag: Record<string, string>) => string
}

const aantal = (n: number) => `${n} ${n === 1 ? 'protocol' : 'protocollen'}`

export function ProtocolOverzicht({ protocollen, gevonden, vraag, hoofdstuk, schrijft, pad }: Props) {
  const href = (id: string) => pad({ protocol: id })
  if (gevonden) {
    return (
      <section className="ptd-sectie" aria-labelledby="pa-zoek-kop">
        <div className="ptd-sectiekop"><h2 id="pa-zoek-kop">Gevonden</h2><span>{aantal(gevonden.length)} met &quot;{vraag}&quot;</span></div>
        {gevonden.length > 0 ? <ProtocolLijst items={gevonden} href={href} metHoofdstuk /> : <p className="ptd-hint">Niets gevonden. Probeer een ander of korter woord.</p>}
        <nav className="pa-rij" aria-label="Terug"><Link className="ptd-chip" href={pad({})}>Alle hoofdstukken</Link></nav>
      </section>
    )
  }
  const inHoofdstuk = (h: string) => protocollen.filter((p) => p.hoofdstuk === h)
  if (hoofdstuk) {
    const hier = inHoofdstuk(hoofdstuk)
    return (
      <section className="ptd-sectie">
        <nav className="pa-rij" aria-label="Terug"><Link className="ptd-chip" href={pad({})}>Alle hoofdstukken</Link></nav>
        {hier.length > 0 ? <ProtocolLijst items={hier} href={href} /> : <p className="ptd-hint">Nog geen protocollen in dit hoofdstuk.{schrijft ? ' Begin met Nieuw protocol.' : ''}</p>}
      </section>
    )
  }
  const belangrijk = protocollen.filter((p) => p.belangrijk && p.gepubliceerd)
  // Lege hoofdstukken alleen voor wie ze kan vullen.
  const hoofdstukken = SMARTCOM_HOOFDSTUKKEN.filter((h) => schrijft || inHoofdstuk(h).length > 0)
  return (
    <>
      {belangrijk.length > 0 ? (
        <section className="ptd-sectie" aria-labelledby="pa-bel-kop"><div className="ptd-sectiekop"><h2 id="pa-bel-kop">Belangrijk</h2><span>iedereen moet dit kennen</span></div><ProtocolLijst items={belangrijk} href={href} metHoofdstuk /></section>
      ) : null}
      {hoofdstukken.length > 0 ? (
        <section className="ptd-sectie" aria-labelledby="pa-hfd-kop">
          <div className="ptd-sectiekop"><h2 id="pa-hfd-kop">Hoofdstukken</h2><span>{aantal(protocollen.length)}</span></div>
          <ul className="pa-kaarten pa-kaarten--klein">
            {hoofdstukken.map((h) => (
              <li key={h}><Link href={pad({ hoofdstuk: h })} className="pa-kaart"><strong>{h}</strong><small>{aantal(inHoofdstuk(h).length)}</small></Link></li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}
