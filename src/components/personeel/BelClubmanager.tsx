import { Phone } from 'lucide-react'

// Ziek melden gaat bij Fit Factory altijd telefonisch bij de clubmanager
// (besluit Kane 29-12-2026), nooit via de app. Dit is de snelkoppeling. Vastleggen
// van ziek en verlof gebeurt in Nmbrs (besluit Kane 31-12-2026).

interface Props {
  managers: readonly { id: string; naam: string; telefoon: string | null }[]
  vestiging: string
}

const telHref = (t: string) => `tel:${t.replace(/[^\d+]/g, '')}`

export function BelClubmanager({ managers, vestiging }: Props) {
  const metNummer = managers.filter((m) => m.telefoon)
  return (
    <section className="pa-paneel pa-bel" aria-labelledby="pa-bel-kop">
      <h2 id="pa-bel-kop">Ziek? Bel je clubmanager</h2>
      <p>Ziek melden doe je altijd telefonisch, zo vroeg mogelijk. Niet via de app, niet via een bericht. Verlof vraag je aan in Nmbrs.</p>
      {metNummer.length > 0 ? (
        <div className="pa-rij">
          {metNummer.map((m) => (
            <a key={m.id} className="ptd-knop ptd-knop--primair" href={telHref(m.telefoon ?? '')}><Phone aria-hidden size={18} /> Bel {m.naam}</a>
          ))}
        </div>
      ) : <p className="ptd-hint">Er staat nog geen telefoonnummer van de clubmanager van {vestiging} in Team.</p>}
    </section>
  )
}
