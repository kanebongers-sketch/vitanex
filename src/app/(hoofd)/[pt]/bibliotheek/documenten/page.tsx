import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'
import { haalDocumenten } from '@/lib/lifeos/pt-dashboard/documenten-opslag'
import { DocumentenLijst } from '@/components/lifeos/pt-dashboard/DocumentenLijst'
import { haalKennisLijst } from '@/lib/lifeos/pt-dashboard/kennis-opslag'
import { KennisPdfLijst } from '@/components/lifeos/pt-dashboard/kennis/KennisPdfLijst'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'

// /<naam>/bibliotheek/documenten — alles om te downloaden: eerst elk document
// uit de kennisbank als pdf (gemaakt uit de actuele inhoud), daarna de losse
// bestanden die Kane deelt (formulieren, originelen). Die staan in een privé
// opslag; "Openen" geeft na de inlogcheck een link van 5 minuten. Niet
// ingelogd: de layout toont het inlogscherm.

interface Props {
  params: Promise<{ pt: string }>
}

export default async function DocumentenPagina({ params }: Props) {
  const { pt } = await params
  const s = await ptSessie(pt)
  if (!s?.ingelogd) return null
  const [docs, kennis] = await Promise.all([haalDocumenten(s.admin, s.link.userId, { alleenZichtbaar: true }), haalKennisLijst(s.admin, s.link.userId)])

  return (
    <>
      <header className="ffdoc-kop">
        <Link href={`/${s.link.code}/bibliotheek`} className="ptd-tekstknop ffdoc-terug">
          <ArrowLeft size={16} aria-hidden="true" />
          Kennis
        </Link>
        <h1>Documenten</h1>
        <p className="ptd-sub">
          Elk document als pdf, altijd de nieuwste versie. Deel alleen wat voor klanten is; de rest blijft intern.
        </p>
      </header>
      {kennis.ok ? <KennisPdfLijst code={s.link.code} items={kennis.waarde} /> : null}
      {docs.ok && docs.waarde.length > 0 ? <p className="ff-boventitel ffdoc-tussenkop">Formulieren en originele bestanden</p> : null}
      {docs.ok ? (
        <DocumentenLijst code={s.link.code} documenten={docs.waarde} />
      ) : (
        <Foutmelding bericht="De documenten konden niet geladen worden. Vernieuw de pagina." />
      )}
    </>
  )
}
