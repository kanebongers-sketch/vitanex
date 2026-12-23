import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { CategorieEditor, WaarschuwingEditor, WerktijdenEditor } from '@/components/lifeos/pt-financials/Instellingen'
import { leesWaarschuwingRegels } from '@/lib/lifeos/pt-financials/dashboard'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { DEFINITIES } from '@/lib/lifeos/pt-financials/resultaat'
import { finPagina } from '@/lib/lifeos/pt-financials/toegang'

// /<naam>/financials/instellingen — werktijden, waarschuwingen, kostencategorieën en definities.

export default async function InstellingenPagina({ params }: { params: Promise<{ pt: string }> }) {
  const { pt } = await params
  const t = await finPagina(pt)
  if (!t) return null
  const [meta, inst] = await Promise.all([laadMeta(t.admin, t.link.userId), t.admin.from('pt_fin_instellingen').select('waarschuwingen').eq('user_id', t.link.userId).maybeSingle()])
  if (!meta) return <Foutmelding bericht="De instellingen konden niet geladen worden." />
  const w = meta.werktijden

  return (
    <>
      <section className="ptd-sectie" aria-labelledby="ins-wt-kop">
        <div className="ptd-sectiekop"><h2 id="ins-wt-kop">Vaste werktijden</h2><span>binnen: alleen bonus · buiten: uurloon plus bonus</span></div>
        <WerktijdenEditor code={t.link.code} scope="standaard" sleutel="" titel="Standaard voor iedereen" blokken={w.standaard} standaard={w.standaard} />
        <details className="finx-sub-details">
          <summary>Afwijkend per vestiging</summary>
          {meta.vestigingen.filter((v) => v.actief).map((v) => (
            <WerktijdenEditor key={v.id} code={t.link.code} scope="vestiging" sleutel={v.id} titel={v.naam} blokken={w.perVestiging[v.id] ?? null} standaard={w.standaard} />
          ))}
        </details>
        <details className="finx-sub-details">
          <summary>Afwijkend per medewerker</summary>
          {meta.medewerkers.map((m) => (
            <WerktijdenEditor key={m.id} code={t.link.code} scope="medewerker" sleutel={m.id} titel={m.naam} blokken={w.perMedewerker[m.id] ?? null} standaard={w.standaard} />
          ))}
        </details>
        <p className="ptd-hint">Een medewerker met eigen tijden gaat voor de vestiging; een vestiging gaat voor de standaard. Een sessie die over de grens loopt telt naar rato. Wijzigingen gelden niet voor afgesloten maanden zolang die dicht zijn.</p>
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
