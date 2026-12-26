import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'
import { zietClubcheck } from '@/lib/lifeos/leads/links'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { isUuid } from '@/lib/lifeos/leads/toegang'
import { CLUB_LABEL } from '@/lib/lifeos/pt-dashboard/clubs'
import { PUNTEN, cijferVan } from '@/lib/lifeos/pt-dashboard/clubcheck'
import { haalClubcheck } from '@/lib/lifeos/pt-dashboard/clubcheck-opslag'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { ClubcheckFormulier } from '@/components/lifeos/pt-clubcheck/ClubcheckFormulier'
import { band, cijferTekst, datumTekst } from '@/components/lifeos/pt-clubcheck/weergave'

// /<eigenaar|beheerder>/clubcheck/<id> — een bezoek. Kane past het hier aan,
// eigenaren lezen. Iedereen anders (en een onbekend id) krijgt een 404.

export const metadata: Metadata = { title: 'Club check · Fit Factory PT' }

export default async function ClubcheckBezoek({ params }: { params: Promise<{ pt: string; id: string }> }) {
  const { pt, id } = await params
  const s = await ptSessie(pt)
  if (!s?.ingelogd) return null
  if (!zietClubcheck(s.link.rol) || !isUuid(id)) notFound()
  const check = await haalClubcheck(s.admin, s.link.userId, id)
  if (!check) notFound()
  const basis = `/${s.link.code}/clubcheck`
  const cijfer = cijferVan(check)

  return (
    <>
      <FfHero beeld="loopband" boventitel={`Club check · ${datumTekst(check.datum)}`} titel={CLUB_LABEL[check.club]}>
        <p className="ff-hero-sub">
          Cijfer <strong>{cijferTekst(cijfer)}</strong> · <Link className="ptd-link" href={`${basis}?maand=${check.datum.slice(0, 7)}`}>Terug naar het overzicht</Link>
        </p>
      </FfHero>
      {s.link.rol === 'beheerder' ? (
        <ClubcheckFormulier basis={basis} vandaag={dagSleutelNl(new Date())} bestaand={check} />
      ) : (
        <section className="ptd-sectie" aria-label="De 8 punten">
          <ol className="ccx-punten">
            {PUNTEN.map((p, i) => (
              <li key={p.sleutel} className="ccx-punt">
                <div className="ccx-punt-kop">
                  <span className="ccx-nr" aria-hidden>{i + 1}</span>
                  <span><strong>{p.label}</strong><span className="ccx-uitleg">{p.uitleg}</span></span>
                  <span className="ccx-cel" data-band={band(check.scores[p.sleutel])}>{cijferTekst(check.scores[p.sleutel])}</span>
                </div>
                {check.opmerkingen[p.sleutel] ? <p className="ptd-tekst">{check.opmerkingen[p.sleutel]}</p> : null}
              </li>
            ))}
          </ol>
          {check.notitie ? <p className="ptd-tekst ccx-notitie">{check.notitie}</p> : null}
        </section>
      )}
    </>
  )
}
