import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { CategorieEditor, WaarschuwingEditor } from '@/components/lifeos/pt-financials/Instellingen'
import { LoonPerPt } from '@/components/lifeos/pt-financials/LoonPerPt'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { loonGeldtVanaf } from '@/lib/lifeos/pt-financials/loon-opslag'
import { STANDAARD_BONUS, tariefOp } from '@/lib/lifeos/pt-financials/personeel'
import { leesWaarschuwingRegels } from '@/lib/lifeos/pt-financials/dashboard'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { DEFINITIES } from '@/lib/lifeos/pt-financials/resultaat'
import { finPagina } from '@/lib/lifeos/pt-financials/toegang'

// /<naam>/financials/instellingen — loon per PT'er, waarschuwingen, kostencategorieën en definities.

export default async function InstellingenPagina({ params }: { params: Promise<{ pt: string }> }) {
  const { pt } = await params
  const t = await finPagina(pt)
  if (!t) return null
  const [meta, inst] = await Promise.all([laadMeta(t.admin, t.link.userId), t.admin.from('pt_fin_instellingen').select('waarschuwingen').eq('user_id', t.link.userId).maybeSingle()])
  if (!meta) return <Foutmelding bericht="De instellingen konden niet geladen worden." />
  const bedrag = (c: number | null | undefined) => (c === null || c === undefined ? '' : (c / 100).toFixed(2).replace('.', ','))
  const peil = loonGeldtVanaf(meta.afgesloten)
  const vandaag = dagSleutelNl(new Date())
  const loon = meta.medewerkers.map((m) => {
    const t = tariefOp(m.tarieven, vandaag > peil ? vandaag : peil)
    return { persoonId: m.id, naam: m.naam, uurloon: bedrag(t?.uurloon), bonus: bedrag(t?.bonusPerUur ?? STANDAARD_BONUS), ingesteld: !!t && t.uurloon !== null }
  })
  const zonder = loon.filter((r) => !r.ingesteld).length

  return (
    <>
      <section className="ptd-sectie" aria-labelledby="ins-loon-kop">
        <div className="ptd-sectiekop"><h2 id="ins-loon-kop">Loon per PT&apos;er</h2><span>{zonder === 0 ? 'iedereen ingesteld' : `${zonder} nog invullen`} · wordt meteen opgeslagen</span></div>
        <LoonPerPt code={t.link.code} rijen={loon} />
        <p className="ptd-hint">Vul het doorberekende loon in: wat een uur de werkgever kost, met lasten erbij. Uren buiten tellen loon plus bonus, uren binnen alleen de bonus. Kwartaal invoeren rekent hier automatisch mee{meta.afgesloten.length ? '; afgesloten maanden blijven zoals ze zijn' : ''}.</p>
      </section>

      <section className="ptd-sectie" aria-labelledby="ins-w-kop">
        <div className="ptd-sectiekop"><h2 id="ins-w-kop">Waarschuwingen</h2></div>
        <WaarschuwingEditor code={t.link.code} regels={leesWaarschuwingRegels(inst.data?.waarschuwingen)} />
      </section>

      <section className="ptd-sectie" aria-labelledby="ins-c-kop">
        <div className="ptd-sectiekop"><h2 id="ins-c-kop">Kostencategorieën</h2><span>bepaal waar kosten meetellen</span></div>
        <CategorieEditor code={t.link.code} categorieen={meta.categorieen} />
      </section>

      <section className="ptd-sectie" aria-labelledby="ins-d-kop">
        <div className="ptd-sectiekop"><h2 id="ins-d-kop">Definities</h2></div>
        <dl className="finx-definities-lijst">
          {DEFINITIES.map((d) => <div key={d.term}><dt>{d.term}</dt><dd>{d.uitleg}</dd></div>)}
        </dl>
      </section>
    </>
  )
}
