import Link from 'next/link'
import { CalendarClock, Handshake } from 'lucide-react'
import { dagKort } from '@/lib/lifeos/pt-dashboard/datum'
import { REFERRAL_VANAF_WEEK, type PtTaken } from '@/lib/lifeos/pt-dashboard/pt-taken'

// Op het overzicht van de PT'er (besluit Kane 23-12-2026): de momenten die
// klanten binden. Het verlenggesprek (de vaste periode van 3 maanden loopt
// binnen 14 dagen af: eindmeting en doorgaan bespreken) en om een referral
// vragen (vanaf week 6, nog nooit gevraagd). Niets open: het blok valt weg. Puur.

export function KlantMomenten({ code, taken }: { code: string; taken: Pick<PtTaken, 'verlenggesprek' | 'referral'> }) {
  const { verlenggesprek, referral } = taken
  if (verlenggesprek.length === 0 && referral.length === 0) return null
  return (
    <section className="ptd-sectie" aria-labelledby="momenten-kop">
      <div className="ptd-sectiekop">
        <h2 id="momenten-kop">Klantmomenten</h2>
        <span>{verlenggesprek.length + referral.length} open</span>
      </div>
      <ul className="ptd-lijst">
        {verlenggesprek.map(({ klant, einde }) => (
          <li key={`v-${klant.id}`} className="ptd-rij">
            <div className="ptd-rij-kop">
              <Link className="ptd-naam ptd-link" href={`/${code}/klanten/${klant.id}?tab=metingen`}>{klant.naam}</Link>
              <span className="ptd-badge ptd-badge--accent">Verlenggesprek</span>
            </div>
            <p className="ptd-meta">
              <span><CalendarClock size={13} aria-hidden /> Vaste periode loopt af op {dagKort(einde)}: eindmeting en doorgaan bespreken</span>
            </p>
          </li>
        ))}
        {referral.map((klant) => (
          <li key={`r-${klant.id}`} className="ptd-rij">
            <div className="ptd-rij-kop">
              <Link className="ptd-naam ptd-link" href={`/${code}/klanten`}>{klant.naam}</Link>
              <span className="ptd-badge">Referral</span>
            </div>
            <p className="ptd-meta">
              <span><Handshake size={13} aria-hidden /> Al {REFERRAL_VANAF_WEEK}+ weken bezig: vraag of ze iemand kennen. Vink daarna &quot;Om een referral gevraagd&quot; aan bij de klant.</span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
