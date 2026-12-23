import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { CategorieEditor, WaarschuwingEditor } from '@/components/lifeos/pt-financials/Instellingen'
import { leesWaarschuwingRegels } from '@/lib/lifeos/pt-financials/dashboard'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { DEFINITIES } from '@/lib/lifeos/pt-financials/resultaat'
import { finPagina } from '@/lib/lifeos/pt-financials/toegang'

// /<naam>/financials/instellingen — waarschuwingen, kostencategorieën en definities.

export default async function InstellingenPagina({ params }: { params: Promise<{ pt: string }> }) {
  const { pt } = await params
  const t = await finPagina(pt)
  if (!t) return null
  const [meta, inst] = await Promise.all([laadMeta(t.admin, t.link.userId), t.admin.from('pt_fin_instellingen').select('waarschuwingen').eq('user_id', t.link.userId).maybeSingle()])
  if (!meta) return <Foutmelding bericht="De instellingen konden niet geladen worden." />

  return (
    <>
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
