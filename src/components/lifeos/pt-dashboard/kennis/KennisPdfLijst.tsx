import { FileText } from 'lucide-react'
import { perCategorie, type KennisItemKort } from '@/lib/lifeos/pt-dashboard/kennis'
import { OpenDocumentLink } from '../OpenDocumentLink'

// Elk document uit de kennisbank als pdf. De pdf wordt bij het openen uit de
// actuele inhoud gemaakt, dus hij is altijd gelijk aan de app.

export function KennisPdfLijst({ code, items }: { code: string; items: readonly KennisItemKort[] }) {
  if (items.length === 0) return null
  return (
    <>
      {perCategorie(items).map((g) => (
        <section key={g.categorie} className="ptd-sectie" aria-labelledby={`pdf-${g.categorie}`}>
          <div className="ptd-sectiekop">
            <h2 id={`pdf-${g.categorie}`}>{g.label}</h2>
            <span>{g.items.length === 1 ? '1 pdf' : `${g.items.length} pdf's`}</span>
          </div>
          <ul className="ptd-lijst">
            {g.items.map((d) => (
              <li key={d.slug} className="ptd-rij ffdoc-rij">
                <span className="ffdoc-icoon" aria-hidden="true">
                  <FileText size={22} strokeWidth={1.8} />
                </span>
                <div className="ffdoc-tekst">
                  <h3 className="ptd-naam">{d.titel}</h3>
                  {d.ondertitel ? <p className="ptd-tekst ptd-kort">{d.ondertitel}</p> : null}
                  <div className="ptd-meta">
                    <span className="ptd-badge">PDF</span>
                    <span>Altijd de nieuwste versie</span>
                  </div>
                </div>
                <OpenDocumentLink href={`/api/pt/${code}/kennis/${d.slug}/pdf`} titel={d.titel} label="Pdf" />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
