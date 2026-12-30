import type { Medewerker } from '@/lib/personeel/rooster-opslag'
import type { Protocol } from '@/lib/personeel/smartcom-opslag'
import { opMoment } from '@/lib/personeel/taken-weergave'
import { GelezenKnop } from './GelezenKnop'

// Een protocol lezen (server): de tekst, zelf bevestigen dat je hem gelezen
// hebt, en voor de leiding wie van de club dat al deed.

function Alineas({ inhoud }: { inhoud: string }) {
  return <div className="pa-protocol-tekst">{inhoud.split(/\n\s*\n/).map((a, i) => <p key={i}>{a}</p>)}</div>
}

function WieLas({ p, mensen }: { p: Protocol; mensen: readonly Medewerker[] }) {
  const gelezen = new Set(p.gelezenDoor)
  return (
    <section className="ptd-sectie" aria-labelledby="pa-gelezen-kop">
      <div className="ptd-sectiekop"><h2 id="pa-gelezen-kop">Gelezen</h2><span>{mensen.filter((m) => gelezen.has(m.id)).length} van {mensen.length} hebben versie {p.versie} gelezen</span></div>
      {mensen.length === 0 ? <p className="ptd-hint">Hier werkt nog niemand.</p> : (
        <ul className="pa-mensen pa-mensen--klein">
          {mensen.map((m) => (
            <li key={m.id} className="pa-mens"><div className="pa-mens-tekst"><strong>{m.naam}</strong></div>
              <span className={gelezen.has(m.id) ? 'pa-status-af' : 'pa-zacht'}>{gelezen.has(m.id) ? 'Gelezen' : 'Nog niet'}</span></li>
          ))}
        </ul>
      )}
    </section>
  )
}

interface Props {
  p: Protocol
  mensen: readonly Medewerker[]
  leiding: boolean
  /** De medewerker met een eigen login, anders null. */
  eigenId: string | null
}

export function ProtocolBlad({ p, mensen, leiding, eigenId }: Props) {
  const nogNiet = mensen.filter((m) => !p.gelezenDoor.includes(m.id)).map((m) => ({ id: m.id, naam: m.naam }))
  return (
    <>
      <article className="pa-paneel pa-protocol">
        <p className="ptd-meta">Versie {p.versie} · bijgewerkt {opMoment(p.bijgewerktOp)}{p.gepubliceerd ? '' : ' · concept, het team ziet dit niet'}</p>
        {p.inhoud ? <Alineas inhoud={p.inhoud} /> : <p className="ptd-hint">Nog geen inhoud.</p>}
      </article>
      {p.gepubliceerd && (eigenId || !leiding) ? (
        <GelezenKnop key={p.versie} id={p.id} versie={p.versie} eigen={eigenId ? { gelezen: p.gelezenDoor.includes(eigenId) } : null} mensen={eigenId ? [] : nogNiet} />
      ) : null}
      {p.gepubliceerd && leiding ? <WieLas p={p} mensen={mensen} /> : null}
    </>
  )
}
